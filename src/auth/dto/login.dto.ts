import { IsEmail, IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginDto {
    @ApiProperty({
        example: 'daniel.anderson@gmail.com',
        description: 'User registered email address',
    })
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @ApiProperty({
        example: 'Daniel123!',
        description: 'User account password',
    })
    @IsString()
    @IsNotEmpty()
    password!: string;
}