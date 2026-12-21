import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    example: 'your-refresh-token-here',
    description: 'The refresh token received during login.',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}