import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest } from '../auth/auth.types';
import { SessionAuthGuard } from '../auth/session-auth.guard';
import { SubmitAssessmentDto } from './dto/submit-assessment.dto';
import { AssessmentsService } from './assessments.service';
import { Req } from '@nestjs/common';

@Controller('assessments')
@UseGuards(SessionAuthGuard)
export class AssessmentsController {
  constructor(private readonly assessments: AssessmentsService) {}

  @Post()
  submit(@Req() request: AuthenticatedRequest, @Body() body: SubmitAssessmentDto) {
    return this.assessments.submit(request.authUser!, body);
  }
}
