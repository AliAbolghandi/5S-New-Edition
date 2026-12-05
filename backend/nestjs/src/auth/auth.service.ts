import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import * as sql from 'mssql/msnodesqlv8';
import { DatabaseService } from '../database/database.service';
import { AuthenticatedUser } from './auth.types';

const SESSION_TOKEN_BYTES = 32;

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService,
  ) {}

  async login(phoneNumber: string, password: string): Promise<{ token: string; user: AuthenticatedUser }> {
    const result = await this.database.getPool().request()
      .input('PhoneNumber', sql.NVarChar(20), phoneNumber)
      .query(`
        SELECT TOP (1)
          u.UserId, u.FirstName, u.LastName, u.PhoneNumber, u.PasswordHash,
          r.RoleCode
        FROM dbo.AppUsers AS u
        INNER JOIN dbo.AppRoles AS r ON r.RoleId = u.RoleId
        WHERE u.PhoneNumber = @PhoneNumber AND u.IsActive = 1;
      `);

    const account = result.recordset[0];
    if (!account) throw new UnauthorizedException('شماره همراه یا رمز عبور صحیح نیست.');

    let passwordMatches = false;
    try {
      passwordMatches = await argon2.verify(account.PasswordHash, password);
    } catch {
      passwordMatches = false;
    }
    if (!passwordMatches) throw new UnauthorizedException('شماره همراه یا رمز عبور صحیح نیست.');

    const token = randomBytes(SESSION_TOKEN_BYTES).toString('base64url');
    const tokenHash = this.hashToken(token);

    await this.database.getPool().request()
      .input('UserId', sql.BigInt, account.UserId)
      .input('TokenHash', sql.Char(64), tokenHash)
      .query(`
        INSERT INTO dbo.AppSessions (UserId, TokenHash)
        VALUES (@UserId, @TokenHash);
      `);

    return {
      token,
      user: this.toAuthenticatedUser(account),
    };
  }

  async findUserBySessionToken(token: string): Promise<AuthenticatedUser | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;

    const result = await this.database.getPool().request()
      .input('TokenHash', sql.Char(64), this.hashToken(token))
      .query(`
        SELECT TOP (1)
          u.UserId, u.FirstName, u.LastName, u.PhoneNumber, r.RoleCode
        FROM dbo.AppSessions AS s
        INNER JOIN dbo.AppUsers AS u ON u.UserId = s.UserId
        INNER JOIN dbo.AppRoles AS r ON r.RoleId = u.RoleId
        WHERE s.TokenHash = @TokenHash
          AND s.RevokedAtUtc IS NULL
          AND u.IsActive = 1;
      `);

    const account = result.recordset[0];
    return account ? this.toAuthenticatedUser(account) : null;
  }

  async logout(token: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;

    await this.database.getPool().request()
      .input('TokenHash', sql.Char(64), this.hashToken(token))
      .query(`
        UPDATE dbo.AppSessions
        SET RevokedAtUtc = SYSUTCDATETIME()
        WHERE TokenHash = @TokenHash AND RevokedAtUtc IS NULL;
      `);
  }

  cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.get<string>('NODE_ENV') === 'production',
      sameSite: 'strict' as const,
      path: '/',
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }

  private toAuthenticatedUser(account: any): AuthenticatedUser {
    return {
      userId: String(account.UserId),
      firstName: account.FirstName,
      lastName: account.LastName,
      phoneNumber: account.PhoneNumber,
      roleCode: account.RoleCode,
    };
  }
}
