import {
  Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Req, UseGuards,
} from '@nestjs/common';
import { AuthenticatedRequest } from '../auth/auth.types';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { AdminRoleGuard } from './admin-role.guard';
import { VisitScheduleDto } from './dto/visit-schedule.dto';
import { VisitSchedulesService } from './visit-schedules.service';

@Controller('visit-schedules')
@UseGuards(SessionAuthGuard, AdminRoleGuard)
export class VisitSchedulesController {
  constructor(private readonly schedules: VisitSchedulesService) {}

  @Get('catalog')
  getCatalog() {
    return this.schedules.getCatalog();
  }

  @Get()
  list() {
    return this.schedules.list();
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() body: VisitScheduleDto) {
    return this.schedules.create(request.authUser!, body);
  }

  @Patch(':id')
  update(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: VisitScheduleDto,
  ) {
    return this.schedules.update(request.authUser!, id, body);
  }
}
