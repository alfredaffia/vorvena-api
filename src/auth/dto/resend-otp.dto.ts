import {
  IsEnum,
  IsNotEmpty,
  IsString,
} from 'class-validator';

export enum ResendOtpType {
  EMAIL = 'EMAIL',
  PHONE = 'PHONE',
}

export class ResendOtpDto {
  @IsString()
  @IsNotEmpty()
  identifier!: string;

  @IsEnum(ResendOtpType)
  type!: ResendOtpType;
}