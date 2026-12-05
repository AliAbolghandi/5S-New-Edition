import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql/msnodesqlv8';

function odbcValue(value: string): string {
  return `{${value.replace(/}/g, '}}')}}`;
}

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: sql.ConnectionPool;

  constructor(config: ConfigService) {
    const connectionString = [
      `Driver=${odbcValue(config.getOrThrow<string>('DB_ODBC_DRIVER'))}`,
      `Server=${odbcValue(config.getOrThrow<string>('DB_SERVER'))}`,
      `Database=${odbcValue(config.getOrThrow<string>('DB_DATABASE'))}`,
      'Trusted_Connection=Yes',
      `Encrypt=${config.get<boolean>('DB_ENCRYPT', true) ? 'Yes' : 'No'}`,
      `TrustServerCertificate=${config.get<boolean>('DB_TRUST_SERVER_CERTIFICATE', false) ? 'Yes' : 'No'}`,
    ].join(';') + ';';

    this.pool = new sql.ConnectionPool({
      connectionString,
      connectionTimeout: 15000,
      requestTimeout: 15000,
      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.pool.connect();
    await this.ping();
    this.logger.log('Connected to SQL Server using Windows Integrated Authentication.');
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pool.connected) {
      await this.pool.close();
    }
  }

  async ping(): Promise<void> {
    await this.pool.request().query('SELECT 1 AS [connected]');
  }

  getPool(): sql.ConnectionPool {
    return this.pool;
  }
}
