import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsString, Matches, MaxLength,
  Min, ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class VisitScheduleAreaDto {
  @IsInt()
  @Min(1)
  unitId!: number;

  @IsInt()
  @Min(1)
  areaId!: number;
}

export class VisitScheduleDto {
  @IsString()
  @Matches(/^1[34]\d{2}\/(?:(?:0[1-6]\/(?:0[1-9]|[12]\d|3[01]))|(?:(?:0[7-9]|1[01])\/(?:0[1-9]|[12]\d|30))|(?:12\/(?:0[1-9]|[12]\d|30)))$/)
  startDateJalali!: string;

  @IsString()
  @Matches(/^1[34]\d{2}\/(?:(?:0[1-6]\/(?:0[1-9]|[12]\d|3[01]))|(?:(?:0[7-9]|1[01])\/(?:0[1-9]|[12]\d|30))|(?:12\/(?:0[1-9]|[12]\d|30)))$/)
  endDateJalali!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => VisitScheduleAreaDto)
  areas!: VisitScheduleAreaDto[];
}
