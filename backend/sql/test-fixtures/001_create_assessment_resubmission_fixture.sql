/*
  LOCAL-ONLY synthetic fixture for assessment replacement integration testing.
  Target is deliberately restricted to machine ws-abolghandii-01 / database db5S.
  This script creates no real operational users, units, areas, schedules or assessments.
  It does not create assessment records; submit those through the NestJS API.
  
  BEFORE RUNNING:
  1) Generate an Argon2id hash in backend/nestjs:
     node -e "const a=require('argon2'); const r=require('readline').createInterface({input:process.stdin,output:process.stdout}); r.question('Temporary test password: ', async p=>{try{console.log(await a.hash(p,{type:a.argon2id}));}finally{r.close();}})"
  2) Paste the resulting $argon2id$... value into @TestPasswordHash below.
  3) If either test phone is already used, change @TestPhoneA / @TestPhoneB here
     AND in 002_cleanup_assessment_resubmission_fixture.sql.
  4) Execute manually in SSMS, connected to the local db5S database.

  Login test users:
    Phone A: 09000000001
    Phone B: 09000000002
  Password: the temporary password you hashed above (not stored in this file).
*/
USE [db5S];
SET NOCOUNT ON;
SET XACT_ABORT ON;

IF LOWER(CONVERT(nvarchar(128), SERVERPROPERTY('MachineName'))) <> N'ws-abolghandii-01'
    THROW 51000, 'Safety stop: this fixture is allowed only on ws-abolghandii-01.', 1;
IF DB_NAME() <> N'db5S'
    THROW 51001, 'Safety stop: this fixture is allowed only in db5S.', 1;

DECLARE @TestPhoneA nvarchar(20) = N'09000000001';
DECLARE @TestPhoneB nvarchar(20) = N'09000000002';
DECLARE @TestPasswordHash nvarchar(255) = N'PASTE_ARGON2ID_HASH_HERE';
DECLARE @SourceFileName nvarchar(260) = N'LOCAL_TEST_FIXTURE_ASSESSMENT_RESUBMISSION_2026_12_07';
DECLARE @SourceSha256 char(64) = '1232ad3b8a0d14a415776cc8e970154856e3361370f244b42b46b4e266bb140b';

IF @TestPasswordHash NOT LIKE N'$argon2id$%'
    THROW 51002, 'Paste a valid Argon2id hash into @TestPasswordHash before execution.', 1;
IF @TestPhoneA = @TestPhoneB
    THROW 51003, 'The two test phone numbers must be different.', 1;
IF LEN(@TestPhoneA) <> 11 OR @TestPhoneA NOT LIKE N'09_________' OR @TestPhoneA LIKE N'%[^0-9]%'
   OR LEN(@TestPhoneB) <> 11 OR @TestPhoneB NOT LIKE N'09_________' OR @TestPhoneB LIKE N'%[^0-9]%'
    THROW 51004, 'Test phone numbers must use the 11-digit 09XXXXXXXXX format.', 1;

IF OBJECT_ID(N'dbo.AppUsers', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppRoles', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AppSessions', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AssessmentImportBatches', N'U') IS NULL
 OR OBJECT_ID(N'dbo.OrgUnits', N'U') IS NULL
 OR OBJECT_ID(N'dbo.EvaluationAreas', N'U') IS NULL
 OR OBJECT_ID(N'dbo.QuestionSets', N'U') IS NULL
 OR OBJECT_ID(N'dbo.Questions', N'U') IS NULL
 OR OBJECT_ID(N'dbo.VisitSchedules', N'U') IS NULL
 OR OBJECT_ID(N'dbo.Assessments', N'U') IS NULL
 OR OBJECT_ID(N'dbo.AssessmentAnswers', N'U') IS NULL
    THROW 51005, 'Required 5S tables are missing. Verify migrations 001, 002, 003 and 005 first.', 1;

IF COL_LENGTH(N'dbo.Assessments', N'EvaluatorUserId') IS NULL
 OR COL_LENGTH(N'dbo.Assessments', N'AssessmentRootId') IS NULL
 OR COL_LENGTH(N'dbo.AssessmentAnswers', N'QuestionId') IS NULL
    THROW 51006, 'Assessment migration 005 columns are missing.', 1;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Assessments_EvaluatorUser' AND is_disabled = 0)
 OR NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_Assessments_AssessmentRoot' AND is_disabled = 0)
 OR NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N'FK_AssessmentAnswers_Questions' AND is_disabled = 0)
 OR NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Assessments') AND name = N'UX_Assessments_NewLogicalRoot' AND is_disabled = 0)
    THROW 51007, 'Migration 005 foreign keys or required unique index are missing/disabled.', 1;

