import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class AssessmentAnswerDto {
  @IsString()
  @MaxLength(80)
  questionId!: string;

  @IsInt()
  @Min(0)
  @Max(5)
  score!: number;

  @IsString()
  @MaxLength(2000)
  comment!: string;
}

export class SubmitAssessmentDto {
  @IsInt()
  @Min(1)
  unitId!: number;

  @IsInt()
  @Min(1)
  areaId!: number;

  @IsArray()
  @ArrayMinSize(32)
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => AssessmentAnswerDto)
  answers!: AssessmentAnswerDto[];
}
