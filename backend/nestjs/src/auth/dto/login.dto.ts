import { IsString, Matches, MinLength } from 'class-validator';

export class LoginDto {
  @IsString()
  @Matches(/^09[0-9]{9}$/)
  phoneNumber!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}
