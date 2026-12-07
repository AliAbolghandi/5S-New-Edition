import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as sql from 'mssql/msnodesqlv8';
import { DatabaseService } from '../database/database.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { SubmitAssessmentDto } from './dto/submit-assessment.dto';
import { toTehranJalaliDate } from '../common/tehran-date.util';

@Injectable()
export class AssessmentsService {
  constructor(private readonly database: DatabaseService) {}

  async submit(user: AuthenticatedUser, input: SubmitAssessmentDto) {
    const evaluatorId = BigInt(user.userId);
    if (evaluatorId <= 0n) throw new BadRequestException('شناسه ارزیاب معتبر نیست.');

    const uniqueQuestionIds = new Set(input.answers.map((answer) => answer.questionId));
    if (uniqueQuestionIds.size !== 32) {
      throw new BadRequestException('پاسخ ۳۲ سؤال یکتا الزامی است.');
    }

    const evaluationDate = toTehranJalaliDate();
    const pool = this.database.getPool();
    const transaction = new sql.Transaction(pool);
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);

    try {
      const scheduleResult = await new sql.Request(transaction)
        .input('UnitId', sql.Int, input.unitId)
        .input('AreaId', sql.Int, input.areaId)
        .input('EvaluationDate', sql.Char(10), evaluationDate)
        .query(`
          SELECT
            vs.VisitScheduleId, vs.StartDateJalali, vs.EndDateJalali,
            qs.QuestionSetId, ou.UnitName, ea.AreaName,
            (SELECT COUNT(*) FROM dbo.Questions q WHERE q.QuestionSetId = qs.QuestionSetId) AS QuestionCount
          FROM dbo.VisitSchedules vs WITH (UPDLOCK, HOLDLOCK)
          INNER JOIN dbo.VisitScheduleGroups vg ON vg.VisitGroupId = vs.VisitGroupId AND vg.IsActive = 1
          INNER JOIN dbo.OrgUnits ou ON ou.UnitId = vs.UnitId
          INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = vs.AreaId AND ea.UnitId = vs.UnitId
          CROSS APPLY
          (
            SELECT TOP (1) qset.QuestionSetId
            FROM dbo.QuestionSets qset
            WHERE qset.AreaId = ea.AreaId AND qset.StatusCode = 'PUBLISHED'
            ORDER BY qset.VersionNumber DESC
          ) qs
          WHERE vs.IsActive = 1 AND vs.UnitId = @UnitId AND vs.AreaId = @AreaId
            AND vs.StartDateJalali <= @EvaluationDate
            AND vs.EndDateJalali >= @EvaluationDate;
        `);

      if (scheduleResult.recordset.length === 0) {
        throw new NotFoundException('برای این واحد و ناحیه در تاریخ جاری تهران برنامه گشت فعالی وجود ندارد.');
      }
      if (scheduleResult.recordset.length !== 1) {
        throw new ConflictException('برای این ناحیه بیش از یک برنامه گشت فعال وجود دارد؛ ابتدا برنامه‌ها باید اصلاح شوند.');
      }

      const schedule = scheduleResult.recordset[0];
      if (Number(schedule.QuestionCount) !== 32) {
        throw new ConflictException('نسخه منتشرشده بانک سؤال باید دقیقاً ۳۲ سؤال داشته باشد.');
      }

      const questionsResult = await new sql.Request(transaction)
        .input('QuestionSetId', sql.BigInt, schedule.QuestionSetId)
        .query(`
          SELECT QuestionId, QuestionNumber, CategoryCode, QuestionText, Weight
          FROM dbo.Questions
          WHERE QuestionSetId = @QuestionSetId
          ORDER BY QuestionNumber;
        `);

      const questions = questionsResult.recordset;
      const questionById = new Map(questions.map((question: any) => [String(question.QuestionId), question]));
      const categoryWeights = new Map<string, number>();
      let totalWeight = 0;
      for (const question of questions) {
        const category = String(question.CategoryCode);
        categoryWeights.set(category, (categoryWeights.get(category) || 0) + Number(question.Weight));
        totalWeight += Number(question.Weight);
      }
      if (['S1', 'S2', 'S3', 'S4', 'S5'].some((category) => Math.abs((categoryWeights.get(category) || 0) - 20) > 0.001)
        || Math.abs(totalWeight - 100) > 0.001) {
        throw new ConflictException('مجموع وزن سؤالات نسخه منتشرشده معتبر نیست.');
      }

      const answers = input.answers.map((answer) => {
        const question: any = questionById.get(answer.questionId);
        if (!question) throw new BadRequestException('یکی از سؤال‌ها متعلق به نسخه منتشرشده این ناحیه نیست.');
        return { question, score: answer.score, comment: answer.comment.trim() };
      });
      if (answers.length !== questions.length) {
        throw new BadRequestException('تمام سؤال‌های نسخه منتشرشده باید دقیقاً یک‌بار پاسخ داده شوند.');
      }

      const categoryScores = new Map<string, number>(['S1', 'S2', 'S3', 'S4', 'S5'].map((category) => [category, 0]));
      for (const answer of answers) {
        const category = String(answer.question.CategoryCode);
        categoryScores.set(category, (categoryScores.get(category) || 0) +
          Number(answer.question.Weight) * answer.score / 5);
      }
      const score = (category: string) => Number((categoryScores.get(category) || 0).toFixed(3));
      const totalScore = Number(['S1', 'S2', 'S3', 'S4', 'S5'].reduce((sum, category) => sum + score(category), 0).toFixed(3));

      const rootResult = await new sql.Request(transaction)
        .input('EvaluatorUserId', sql.BigInt, evaluatorId.toString())
        .input('UnitId', sql.Int, input.unitId)
        .input('AreaId', sql.Int, input.areaId)
        .input('VisitDate', sql.Char(10), schedule.StartDateJalali)
        .query(`
          SELECT TOP (1) AssessmentId, AssessmentRootId
          FROM dbo.Assessments WITH (UPDLOCK, HOLDLOCK, INDEX(IX_Assessments_NewLogicalIdentity))
          WHERE EvaluatorUserId = @EvaluatorUserId
            AND UnitId = @UnitId AND AreaId = @AreaId
            AND VisitDateJalali = @VisitDate
            AND IsLegacyImported = 0 AND RevisionNumber = 1;
        `);

      let rootId: string;
      let assessmentId: string;
      let replacedExisting = false;

      if (rootResult.recordset.length === 0) {
        const insertedRoot = await new sql.Request(transaction)
          .input('VisitDate', sql.Char(10), schedule.StartDateJalali)
          .input('EvaluationDate', sql.Char(10), evaluationDate)
          .input('AuditorName', sql.NVarChar(200), `${user.firstName} ${user.lastName}`.trim())
          .input('EvaluatorUserId', sql.BigInt, evaluatorId.toString())
          .input('UnitId', sql.Int, input.unitId)
          .input('AreaId', sql.Int, input.areaId)
          .input('QuestionSetId', sql.BigInt, schedule.QuestionSetId)
          .input('VisitScheduleId', sql.BigInt, schedule.VisitScheduleId)
          .input('S1', sql.Decimal(9, 3), score('S1'))
          .input('S2', sql.Decimal(9, 3), score('S2'))
          .input('S3', sql.Decimal(9, 3), score('S3'))
          .input('S4', sql.Decimal(9, 3), score('S4'))
          .input('S5', sql.Decimal(9, 3), score('S5'))
          .input('Total', sql.Decimal(9, 3), totalScore)
          .query(`
            INSERT INTO dbo.Assessments
              (VisitDateJalali, EvaluationDateJalali, AuditorNameSnapshot,
               EvaluatorUserId, UnitId, AreaId, QuestionSetId, VisitScheduleId, RevisionNumber,
               S1Score, S2Score, S3Score, S4Score, S5Score, TotalScore)
            OUTPUT INSERTED.AssessmentId
            VALUES
              (@VisitDate, @EvaluationDate, @AuditorName,
               @EvaluatorUserId, @UnitId, @AreaId, @QuestionSetId, @VisitScheduleId, 1,
               @S1, @S2, @S3, @S4, @S5, @Total);
          `);
        assessmentId = String(insertedRoot.recordset[0].AssessmentId);
        rootId = assessmentId;
        await new sql.Request(transaction)
          .input('AssessmentId', sql.BigInt, assessmentId)
          .query('UPDATE dbo.Assessments SET AssessmentRootId = @AssessmentId WHERE AssessmentId = @AssessmentId;');
      } else {
        const root = rootResult.recordset[0];
        assessmentId = String(root.AssessmentId);
        rootId = String(root.AssessmentRootId || root.AssessmentId);
        if (rootId !== assessmentId) {
          throw new ConflictException('شناسه ریشه ارزیابی با ساختار مورد انتظار مطابقت ندارد.');
        }

        // Replace the existing logical assessment; do not retain previous scores or answers.
        const childAssessments = await new sql.Request(transaction)
          .input('AssessmentRootId', sql.BigInt, rootId)
          .query(`
            SELECT AssessmentId
            FROM dbo.Assessments WITH (UPDLOCK, HOLDLOCK)
            WHERE AssessmentRootId = @AssessmentRootId
              AND AssessmentId <> @AssessmentRootId
            ORDER BY RevisionNumber DESC;
          `);

        await new sql.Request(transaction)
          .input('AssessmentRootId', sql.BigInt, rootId)
          .query(`
            DELETE answer
            FROM dbo.AssessmentAnswers answer
            INNER JOIN dbo.Assessments assessment
              ON assessment.AssessmentId = answer.AssessmentId
            WHERE assessment.AssessmentRootId = @AssessmentRootId
               OR assessment.AssessmentId = @AssessmentRootId;
          `);

        // Delete newest descendants first to satisfy the self-referencing Corrects FK.
        for (const child of childAssessments.recordset) {
          await new sql.Request(transaction)
            .input('AssessmentId', sql.BigInt, child.AssessmentId)
            .query('DELETE FROM dbo.Assessments WHERE AssessmentId = @AssessmentId;');
        }

        await new sql.Request(transaction)
          .input('AssessmentId', sql.BigInt, assessmentId)
          .input('VisitDate', sql.Char(10), schedule.StartDateJalali)
          .input('EvaluationDate', sql.Char(10), evaluationDate)
          .input('AuditorName', sql.NVarChar(200), `${user.firstName} ${user.lastName}`.trim())
          .input('EvaluatorUserId', sql.BigInt, evaluatorId.toString())
          .input('UnitId', sql.Int, input.unitId)
          .input('AreaId', sql.Int, input.areaId)
          .input('QuestionSetId', sql.BigInt, schedule.QuestionSetId)
          .input('VisitScheduleId', sql.BigInt, schedule.VisitScheduleId)
          .input('S1', sql.Decimal(9, 3), score('S1'))
          .input('S2', sql.Decimal(9, 3), score('S2'))
          .input('S3', sql.Decimal(9, 3), score('S3'))
          .input('S4', sql.Decimal(9, 3), score('S4'))
          .input('S5', sql.Decimal(9, 3), score('S5'))
          .input('Total', sql.Decimal(9, 3), totalScore)
          .query(`
            UPDATE dbo.Assessments
            SET VisitDateJalali = @VisitDate,
                EvaluationDateJalali = @EvaluationDate,
                AuditorNameSnapshot = @AuditorName,
                EvaluatorUserId = @EvaluatorUserId,
                UnitId = @UnitId,
                AreaId = @AreaId,
                QuestionSetId = @QuestionSetId,
                VisitScheduleId = @VisitScheduleId,
                AssessmentRootId = AssessmentId,
                RevisionNumber = 1,
                CorrectsAssessmentId = NULL,
                S1Score = @S1,
                S2Score = @S2,
                S3Score = @S3,
                S4Score = @S4,
                S5Score = @S5,
                TotalScore = @Total
            WHERE AssessmentId = @AssessmentId;
          `);

        replacedExisting = true;
      }

      for (const answer of answers) {
        await new sql.Request(transaction)
          .input('AssessmentId', sql.BigInt, assessmentId)
          .input('QuestionId', sql.BigInt, answer.question.QuestionId)
          .input('QuestionNumber', sql.SmallInt, answer.question.QuestionNumber)
          .input('CategoryCode', sql.Char(2), answer.question.CategoryCode)
          .input('QuestionText', sql.NVarChar(1000), answer.question.QuestionText)
          .input('Weight', sql.Decimal(6, 3), answer.question.Weight)
          .input('Score', sql.TinyInt, answer.score)
          .input('Comment', sql.NVarChar(2000), answer.comment || null)
          .query(`
            INSERT INTO dbo.AssessmentAnswers
              (AssessmentId, QuestionId, QuestionNumber, CategoryCode,
               QuestionTextSnapshot, WeightSnapshot, Score, Comment)
            VALUES
              (@AssessmentId, @QuestionId, @QuestionNumber, @CategoryCode,
               @QuestionText, @Weight, @Score, @Comment);
          `);
      }

      await transaction.commit();
      return {
        success: true,
        assessmentId,
        replacedExisting,
        visitDateJalali: schedule.StartDateJalali,
        evaluationDateJalali: evaluationDate,
        scores: { S1: score('S1'), S2: score('S2'), S3: score('S3'), S4: score('S4'), S5: score('S5'), total: totalScore },
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }
}
