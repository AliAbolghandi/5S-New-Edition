import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { AssessmentDataService } from './assessment-data.service';

@Controller('assessment-data')
@UseGuards(SessionAuthGuard)
export class AssessmentDataController {
  constructor(private readonly assessmentData: AssessmentDataService) {}

  @Get()
  getAssessmentData(@Query('date') date: string) {
    if (!date || !/^\d{4}\/\d{2}\/\d{2}$/.test(date)) {
      throw new BadRequestException('تاریخ باید به فرمت YYYY/MM/DD ارسال شود.');
    }

    return this.assessmentData.getForDate(date);
  }
}
