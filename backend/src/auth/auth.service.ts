// auth.service.ts
import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import * as speakeasy from 'speakeasy';
import { User } from '../schemas/user.schema';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import type {
  GenerateAuthenticationOptionsOpts,
  GenerateRegistrationOptionsOpts,
} from '@simplewebauthn/server';

const rpID = process.env.RP_ID || "localhost";
const origin = process.env.ORIGIN || "http://localhost:3000";
const rpName = process.env.RP_NAME || 'Auth Demo';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private userModel: Model<User>,
    private jwtService: JwtService,
  ) {}

  // ----- email/password flow (unchanged) -----
  async register(registerDto: RegisterDto) {
    const { email, password } = registerDto;
    const existing = await this.userModel.findOne({ email });
    if (existing) throw new BadRequestException('User already exists');
    const hashedPassword = await bcrypt.hash(password, 12);
    const user = await this.userModel.create({
      email,
      password: hashedPassword,
    });
    return {
      message: 'User registered successfully',
      user: { id: user._id, email: user.email },
    };
  }

  async login(loginDto: LoginDto) {
    const { email, password, twoFactorCode } = loginDto;
    const user = await this.userModel.findOne({ email });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(password, user.password);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    // Optional: Enforce 2FA if enabled (unchanged)
    if (user.twoFactorEnabled) {
      if (!twoFactorCode) {
        return {
          requires2FA: true,
          message: 'Two-factor authentication code required',
        };
      }
      const isValid = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token: twoFactorCode,
        window: 2,
      });
      if (!isValid) throw new UnauthorizedException('Invalid 2FA code');
    }

    const payload = { email: user.email, sub: user._id };
    const token = this.jwtService.sign(payload);
    return {
      access_token: token,
      user: {
        id: user._id,
        email: user.email,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    };
  }

  async generate2FASecret(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    const secret = speakeasy.generateSecret({
      name: `${rpName} (${user.email})`,
      issuer: rpName,
      length: 20,
    });
    user.twoFactorSecret = secret.base32;
    await user.save();
    return { secret: secret.base32, otpauthUrl: secret.otpauth_url };
  }

  async verify2FA(userId: string, token: string) {
    const user = await this.userModel.findById(userId);
    if (!user || !user.twoFactorSecret)
      throw new BadRequestException('2FA not initialized');
    const isValid = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token,
      window: 2,
    });
    if (!isValid) throw new BadRequestException('Invalid 2FA code');
    user.twoFactorEnabled = true;
    await user.save();
    return { message: '2FA enabled successfully' };
  }

  async disable2FA(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new UnauthorizedException('User not found');
    user.twoFactorEnabled = false;
    user.twoFactorSecret = '';
    await user.save();
    return { message: '2FA disabled successfully' };
  }

  async getProfile(userId: string) {
    return this.userModel.findById(userId).select('-password -twoFactorSecret');
  }

  // ----- WebAuthn: Registration (attestation) -----

  async generateRegistrationOptions(userId: string) {
    const user = await this.userModel.findById(userId);
    if (!user) throw new UnauthorizedException('User not found');

    const opts: GenerateRegistrationOptionsOpts = {
      rpName,
      rpID,
      userID: new TextEncoder().encode(String(user._id)),
      userName: user.email,
      attestationType: 'none',
      // Exclude already-registered credentials so the authenticator suggests adding a new one
      excludeCredentials: (user.webAuthnCredentials || []).map((c) => ({
        id: c.credentialID, // <-- string (base64url)
        transports: c.transports as any,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
        authenticatorAttachment: 'platform', // prefer platform (passkeys); you can loosen to 'cross-platform'
      },
    };

    const options = generateRegistrationOptions(opts);
    user.webAuthnCurrentChallenge = (await options).challenge;
    await user.save();

    return options;
  }

  async verifyRegistrationResponse(userId: string, body: any) {
    try {
      const user = await this.userModel.findById(userId);
      if (!user || !user.webAuthnCurrentChallenge)
        throw new BadRequestException('Registration not initiated');

      const verification = await verifyRegistrationResponse({
        response: body, // <-- attResp from browser
        expectedChallenge: user.webAuthnCurrentChallenge!,
        expectedOrigin: origin,
        expectedRPID: rpID,
      });

      const { verified, registrationInfo } = verification;
      if (!verified || !registrationInfo) {
        throw new BadRequestException('Registration not verified');
      }

      const { credential, credentialDeviceType, credentialBackedUp } =
        registrationInfo;

      const newCred = {
        credentialID: credential.id, // string (base64url)
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        transports: body.response?.transports || undefined,
      };

      user.webAuthnCredentials = [...(user.webAuthnCredentials || []), newCred];
      user.webAuthnCurrentChallenge = undefined;
      await user.save();

      return { verified: true, message: 'Passkey registered' };
    } catch (err: any) {
      console.error('WebAuthn registration verify error:', err?.message, err);
      throw new BadRequestException(
        'WebAuthn registration verification failed',
      );
    }
  }

  // ----- WebAuthn: Authentication (assertion) -----

  async generateAuthenticationOptions(email: string) {
    const user = await this.userModel.findOne({ email });
    if (!user) throw new NotFoundException('User not found');

    const opts: GenerateAuthenticationOptionsOpts = {
      rpID,
      userVerification: 'preferred',
      allowCredentials: (user.webAuthnCredentials || []).map((c) => ({
        id: c.credentialID, // <-- string, no "type"
        transports: c.transports as any,
      })),
    };

    const options = generateAuthenticationOptions(opts);
    user.webAuthnCurrentChallenge = (await options).challenge;
    await user.save();
    return options;
  }

  async verifyAuthenticationResponse(body: any) {
    const email = body?.email as string;
    if (!email) throw new BadRequestException('Email is required');

    const user = await this.userModel.findOne({ email });
    if (!user || !user.webAuthnCurrentChallenge) {
      throw new BadRequestException('Authentication not initiated');
    }

    // Normalize the credential ID from request
    const requestIdB64u: string =
      body.id ?? Buffer.from(body.rawId).toString('base64url');

    const dbCred = (user.webAuthnCredentials || []).find(
      (c) => c.credentialID === requestIdB64u,
    );
    if (!dbCred) {
      // Helpful debug for you (remove in prod)
      console.warn('Unknown credential', {
        requestIdB64u,
        known: (user.webAuthnCredentials || []).map((c) => c.credentialID),
      });
      throw new UnauthorizedException('Unknown credential');
    }

    const verification = await verifyAuthenticationResponse({
      response: body,
      expectedChallenge: user.webAuthnCurrentChallenge!,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: dbCred.credentialID,
        publicKey: Buffer.from(dbCred.publicKey, 'base64url'),
        counter: dbCred.counter,
        transports: dbCred.transports as any,
      },
    });

    const { verified, authenticationInfo } = verification;
    if (!verified || !authenticationInfo)
      throw new UnauthorizedException('Not verified');

    // Update counter
    dbCred.counter = authenticationInfo.newCounter;
    user.webAuthnCurrentChallenge = undefined;
    await user.save();

    const token = this.jwtService.sign({ email: user.email, sub: user._id });
    return {
      access_token: token,
      user: {
        id: user._id,
        email: user.email,
        twoFactorEnabled: user.twoFactorEnabled,
      },
    };
  }
}
