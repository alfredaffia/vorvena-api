import {
    IsEmail,
    IsNotEmpty,
    IsString,
    MinLength,
    MaxLength,
    IsEnum,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum RegistrationRole {
    CLIENT = 'CLIENT',
    PROFESSIONAL = 'PROFESSIONAL',
}

export class RegisterDto {
    @ApiProperty({ example: 'Daniel' })
    @IsString()
    @IsNotEmpty()
    firstName!: string;

    @ApiProperty({ example: 'Anderson' })
    @IsString()
    @IsNotEmpty()
    lastName!: string;

    @ApiProperty({ example: 'daniel.anderson@gmail.com' })
    @IsEmail()
    @IsNotEmpty()
    email!: string;

    @ApiProperty({ example: 'Daniel123!', minLength: 8 })
    @IsString()
    @IsNotEmpty()
    @MinLength(8)
    password!: string;

    @ApiProperty({ example: '+2348034567892' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(20)
    phone!: string;

    @ApiProperty({ example: 'Nigeria' })
    @IsString()
    @IsNotEmpty()
    country!: string;

    @ApiProperty({ example: 'Akwa Ibom' })
    @IsString()
    @IsNotEmpty()
    state!: string;

    @ApiProperty({ example: 'Uyo' })
    @IsString()
    @IsNotEmpty()
    city!: string;

    @ApiProperty({
        example: RegistrationRole.CLIENT,
        enum: RegistrationRole,
    })
    @IsEnum(RegistrationRole)
    role!: RegistrationRole;
}