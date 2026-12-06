import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AssessmentDataController } from './assessment-data.controller';
import { AssessmentDataService } from './assessment-data.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AssessmentDataController],
  providers: [AssessmentDataService],
})
export class AssessmentDataModule {}
