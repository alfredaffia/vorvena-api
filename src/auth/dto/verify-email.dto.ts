import { IsEmail, IsNotEmpty, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyEmailDto {
    @ApiProperty({ example: 'daniel.anderson@gmail.com' })
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @ApiProperty({ example: '482916', minLength: 6, maxLength: 6 })
    @IsString()
    @IsNotEmpty()
    @Length(6, 6)
    otp!: string;
}