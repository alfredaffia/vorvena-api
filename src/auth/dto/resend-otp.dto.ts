import { IsNotEmpty, IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum ResendOtpType {
    EMAIL = 'EMAIL',
    PHONE = 'PHONE',
}

export class ResendOtpDto {
    @ApiProperty({
        example: 'daniel.anderson@gmail.com',
        description: 'Email address or phone number, depending on the OTP type',
    })
    @IsString()
    @IsNotEmpty()
    identifier!: string;

    @ApiProperty({
        example: ResendOtpType.EMAIL,
        enum: ResendOtpType,
    })
    @IsEnum(ResendOtpType)
    type!: ResendOtpType;
}