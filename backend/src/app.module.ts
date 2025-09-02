import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';

@Module({
  imports: [
    ConfigModule.forRoot(),
    MongooseModule.forRoot(process.env.MONGODB_URI || 'mongodb+srv://faiqkhokhar:faiqkhokhar@cluster0.rr1e45w.mongodb.net/auth-demo'),
    AuthModule,
  ],
})
export class AppModule {}