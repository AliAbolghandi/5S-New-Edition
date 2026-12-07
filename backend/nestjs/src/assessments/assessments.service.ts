import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as sql from 'mssql/msnodesqlv8';
import { DatabaseService } from '../database/database.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { SubmitAssessmentDto } from './dto/submit-assessment.dto';

const TEHRAN_TIME_ZONE = 'Asia/Tehran';

function currentTehranJalaliDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone: TEHRAN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  if (!values.year || !values.month || !values.day) {
    throw new Error('Unable to calculate the Tehran Jalali date.');
  }
  return `${values.year}/${values.month}/${values.day}`;
}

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

    const evaluationDate = currentTehranJalaliDate();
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
          INNER JOIN dbo.OrgUnits ou ON ou.UnitId = vs.UnitId
          INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = vs.AreaId AND ea.UnitId = vs.UnitId
          CROSS APPLY
          (
            SELECT TOP (1) qset.QuestionSetId
            FROM dbo.QuestionSets qset
            WHERE qset.AreaId = ea.AreaId AND qset.StatusCode = 'PUBLISHED'
            ORDER BY qset.VersionNumber DESC
          ) qs
          WHERE vs.UnitId = @UnitId AND vs.AreaId = @AreaId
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
      let previousAssessmentId: string | null = null;
      let revisionNumber = 1;
      if (rootResult.recordset.length === 0) {
        const insertedRoot = await new sql.Request(transaction)
          .input('VisitDate', sql.Char(10), schedule.StartDateJalali)
          .input('EvaluationDate', sql.Char(10), evaluationDate)
          .input('AuditorName', sql.NVarChar(200), `${user.firstName} ${user.lastName}`.trim())
          .input('EvaluatorUserId', sql.BigInt, evaluatorId.toString())
          .input('UnitId', sql.Int, input.unitId)
          .input('AreaId', sql.Int, input.areaId)
          .input('QuestionSetId', sql.BigInt, schedule.QuestionSetId)
          .input('S1', sql.Decimal(9, 3), score('S1'))
          .input('S2', sql.Decimal(9, 3), score('S2'))
          .input('S3', sql.Decimal(9, 3), score('S3'))
          .input('S4', sql.Decimal(9, 3), score('S4'))
          .input('S5', sql.Decimal(9, 3), score('S5'))
          .input('Total', sql.Decimal(9, 3), totalScore)
          .query(`
            INSERT INTO dbo.Assessments
              (VisitDateJalali, EvaluationDateJalali, AuditorNameSnapshot,
               EvaluatorUserId, UnitId, AreaId, QuestionSetId, RevisionNumber,
               S1Score, S2Score, S3Score, S4Score, S5Score, TotalScore)
            OUTPUT INSERTED.AssessmentId
            VALUES
              (@VisitDate, @EvaluationDate, @AuditorName,
               @EvaluatorUserId, @UnitId, @AreaId, @QuestionSetId, 1,
               @S1, @S2, @S3, @S4, @S5, @Total);
          `);
        rootId = String(insertedRoot.recordset[0].AssessmentId);
        await new sql.Request(transaction)
          .input('AssessmentId', sql.BigInt, rootId)
          .query('UPDATE dbo.Assessments SET AssessmentRootId = @AssessmentId WHERE AssessmentId = @AssessmentId;');
      } else {
        const root = rootResult.recordset[0];
        rootId = String(root.AssessmentRootId || root.AssessmentId);
        const latestResult = await new sql.Request(transaction)
          .input('AssessmentRootId', sql.BigInt, rootId)
          .query(`
            SELECT TOP (1) AssessmentId, RevisionNumber
            FROM dbo.Assessments WITH (UPDLOCK, HOLDLOCK)
            WHERE AssessmentRootId = @AssessmentRootId
            ORDER BY RevisionNumber DESC;
          `);
        const latest = latestResult.recordset[0];
        if (!latest) throw new ConflictException('زنجیره نسخه‌های ارزیابی معتبر نیست.');
        previousAssessmentId = String(latest.AssessmentId);
        revisionNumber = Number(latest.RevisionNumber) + 1;

        const insertedRevision = await new sql.Request(transaction)
          .input('VisitDate', sql.Char(10), schedule.StartDateJalali)
          .input('EvaluationDate', sql.Char(10), evaluationDate)
          .input('AuditorName', sql.NVarChar(200), `${user.firstName} ${user.lastName}`.trim())
          .input('EvaluatorUserId', sql.BigInt, evaluatorId.toString())
          .input('UnitId', sql.Int, input.unitId)
          .input('AreaId', sql.Int, input.areaId)
          .input('QuestionSetId', sql.BigInt, schedule.QuestionSetId)
          .input('RevisionNumber', sql.Int, revisionNumber)
          .input('CorrectsAssessmentId', sql.BigInt, previousAssessmentId)
          .input('AssessmentRootId', sql.BigInt, rootId)
          .input('S1', sql.Decimal(9, 3), score('S1'))
          .input('S2', sql.Decimal(9, 3), score('S2'))
          .input('S3', sql.Decimal(9, 3), score('S3'))
          .input('S4', sql.Decimal(9, 3), score('S4'))
          .input('S5', sql.Decimal(9, 3), score('S5'))
          .input('Total', sql.Decimal(9, 3), totalScore)
          .query(`
            INSERT INTO dbo.Assessments
              (VisitDateJalali, EvaluationDateJalali, AuditorNameSnapshot,
               EvaluatorUserId, UnitId, AreaId, QuestionSetId, RevisionNumber,
               CorrectsAssessmentId, AssessmentRootId,
               S1Score, S2Score, S3Score, S4Score, S5Score, TotalScore)
            OUTPUT INSERTED.AssessmentId
            VALUES
              (@VisitDate, @EvaluationDate, @AuditorName,
               @EvaluatorUserId, @UnitId, @AreaId, @QuestionSetId, @RevisionNumber,
               @CorrectsAssessmentId, @AssessmentRootId,
               @S1, @S2, @S3, @S4, @S5, @Total);
          `);
        void insertedRevision;
      }

      const assessmentIdResult = await new sql.Request(transaction)
        .input('AssessmentRootId', sql.BigInt, rootId)
        .input('RevisionNumber', sql.Int, revisionNumber)
        .query('SELECT AssessmentId FROM dbo.Assessments WHERE AssessmentRootId = @AssessmentRootId AND RevisionNumber = @RevisionNumber;');
      const assessmentId = String(assessmentIdResult.recordset[0].AssessmentId);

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
        revisionNumber,
        correctedAssessmentId: previousAssessmentId,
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
