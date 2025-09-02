import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

class WebAuthnCredential {
  @Prop({ required: true }) credentialID: string;
  @Prop({ required: true }) publicKey: string;
  @Prop({ required: true, default: 0 }) counter: number;
  @Prop() transports?: string[];
  @Prop() deviceType?: 'singleDevice' | 'multiDevice';
  @Prop() backedUp?: boolean;
}

@Schema({ timestamps: true })
export class User extends Document {
  @Prop({ required: true, unique: true }) email: string;
  @Prop({ required: true }) password: string;

  @Prop({ default: false }) twoFactorEnabled: boolean;
  @Prop() twoFactorSecret: string;

  @Prop({ default: false }) isEmailVerified: boolean;

  @Prop({ type: [WebAuthnCredential], default: [] })
  webAuthnCredentials: WebAuthnCredential[];

  @Prop() webAuthnCurrentChallenge?: string;
}

export const UserSchema = SchemaFactory.createForClass(User);