IF NOT EXISTS (SELECT 1 FROM dbo.AppRoles WHERE RoleCode = N'EVALUATOR')
    THROW 51008, 'EVALUATOR role is missing. Verify migration 001.', 1;

IF EXISTS (SELECT 1 FROM dbo.AppUsers WHERE PhoneNumber IN (@TestPhoneA, @TestPhoneB))
    THROW 51009, 'A configured test phone already exists. Choose unused test phone numbers; do not reuse an existing account.', 1;

IF EXISTS (SELECT 1 FROM dbo.OrgUnits WHERE UnitName IN
    (N'ZZ_TEST_ONLY_5S_UNIT_A_20261207', N'ZZ_TEST_ONLY_5S_UNIT_B_20261207'))
 OR EXISTS (SELECT 1 FROM dbo.AssessmentImportBatches WHERE SourceFileName = @SourceFileName)
    THROW 51010, 'A fixture with this marker already exists. Run its cleanup script before recreating it.', 1;

BEGIN TRANSACTION;

DECLARE @BatchId uniqueidentifier = NEWID();
INSERT dbo.AssessmentImportBatches
    (ImportBatchId, SourceFileName, SourceSha256, ImportedBy,
     QuestionRows, VisitRows, AssessmentRows, AnswerRows, SummaryRows)
VALUES
    (@BatchId, @SourceFileName, @SourceSha256, N'LOCAL_TEST_FIXTURE_SCRIPT',
     96, 3, 0, 0, 0);

DECLARE @Units TABLE (FixtureCode varchar(10) NOT NULL, UnitId int NOT NULL);
INSERT dbo.OrgUnits (UnitName)
OUTPUT 'UNIT_A', INSERTED.UnitId INTO @Units (FixtureCode, UnitId)
VALUES (N'ZZ_TEST_ONLY_5S_UNIT_A_20261207');
INSERT dbo.OrgUnits (UnitName)
OUTPUT 'UNIT_B', INSERTED.UnitId INTO @Units (FixtureCode, UnitId)
VALUES (N'ZZ_TEST_ONLY_5S_UNIT_B_20261207');

DECLARE @Areas TABLE (FixtureCode varchar(10) NOT NULL, UnitId int NOT NULL, AreaId int NOT NULL);
INSERT dbo.EvaluationAreas (UnitId, AreaName)
OUTPUT 'AREA_A1', INSERTED.UnitId, INSERTED.AreaId INTO @Areas (FixtureCode, UnitId, AreaId)
SELECT UnitId, N'ZZ_TEST_ONLY_AREA_A1_20261207' FROM @Units WHERE FixtureCode = 'UNIT_A';
INSERT dbo.EvaluationAreas (UnitId, AreaName)
OUTPUT 'AREA_A2', INSERTED.UnitId, INSERTED.AreaId INTO @Areas (FixtureCode, UnitId, AreaId)
SELECT UnitId, N'ZZ_TEST_ONLY_AREA_A2_20261207' FROM @Units WHERE FixtureCode = 'UNIT_A';
INSERT dbo.EvaluationAreas (UnitId, AreaName)
OUTPUT 'AREA_B1', INSERTED.UnitId, INSERTED.AreaId INTO @Areas (FixtureCode, UnitId, AreaId)
SELECT UnitId, N'ZZ_TEST_ONLY_AREA_B1_20261207' FROM @Units WHERE FixtureCode = 'UNIT_B';

DECLARE @QuestionSets TABLE (AreaId int NOT NULL, QuestionSetId bigint NOT NULL);
INSERT dbo.QuestionSets (AreaId, VersionNumber, StatusCode, SourceImportBatchId)
OUTPUT INSERTED.AreaId, INSERTED.QuestionSetId INTO @QuestionSets (AreaId, QuestionSetId)
SELECT AreaId, 1, 'PUBLISHED', @BatchId
FROM @Areas;

DECLARE @QuestionTemplate TABLE (QuestionNumber smallint NOT NULL, CategoryCode char(2) NOT NULL);
INSERT @QuestionTemplate (QuestionNumber, CategoryCode)
VALUES
(1,'S1'),(2,'S1'),(3,'S1'),(4,'S1'),(5,'S1'),(6,'S1'),(7,'S1'),
(8,'S2'),(9,'S2'),(10,'S2'),(11,'S2'),(12,'S2'),(13,'S2'),(14,'S2'),
(15,'S3'),(16,'S3'),(17,'S3'),(18,'S3'),(19,'S3'),(20,'S3'),
(21,'S4'),(22,'S4'),(23,'S4'),(24,'S4'),(25,'S4'),(26,'S4'),
(27,'S5'),(28,'S5'),(29,'S5'),(30,'S5'),(31,'S5'),(32,'S5');

