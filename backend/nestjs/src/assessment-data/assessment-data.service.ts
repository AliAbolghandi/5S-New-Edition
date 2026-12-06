import { Injectable } from '@nestjs/common';
import * as sql from 'mssql/msnodesqlv8';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class AssessmentDataService {
  constructor(private readonly database: DatabaseService) {}

  async getForDate(date: string) {
    const pool = this.database.getPool();

    const [questionResult, visitResult, latestScheduleResult] = await Promise.all([
      pool.request().query(`
        WITH PublishedQuestionSets AS
        (
          SELECT
            qs.QuestionSetId,
            qs.AreaId,
            ROW_NUMBER() OVER
              (PARTITION BY qs.AreaId ORDER BY qs.VersionNumber DESC) AS VersionRank
          FROM dbo.QuestionSets AS qs
          WHERE qs.StatusCode = 'PUBLISHED'
        )
        SELECT
          ou.UnitName AS unit,
          ea.AreaName AS area,
          q.QuestionNumber AS questionNo,
          q.CategoryCode AS category,
          q.QuestionText AS question,
          q.Weight AS weight
        FROM PublishedQuestionSets AS pqs
        INNER JOIN dbo.EvaluationAreas AS ea ON ea.AreaId = pqs.AreaId
        INNER JOIN dbo.OrgUnits AS ou ON ou.UnitId = ea.UnitId
        INNER JOIN dbo.Questions AS q ON q.QuestionSetId = pqs.QuestionSetId
        WHERE pqs.VersionRank = 1
        ORDER BY ou.UnitName, ea.AreaName, q.QuestionNumber;
      `),
      pool.request()
        .input('AssessmentDate', sql.Char(10), date)
        .query(`
          SELECT
            vs.StartDateJalali AS startDate,
            vs.EndDateJalali AS endDate,
            ou.UnitName AS unit,
            ea.AreaName AS area
          FROM dbo.VisitSchedules AS vs
          INNER JOIN dbo.OrgUnits AS ou ON ou.UnitId = vs.UnitId
          INNER JOIN dbo.EvaluationAreas AS ea ON ea.AreaId = vs.AreaId
          WHERE vs.UnitId IS NOT NULL
            AND vs.AreaId IS NOT NULL
            AND vs.StartDateJalali <= @AssessmentDate
            AND vs.EndDateJalali >= @AssessmentDate
          ORDER BY ou.UnitName, ea.AreaName, vs.StartDateJalali;
        `),
      pool.request().query(`
        SELECT TOP (1)
          StartDateJalali AS startDate,
          EndDateJalali AS endDate
        FROM dbo.VisitSchedules
        ORDER BY SourceRowNumber DESC, VisitScheduleId DESC;
      `),
    ]);

    const latestSchedule = latestScheduleResult.recordset[0];

    return {
      schedule: latestSchedule
        ? { startDate: latestSchedule.startDate, endDate: latestSchedule.endDate }
        : null,
      questions: questionResult.recordset.map((row) => ({
        unit: row.unit,
        area: row.area,
        questionNo: Number(row.questionNo),
        category: row.category,
        question: row.question,
        weight: Number(row.weight),
      })),
      visits: visitResult.recordset.map((row) => ({
        startDate: row.startDate,
        endDate: row.endDate,
        unit: row.unit,
        area: row.area,
      })),
    };
  }
}
