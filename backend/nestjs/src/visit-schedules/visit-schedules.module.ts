import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AdminRoleGuard } from './admin-role.guard';
import { VisitSchedulesController } from './visit-schedules.controller';
import { VisitSchedulesService } from './visit-schedules.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [VisitSchedulesController],
  providers: [VisitSchedulesService, AdminRoleGuard],
})
export class VisitSchedulesModule {}
