import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailService {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly configService: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: this.configService.getOrThrow<string>('GMAIL_USER'),
        pass: this.configService.getOrThrow<string>('GMAIL_APP_PASSWORD'),
      },
    });
    console.log('Gmail user:', this.configService.get('GMAIL_USER'));
console.log(
  'App password loaded:',
  !!this.configService.get('GMAIL_APP_PASSWORD'),
);
console.log(
  'App password length:',
  this.configService.get('GMAIL_APP_PASSWORD')?.length,
);
  }

  async sendVerificationOtp(
    email: string,
    firstName: string,
    otp: string,
  ) {
    try {
      const info = await this.transporter.sendMail({
        from: `"VORVENA" <${this.configService.getOrThrow<string>('GMAIL_USER')}>`,
        to: email,
        subject: 'Verify your VORVENA account',
        html: `
          <h2>Welcome to VORVENA, ${firstName}!</h2>
          <p>Your email verification code is:</p>
          <h1>${otp}</h1>
          <p>This code expires in 10 minutes.</p>
          <p>Please do not share this code with anyone.</p>
        `,
      });

      return info;
    } catch (error) {
      console.error('Email delivery failed:', error);

      throw new InternalServerErrorException(
        'Unable to send verification email.',
      );
    }
  }
}