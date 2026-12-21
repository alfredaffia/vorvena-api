import {
  Injectable,
  ConflictException,
  BadRequestException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes, randomInt, randomUUID } from 'crypto';
import { EmailService } from '../email/email.service.js';
import { VerifyEmailDto } from './dto/verify-email.dto.js';
import { VerifyPhoneDto } from './dto/verify-phone.dto.js';
import { ResendOtpDto } from './dto/resend-otp.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { JwtService } from '@nestjs/jwt';
import { RefreshTokenDto } from './dto/refresh-token.dto.js';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly jwtService: JwtService,) { }

  private generateOtp(): string {
    return randomInt(100000, 1000000).toString();
  }

  private hashOtp(otp: string): string {
    return createHash('sha256').update(otp).digest('hex');
  }
  private generateRefreshToken(): string {
    return randomBytes(64).toString('hex');
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }


  async register(registerDto: RegisterDto) {
    const {
      firstName,
      lastName,
      email,
      password,
      phone,
      country,
      state,
      city,
      role,
    } = registerDto;

    // Check whether email or phone already exists
    const existingUser = await this.prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { phone },
        ],
      },
    });

    if (existingUser) {
      if (existingUser.email === email.toLowerCase()) {
        throw new ConflictException('Email is already registered');
      }

      throw new ConflictException('Phone number is already registered');
    }

    // Hash the password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const emailOtp = this.generateOtp();
    const phoneOtp = this.generateOtp();

    if (process.env.NODE_ENV !== 'production') {
      console.log(`[DEV] Phone verification OTP: ${phoneOtp}`);
    }

    // Hash the OTPs before storing them
    const emailOtpHash = this.hashOtp(emailOtp);
    const phoneOtpHash = this.hashOtp(phoneOtp);


    // Create the user
    const user = await this.prisma.user.create({
      data: {
        firstName,
        lastName,
        email: email.toLowerCase(),
        passwordHash,
        phone,
        country,
        state,
        city,
        role,
        status: 'PENDING_VERIFICATION',
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        country: true,
        state: true,
        city: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    // Save both OTPs
    await this.prisma.verificationOtp.createMany({
      data: [
        {
          userId: user.id,
          type: 'EMAIL',
          codeHash: emailOtpHash,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
        {
          userId: user.id,
          type: 'PHONE',
          codeHash: phoneOtpHash,
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
      ],
    });
    // Send email verification OTP
    await this.emailService.sendVerificationOtp(
      user.email,
      user.firstName,
      emailOtp,
    );

    return {
      message: 'Account created successfully. Please verify your email and phone number.',
      user,
    };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const { email, otp } = dto;

    // Find the user
    const user = await this.prisma.user.findUnique({
      where: {
        email: email.toLowerCase(),
      },
    });

    if (!user) {
      throw new BadRequestException('Invalid email or verification code');
    }

    // Check whether email is already verified
    if (user.emailVerifiedAt) {
      throw new ConflictException('Email is already verified');
    }

    // Find the latest unused email OTP
    const verificationOtp = await this.prisma.verificationOtp.findFirst({
      where: {
        userId: user.id,
        type: 'EMAIL',
        verifiedAt: null,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!verificationOtp) {
      throw new BadRequestException('No active verification code found');
    }

    // Check OTP expiration
    if (verificationOtp.expiresAt < new Date()) {
      throw new BadRequestException('Verification code has expired');
    }

    // Limit incorrect attempts
    if (verificationOtp.attemptCount >= 5) {
      throw new BadRequestException('Too many incorrect attempts');
    }

    // Compare submitted OTP with stored hash
    const submittedOtpHash = this.hashOtp(otp);

    if (submittedOtpHash !== verificationOtp.codeHash) {
      await this.prisma.verificationOtp.update({
        where: {
          id: verificationOtp.id,
        },
        data: {
          attemptCount: {
            increment: 1,
          },
        },
      });

      throw new BadRequestException('Invalid verification code');
    }

    // Mark OTP as verified
    await this.prisma.verificationOtp.update({
      where: {
        id: verificationOtp.id,
      },
      data: {
        verifiedAt: new Date(),
      },
    });

    // Update user's email verification status
    const updatedUser = await this.prisma.user.update({
      where: {
        id: user.id,
      },
      data: {
        emailVerifiedAt: new Date(),
        status: user.phoneVerifiedAt ? 'ACTIVE' : 'PENDING_VERIFICATION',
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        status: true,
      },
    });

    return {
      message: 'Email verified successfully',
      user: updatedUser,
    };
  }

  async verifyPhone(dto: VerifyPhoneDto) {
    const { phone, otp } = dto;

    // Find the user by phone number
    const user = await this.prisma.user.findUnique({
      where: { phone },
    });

    if (!user) {
      throw new BadRequestException('Invalid phone number or verification code');
    }

    // Check whether the phone is already verified
    if (user.phoneVerifiedAt) {
      throw new ConflictException('Phone number is already verified');
    }

    // Find the latest unverified phone OTP
    const verificationOtp = await this.prisma.verificationOtp.findFirst({
      where: {
        userId: user.id,
        type: 'PHONE',
        verifiedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!verificationOtp) {
      throw new BadRequestException('No active verification code found');
    }

    // Check OTP expiry
    if (verificationOtp.expiresAt < new Date()) {
      throw new BadRequestException('Verification code has expired');
    }

    // Limit incorrect attempts
    if (verificationOtp.attemptCount >= 5) {
      throw new BadRequestException('Too many incorrect attempts');
    }

    // Compare submitted OTP with stored hash
    const submittedOtpHash = this.hashOtp(otp);

    if (submittedOtpHash !== verificationOtp.codeHash) {
      await this.prisma.verificationOtp.update({
        where: { id: verificationOtp.id },
        data: { attemptCount: { increment: 1 } },
      });

      throw new BadRequestException('Invalid verification code');
    }

    // Mark OTP as verified
    await this.prisma.verificationOtp.update({
      where: { id: verificationOtp.id },
      data: { verifiedAt: new Date() },
    });

    // Update user's phone verification status
    const updatedUser = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        phoneVerifiedAt: new Date(),
        status: user.emailVerifiedAt ? 'ACTIVE' : 'PENDING_VERIFICATION',
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        status: true,
      },
    });

    return {
      message: 'Phone number verified successfully',
      user: updatedUser,
    };
  }

  async resendOtp(dto: ResendOtpDto) {
    const { identifier, type } = dto;

    // Find the account
    const user = await this.prisma.user.findFirst({
      where:
        type === 'EMAIL'
          ? { email: identifier.toLowerCase() }
          : { phone: identifier },
    });

    if (!user) {
      throw new BadRequestException('Account not found');
    }

    // Check whether this verification method is already completed
    if (type === 'EMAIL' && user.emailVerifiedAt) {
      throw new ConflictException('Email is already verified');
    }

    if (type === 'PHONE' && user.phoneVerifiedAt) {
      throw new ConflictException('Phone number is already verified');
    }

    const now = new Date();

    // Find the latest OTP for this verification method
    const latestOtp = await this.prisma.verificationOtp.findFirst({
      where: {
        userId: user.id,
        type,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // Enforce a 60-second cooldown
    if (
      latestOtp &&
      now.getTime() - latestOtp.createdAt.getTime() < 60 * 1000
    ) {
      throw new BadRequestException(
        'Please wait 60 seconds before requesting another code',
      );
    }

    // Limit requests to 5 per hour
    const requestsThisHour = await this.prisma.verificationOtp.count({
      where: {
        userId: user.id,
        type,
        createdAt: {
          gte: new Date(now.getTime() - 60 * 60 * 1000),
        },
      },
    });

    if (requestsThisHour >= 5) {
      throw new BadRequestException(
        'Too many OTP requests. Please try again later.',
      );
    }

    // Invalidate previous unverified OTPs
    await this.prisma.verificationOtp.updateMany({
      where: {
        userId: user.id,
        type,
        verifiedAt: null,
      },
      data: {
        expiresAt: now,
      },
    });

    // Generate a new OTP
    const otp = this.generateOtp();

    // Store its hash
    await this.prisma.verificationOtp.create({
      data: {
        userId: user.id,
        type,
        codeHash: this.hashOtp(otp),
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      },
    });

    // Deliver the OTP through the appropriate channel
    if (type === 'EMAIL') {
      await this.emailService.sendVerificationOtp(
        user.email,
        user.firstName,
        otp,
      );
    } else {
      if (process.env.NODE_ENV !== 'production') {
        console.log(`[DEV] Phone verification OTP: ${otp}`);
      }
    }

    return {
      message: `${type === 'EMAIL' ? 'Email' : 'Phone'} verification code sent successfully`,
    };
  }

  async login(dto: LoginDto) {
    const { email, password } = dto;

    // Find user by email
    const user = await this.prisma.user.findUnique({
      where: {
        email: email.toLowerCase(),
      },
    });

    // Check whether the account exists and has a password
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Compare submitted password with stored password hash
    const isPasswordValid = await bcrypt.compare(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Check whether the account is active
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException(
        'Your account is not active. Please complete your verification.',
      );
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const refreshToken = this.generateRefreshToken();
    const familyId = randomUUID();

    const refreshExpiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    );

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashRefreshToken(refreshToken),
        familyId,
        expiresAt: refreshExpiresAt,
      },
    });


    // Return safe user information
    return {
      message: 'Login successful',
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: '15m',
      refreshExpiresIn: '7d',
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
      },
    };
  };

  async refresh(dto: RefreshTokenDto) {
    const tokenHash = this.hashRefreshToken(dto.refreshToken);

    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

   if (storedToken.revokedAt) {
  await this.prisma.refreshToken.updateMany({
    where: {
      familyId: storedToken.familyId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  throw new UnauthorizedException(
    'Refresh token reuse detected. Please log in again.',
  );
}

    if (storedToken.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token has expired.');
    }

    if (storedToken.user.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active.');
    }
    const newRefreshToken = this.generateRefreshToken();

    const newAccessToken = await this.jwtService.signAsync({
      sub: storedToken.user.id,
      email: storedToken.user.email,
      role: storedToken.user.role,
    });

    const newRefreshExpiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000,
    );

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: storedToken.id },
        data: { revokedAt: new Date() },
      }),

      this.prisma.refreshToken.create({
        data: {
          userId: storedToken.user.id,
          tokenHash: this.hashRefreshToken(newRefreshToken),
          familyId: storedToken.familyId,
          expiresAt: newRefreshExpiresAt,
        },
      }),
    ]);

    return {
      message: 'Token refreshed successfully',
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      tokenType: 'Bearer',
      expiresIn: '15m',
      refreshExpiresIn: '7d',
    };
  }

  async logout(dto: RefreshTokenDto) {
  const tokenHash = this.hashRefreshToken(dto.refreshToken);

  const storedToken = await this.prisma.refreshToken.findUnique({
    where: { tokenHash },
  });

  if (!storedToken || storedToken.revokedAt) {
    throw new UnauthorizedException('Invalid or revoked refresh token.');
  }

  await this.prisma.refreshToken.update({
    where: { id: storedToken.id },
    data: { revokedAt: new Date() },
  });

  return {
    message: 'Logged out successfully.',
  };
}
}
