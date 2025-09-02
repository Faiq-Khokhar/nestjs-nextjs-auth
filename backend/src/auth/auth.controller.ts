// auth.controller.ts
import { Controller, Post, Body, Get, UseGuards, Request } from '@nestjs/common';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { Verify2FADto } from './dto/verify-2fa.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register') async register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  @Post('login') async login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile') async getProfile(@Request() req) {
    return this.authService.getProfile(req.user._id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/generate') async generate2FA(@Request() req) {
    return this.authService.generate2FASecret(req.user._id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/verify') async verify2FA(@Request() req, @Body() dto: Verify2FADto) {
    return this.authService.verify2FA(req.user._id, dto.token);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/disable') async disable2FA(@Request() req) {
    return this.authService.disable2FA(req.user._id);
  }

  // --- WebAuthn: register (attestation) for logged-in users
  @UseGuards(JwtAuthGuard)
  @Post('webauthn/registration/options')
  async webAuthnRegOptions(@Request() req) {
    return this.authService.generateRegistrationOptions(req.user._id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('webauthn/registration/verify')
  async webAuthnRegVerify(@Request() req, @Body() body: any) {
    return this.authService.verifyRegistrationResponse(req.user._id, body);
  }

  // --- WebAuthn: login (assertion) for NOT logged-in users
  @Post('webauthn/login/options')
  async webAuthnLoginOptions(@Body() body: { email: string }) {
    return this.authService.generateAuthenticationOptions(body.email);
  }

  @Post('webauthn/login/verify')
  async webAuthnLoginVerify(@Body() body: any) {
    return this.authService.verifyAuthenticationResponse(body);
  }
}
