import { Controller, Get, UseGuards } from '@nestjs/common';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { AssessmentDataService } from './assessment-data.service';

@Controller('assessment-data')
@UseGuards(SessionAuthGuard)
export class AssessmentDataController {
  constructor(private readonly assessmentData: AssessmentDataService) {}

  @Get()
  getAssessmentData() {
    return this.assessmentData.getForToday();
  }
}
