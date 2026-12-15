import { IsNotEmpty, IsString, Length, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyPhoneDto {
    @ApiProperty({ example: '+2348034567892' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(20)
    phone!: string;

    @ApiProperty({ example: '593821', minLength: 6, maxLength: 6 })
    @IsString()
    @IsNotEmpty()
    @Length(6, 6)
    otp!: string;
}