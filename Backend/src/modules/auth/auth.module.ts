import { PasswordLinkService } from './password-link.service.js';
import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { TokenService } from './token.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { VerificationService } from './verification.service.js';
import { SignInThrottleService } from './sign-in-throttle.service.js';

@Module({
  imports: [
    PassportModule.register({ session: false }),
    // Secrets are passed per-sign/verify call in TokenService, because access
    // and refresh tokens use different secrets.
    JwtModule.register({}),
  ],
  controllers: [AuthController],
  providers: [PasswordLinkService, AuthService, TokenService, JwtStrategy, VerificationService, SignInThrottleService],
  exports: [PasswordLinkService, AuthService, TokenService, VerificationService, SignInThrottleService],
})
export class AuthModule {}
