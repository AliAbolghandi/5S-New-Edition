/*
  LOCAL-ONLY cleanup for 001_create_assessment_resubmission_fixture.sql.
  Deletes only records linked to the exact fixture batch and test question sets.
  If unexpected references are found, the transaction is rolled back.
  If test phone values were changed in the setup script, change them here too.
*/
USE [db5S];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF LOWER(CONVERT(nvarchar(128), SERVERPROPERTY('MachineName'))) <> N'ws-abolghandii-01'
    THROW 51100, 'Safety stop: fixture cleanup is allowed only on ws-abolghandii-01.', 1;
IF DB_NAME() <> N'db5S'
    THROW 51101, 'Safety stop: fixture cleanup is allowed only in db5S.', 1;

DECLARE @TestPhoneA nvarchar(20) = N'09000000001';
DECLARE @TestPhoneB nvarchar(20) = N'09000000002';
DECLARE @SourceFileName nvarchar(260) = N'LOCAL_TEST_FIXTURE_ASSESSMENT_RESUBMISSION_2026_12_07';
DECLARE @BatchId uniqueidentifier =
(
    SELECT ImportBatchId
    FROM dbo.AssessmentImportBatches
    WHERE SourceFileName = @SourceFileName
      AND ImportedBy = N'LOCAL_TEST_FIXTURE_SCRIPT'
);

IF @BatchId IS NULL
    THROW 51102, 'The exact test fixture batch was not found. No data was deleted.', 1;

DECLARE @QuestionSets TABLE (QuestionSetId bigint PRIMARY KEY);
INSERT @QuestionSets (QuestionSetId)
SELECT QuestionSetId FROM dbo.QuestionSets WHERE SourceImportBatchId = @BatchId;

DECLARE @TestUsers TABLE (UserId bigint PRIMARY KEY);
INSERT @TestUsers (UserId)
SELECT UserId FROM dbo.AppUsers
WHERE PhoneNumber IN (@TestPhoneA, @TestPhoneB)
  AND FirstName = N'کاربر آزمایشی';

IF EXISTS
(
    SELECT 1
    FROM dbo.Assessments
    WHERE EvaluatorUserId IN (SELECT UserId FROM @TestUsers)
      AND (QuestionSetId IS NULL OR QuestionSetId NOT IN (SELECT QuestionSetId FROM @QuestionSets))
)
    THROW 51103, 'A test user is referenced by an assessment outside this fixture. Cleanup stopped.', 1;

BEGIN TRANSACTION;

DELETE aa
FROM dbo.AssessmentAnswers aa
INNER JOIN dbo.Assessments a ON a.AssessmentId = aa.AssessmentId
WHERE a.QuestionSetId IN (SELECT QuestionSetId FROM @QuestionSets);

WHILE 1 = 1
BEGIN
    DELETE a
    FROM dbo.Assessments a
    WHERE a.QuestionSetId IN (SELECT QuestionSetId FROM @QuestionSets)
      AND NOT EXISTS
      (
          SELECT 1
          FROM dbo.Assessments child
          WHERE child.AssessmentId <> a.AssessmentId
            AND (child.AssessmentRootId = a.AssessmentId OR child.CorrectsAssessmentId = a.AssessmentId)
      );

    IF @@ROWCOUNT = 0 BREAK;
END;

IF EXISTS (SELECT 1 FROM dbo.Assessments WHERE QuestionSetId IN (SELECT QuestionSetId FROM @QuestionSets))
    THROW 51104, 'Assessment rows remain linked to the fixture; cleanup rolled back.', 1;

DELETE FROM dbo.AppSessions WHERE UserId IN (SELECT UserId FROM @TestUsers);
DELETE FROM dbo.VisitSchedules WHERE SourceImportBatchId = @BatchId;
DELETE FROM dbo.Questions WHERE QuestionSetId IN (SELECT QuestionSetId FROM @QuestionSets);
DELETE FROM dbo.QuestionSets WHERE SourceImportBatchId = @BatchId;

DELETE ea
FROM dbo.EvaluationAreas ea
WHERE ea.AreaName IN
    (N'ZZ_TEST_ONLY_AREA_A1_20261207', N'ZZ_TEST_ONLY_AREA_A2_20261207', N'ZZ_TEST_ONLY_AREA_B1_20261207')
  AND ea.UnitId IN
    (SELECT UnitId FROM dbo.OrgUnits
     WHERE UnitName IN (N'ZZ_TEST_ONLY_5S_UNIT_A_20261207', N'ZZ_TEST_ONLY_5S_UNIT_B_20261207'));

DELETE FROM dbo.OrgUnits
WHERE UnitName IN (N'ZZ_TEST_ONLY_5S_UNIT_A_20261207', N'ZZ_TEST_ONLY_5S_UNIT_B_20261207');

DELETE FROM dbo.AppUsers WHERE UserId IN (SELECT UserId FROM @TestUsers);
DELETE FROM dbo.AssessmentImportBatches WHERE ImportBatchId = @BatchId;

COMMIT TRANSACTION;
SELECT N'FIXTURE CLEANED' AS Result, @BatchId AS RemovedFixtureBatchId;