;WITH QuestionRows AS
(
    SELECT
        qs.QuestionSetId,
        qt.QuestionNumber,
        qt.CategoryCode,
        COUNT(*) OVER (PARTITION BY qs.QuestionSetId, qt.CategoryCode) AS CategoryCount,
        ROW_NUMBER() OVER (PARTITION BY qs.QuestionSetId, qt.CategoryCode ORDER BY qt.QuestionNumber) AS CategoryRowNumber
    FROM @QuestionSets qs
    CROSS JOIN @QuestionTemplate qt
)
INSERT dbo.Questions (QuestionSetId, QuestionNumber, CategoryCode, QuestionText, Weight, SourceRowNumber)
SELECT
    QuestionSetId,
    QuestionNumber,
    CategoryCode,
    CONCAT(N'سؤال آزمایشی - ', CategoryCode, N' - ', RIGHT(CONCAT(N'0', QuestionNumber), 2)),
    CAST(
        CASE
            WHEN CategoryRowNumber < CategoryCount
                THEN ROUND(20.0 / CategoryCount, 3)
            ELSE 20.0 - ROUND(20.0 / CategoryCount, 3) * (CategoryCount - 1)
        END AS decimal(6,3)),
    NULL
FROM QuestionRows;

INSERT dbo.VisitSchedules
    (StartDateJalali, EndDateJalali, UnitId, AreaId, AdminNameSnapshot,
     RegisteredAtSource, SourceRowNumber, SourceImportBatchId)
SELECT
    '1400/01/01', '1499/12/29', a.UnitId, a.AreaId,
    N'LOCAL TEST FIXTURE', N'LOCAL TEST FIXTURE', 1, @BatchId
FROM @Areas a;

DECLARE @RoleId smallint = (SELECT RoleId FROM dbo.AppRoles WHERE RoleCode = N'EVALUATOR');
DECLARE @TestUsers TABLE (FixtureCode varchar(10) NOT NULL, UserId bigint NOT NULL, PhoneNumber nvarchar(20) NOT NULL);

INSERT dbo.AppUsers (FirstName, LastName, PhoneNumber, PasswordHash, RoleId, IsActive)
OUTPUT 'USER_A', INSERTED.UserId, INSERTED.PhoneNumber
    INTO @TestUsers (FixtureCode, UserId, PhoneNumber)
VALUES (N'کاربر آزمایشی', N'ارزیاب اول', @TestPhoneA, @TestPasswordHash, @RoleId, 1);

INSERT dbo.AppUsers (FirstName, LastName, PhoneNumber, PasswordHash, RoleId, IsActive)
OUTPUT 'USER_B', INSERTED.UserId, INSERTED.PhoneNumber
    INTO @TestUsers (FixtureCode, UserId, PhoneNumber)
VALUES (N'کاربر آزمایشی', N'ارزیاب دوم', @TestPhoneB, @TestPasswordHash, @RoleId, 1);

IF (SELECT COUNT(*) FROM dbo.Questions q INNER JOIN @QuestionSets qs ON qs.QuestionSetId = q.QuestionSetId) <> 96
    THROW 51011, 'Fixture question count check failed; transaction will roll back.', 1;

IF EXISTS
(
    SELECT q.QuestionSetId, q.CategoryCode
    FROM dbo.Questions q
    INNER JOIN @QuestionSets qs ON qs.QuestionSetId = q.QuestionSetId
    GROUP BY q.QuestionSetId, q.CategoryCode
    HAVING COUNT(*) NOT IN (6,7) OR ABS(SUM(q.Weight) - 20.0) > 0.001
)
    THROW 51012, 'Fixture category count/weight check failed; transaction will roll back.', 1;

COMMIT TRANSACTION;

SELECT N'FIXTURE CREATED' AS Result, @BatchId AS FixtureBatchId;
SELECT FixtureCode, PhoneNumber, UserId FROM @TestUsers ORDER BY FixtureCode;
SELECT a.FixtureCode, u.UnitName, e.AreaName, e.AreaId, qs.QuestionSetId, vs.VisitScheduleId,
       vs.StartDateJalali, vs.EndDateJalali
FROM @Areas a
INNER JOIN dbo.EvaluationAreas e ON e.AreaId = a.AreaId
INNER JOIN dbo.OrgUnits u ON u.UnitId = a.UnitId
INNER JOIN @QuestionSets qs ON qs.AreaId = a.AreaId
INNER JOIN dbo.VisitSchedules vs ON vs.AreaId = a.AreaId AND vs.UnitId = a.UnitId
WHERE vs.SourceImportBatchId = @BatchId
ORDER BY a.FixtureCode;
SELECT N'Password is the temporary password used to generate the pasted Argon2id hash.' AS LoginNote;
