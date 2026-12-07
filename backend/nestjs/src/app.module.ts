import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import * as Joi from 'joi';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health/health.controller';
import { AuthModule } from './auth/auth.module';
import { AssessmentDataModule } from './assessment-data/assessment-data.module';
import { AssessmentsModule } from './assessments/assessments.module';
import { VisitSchedulesModule } from './visit-schedules/visit-schedules.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
        PORT: Joi.number().port().default(3000),
        DB_SERVER: Joi.string().trim().required(),
        DB_DATABASE: Joi.string().trim().required(),
        DB_ODBC_DRIVER: Joi.string().trim().required(),
        DB_ENCRYPT: Joi.boolean().default(true),
        DB_TRUST_SERVER_CERTIFICATE: Joi.boolean().default(false),
        FRONTEND_ORIGINS: Joi.string().trim().required(),
      }),
    }),
    DatabaseModule,
    AuthModule,
    AssessmentDataModule,
    AssessmentsModule,
    VisitSchedulesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
