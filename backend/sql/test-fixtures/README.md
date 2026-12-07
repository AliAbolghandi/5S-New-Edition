# Isolated assessment resubmission fixture

These scripts create synthetic data only in the local development database. They do not create assessment records; assessments are submitted through the NestJS API.

## 1. Prepare the temporary password hash

From the backend/nestjs folder, run:

\`\`\`powershell
node -e "const a=require('argon2'); const r=require('readline').createInterface({input:process.stdin,output:process.stdout}); r.question('Temporary test password: ', async p=>{try{console.log(await a.hash(p,{type:a.argon2id}));}finally{r.close();}})"
\`\`\`

Enter a temporary password of at least 8 characters. Copy the output beginning with $argon2id$ into @TestPasswordHash in 001_create_assessment_resubmission_fixture.sql. The password itself is not stored in the repository or SQL setup script.

Default test accounts:

| Account | Phone |
|---|---|
| Evaluator A | 09000000001 |
| Evaluator B | 09000000002 |

If either phone is already present, choose two unused 11-digit test phone numbers and update both setup and cleanup scripts. Never reuse an operational account.

## 2. Create the fixture

In SSMS, connect to ws-abolghandii-01, select db5S, review and execute 001_create_assessment_resubmission_fixture.sql.

The script also enforces the server/database target, checks migration 005, refuses existing test phones/fixture markers, and uses one transaction. It creates:

- Two EVALUATOR test accounts
- Two test units and three test areas
- Three published question sets, each with 32 synthetic questions
- Three active visit schedules
- One dedicated import-batch marker

The schedules use a wide Jalali date range so they are active for the current Tehran date. Their initial logical visit date is 1400/01/01.

## 3. Test the API behavior

Use the frontend assessment page and the temporary test credentials. Answer all 32 questions in every submission.

1. Sign in as Evaluator A. Submit Unit A / Area A1. Expected: `replacedExisting: false`; record the returned `assessmentId`.
2. Without changing evaluator, unit, area, or visit schedule, change at least one answer and submit again. Expected: `replacedExisting: true` and the same `assessmentId`; the existing assessment's answers/scores must now reflect the second submission.
3. Sign in as Evaluator B and submit Unit A / Area A1. Expected: `replacedExisting: false` and a different assessment ID.
4. Sign in as Evaluator A and submit Unit A / Area A2. Expected: `replacedExisting: false` and a different assessment ID.
5. Sign in as Evaluator A and submit Unit B / Area B1. Expected: `replacedExisting: false` and a different assessment ID.

After these five submissions (the second is a replacement), there must be four distinct assessment rows: Evaluator A/A1, Evaluator B/A1, Evaluator A/A2, and Evaluator A/Unit B/B1. Each row must have exactly 32 answer rows.

### Test a changed visit date

After the first Evaluator A / Unit A / Area A1 assessment exists, run this one-purpose update in SSMS:

\`\`\`sql
UPDATE vs
SET StartDateJalali = '1401/01/01'
FROM dbo.VisitSchedules vs
INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = vs.AreaId
WHERE vs.SourceImportBatchId =
(
    SELECT ImportBatchId
    FROM dbo.AssessmentImportBatches
    WHERE SourceFileName = N'LOCAL_TEST_FIXTURE_ASSESSMENT_RESUBMISSION_2026_12_07'
      AND ImportedBy = N'LOCAL_TEST_FIXTURE_SCRIPT'
)
AND ea.AreaName = N'ZZ_TEST_ONLY_AREA_A1_20261207';
\`\`\`

The new start date remains before the current date and therefore the schedule remains active. Sign in as Evaluator A and submit Unit A / Area A1 again. Expected: a separate assessment with VisitDateJalali = 1401/01/01, not a replacement of the earlier 1400/01/01 assessment.

## 4. Read-only verification

Run this query after the API tests:

\`\`\`sql
DECLARE @BatchId uniqueidentifier =
(
    SELECT ImportBatchId
    FROM dbo.AssessmentImportBatches
    WHERE SourceFileName = N'LOCAL_TEST_FIXTURE_ASSESSMENT_RESUBMISSION_2026_12_07'
      AND ImportedBy = N'LOCAL_TEST_FIXTURE_SCRIPT'
);

SELECT
    a.AssessmentId,
    u.PhoneNumber AS EvaluatorPhone,
    ou.UnitName,
    ea.AreaName,
    a.VisitDateJalali,
    a.EvaluationDateJalali,
    a.S1Score, a.S2Score, a.S3Score, a.S4Score, a.S5Score, a.TotalScore,
    COUNT(aa.AssessmentAnswerId) AS AnswerCount
FROM dbo.Assessments a
INNER JOIN dbo.QuestionSets qs ON qs.QuestionSetId = a.QuestionSetId
INNER JOIN dbo.EvaluationAreas ea ON ea.AreaId = a.AreaId
INNER JOIN dbo.OrgUnits ou ON ou.UnitId = a.UnitId
LEFT JOIN dbo.AppUsers u ON u.UserId = a.EvaluatorUserId
LEFT JOIN dbo.AssessmentAnswers aa ON aa.AssessmentId = a.AssessmentId
WHERE qs.SourceImportBatchId = @BatchId
GROUP BY
    a.AssessmentId, u.PhoneNumber, ou.UnitName, ea.AreaName,
    a.VisitDateJalali, a.EvaluationDateJalali,
    a.S1Score, a.S2Score, a.S3Score, a.S4Score, a.S5Score, a.TotalScore
ORDER BY u.PhoneNumber, ou.UnitName, ea.AreaName, a.VisitDateJalali;
\`\`\`

Expected after the four identity scenarios and the additional visit-date scenario:

- Five distinct logical assessments (one per distinct four-part identity).
- Exactly 32 answer rows per assessment.
- For the same-key resubmission, the original and second API responses show the same assessmentId; only one database assessment remains for that identity and its answers/scores reflect the second submission.
- No operational records are included in this query because it is scoped to the fixture's question-set batch.

## 5. Cleanup

After recording the test results, review and execute 002_cleanup_assessment_resubmission_fixture.sql in SSMS. It deletes only assessments tied to the fixture question sets, the fixture's schedules/question sets/areas/units, the two test users and their sessions, and the fixture batch. It stops and rolls back if either test user has an assessment outside this fixture.

Do not run cleanup until testing and read-only verification are complete.
