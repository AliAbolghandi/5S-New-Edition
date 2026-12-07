import { Injectable } from '@nestjs/common';
import * as sql from 'mssql/msnodesqlv8';
import { DatabaseService } from '../database/database.service';

function tehranJalaliDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const fields = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${fields.year}/${fields.month}/${fields.day}`;
}

@Injectable()
export class AssessmentDataService {
  constructor(private readonly database: DatabaseService) {}

  async getForToday() {
    const date = tehranJalaliDate();
    const pool = this.database.getPool();

    const [questionResult, visitResult] = await Promise.all([
      pool.request().input('Today', sql.Char(10), date).query(`
        WITH PublishedQuestionSets AS
        (
          SELECT qs.QuestionSetId, qs.AreaId,
            ROW_NUMBER() OVER (PARTITION BY qs.AreaId ORDER BY qs.VersionNumber DESC) AS VersionRank
          FROM dbo.QuestionSets qs
          WHERE qs.StatusCode = 'PUBLISHED'
        )
        SELECT
          ou.UnitId AS unitId, ea.AreaId AS areaId, pqs.QuestionSetId AS questionSetId,
          q.QuestionId AS questionId, ou.UnitName AS unit, ea.AreaName AS area,
          q.QuestionNumber AS questionNo, q.CategoryCode AS category,
          q.QuestionText AS question, q.Weight AS weight
        FROM PublishedQuestionSets pqs
        INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = pqs.AreaId
        INNER JOIN dbo.OrgUnits ou ON ou.UnitId = ea.UnitId
        INNER JOIN dbo.Questions q ON q.QuestionSetId = pqs.QuestionSetId
        WHERE pqs.VersionRank = 1
        ORDER BY ou.UnitName, ea.AreaName, q.QuestionNumber;
      `),
      pool.request().input('Today', sql.Char(10), date).query(`
        SELECT
          vs.VisitScheduleId AS visitScheduleId, vs.StartDateJalali AS startDate,
          vs.EndDateJalali AS endDate, ou.UnitId AS unitId, ea.AreaId AS areaId,
          ou.UnitName AS unit, ea.AreaName AS area
        FROM dbo.VisitSchedules vs
        INNER JOIN dbo.OrgUnits ou ON ou.UnitId = vs.UnitId
        INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = vs.AreaId AND ea.UnitId = vs.UnitId
        WHERE vs.UnitId IS NOT NULL AND vs.AreaId IS NOT NULL
          AND vs.StartDateJalali <= @Today AND vs.EndDateJalali >= @Today
        ORDER BY ou.UnitName, ea.AreaName, vs.StartDateJalali;
      `),
    ]);

    return {
      currentDateJalali: date,
      questions: questionResult.recordset.map((row) => ({
        unitId: Number(row.unitId), areaId: Number(row.areaId),
        questionSetId: String(row.questionSetId), questionId: String(row.questionId),
        unit: row.unit, area: row.area, questionNo: Number(row.questionNo),
        category: row.category, question: row.question, weight: Number(row.weight),
      })),
      visits: visitResult.recordset.map((row) => ({
        visitScheduleId: String(row.visitScheduleId),
        startDate: row.startDate, endDate: row.endDate,
        unitId: Number(row.unitId), areaId: Number(row.areaId),
        unit: row.unit, area: row.area,
      })),
    };
  }
}
