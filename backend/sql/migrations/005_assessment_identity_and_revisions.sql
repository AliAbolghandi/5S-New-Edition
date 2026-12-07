/*
  Migration 005 — authenticated assessment ownership, revision chains and scores.
  Manual execution only. Review and apply to the intended SQL Server database.
  Legacy imported rows remain nullable/unmapped; no user IDs are inferred.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF COL_LENGTH('dbo.Assessments', 'EvaluatorUserId') IS NULL
  ALTER TABLE dbo.Assessments ADD EvaluatorUserId BIGINT NULL;

IF COL_LENGTH('dbo.Assessments', 'AssessmentRootId') IS NULL
  ALTER TABLE dbo.Assessments ADD AssessmentRootId BIGINT NULL;

IF COL_LENGTH('dbo.Assessments', 'S1Score') IS NULL
  ALTER TABLE dbo.Assessments ADD S1Score DECIMAL(9,3) NULL;
IF COL_LENGTH('dbo.Assessments', 'S2Score') IS NULL
  ALTER TABLE dbo.Assessments ADD S2Score DECIMAL(9,3) NULL;
IF COL_LENGTH('dbo.Assessments', 'S3Score') IS NULL
  ALTER TABLE dbo.Assessments ADD S3Score DECIMAL(9,3) NULL;
IF COL_LENGTH('dbo.Assessments', 'S4Score') IS NULL
  ALTER TABLE dbo.Assessments ADD S4Score DECIMAL(9,3) NULL;
IF COL_LENGTH('dbo.Assessments', 'S5Score') IS NULL
  ALTER TABLE dbo.Assessments ADD S5Score DECIMAL(9,3) NULL;
IF COL_LENGTH('dbo.Assessments', 'TotalScore') IS NULL
  ALTER TABLE dbo.Assessments ADD TotalScore DECIMAL(9,3) NULL;

IF COL_LENGTH('dbo.AssessmentAnswers', 'QuestionId') IS NULL
  ALTER TABLE dbo.AssessmentAnswers ADD QuestionId BIGINT NULL;

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Assessments_EvaluatorUser')
  ALTER TABLE dbo.Assessments WITH CHECK
    ADD CONSTRAINT FK_Assessments_EvaluatorUser
    FOREIGN KEY (EvaluatorUserId) REFERENCES dbo.AppUsers(UserId);

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_Assessments_AssessmentRoot')
  ALTER TABLE dbo.Assessments WITH CHECK
    ADD CONSTRAINT FK_Assessments_AssessmentRoot
    FOREIGN KEY (AssessmentRootId) REFERENCES dbo.Assessments(AssessmentId);

IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_AssessmentAnswers_Questions')
  ALTER TABLE dbo.AssessmentAnswers WITH CHECK
    ADD CONSTRAINT FK_AssessmentAnswers_Questions
    FOREIGN KEY (QuestionId) REFERENCES dbo.Questions(QuestionId);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Assessments') AND name = 'IX_Assessments_NewLogicalIdentity')
  EXEC sys.sp_executesql N'CREATE INDEX IX_Assessments_NewLogicalIdentity
    ON dbo.Assessments(EvaluatorUserId, UnitId, AreaId, VisitDateJalali, RevisionNumber)
    INCLUDE (AssessmentId, AssessmentRootId)
    WHERE EvaluatorUserId IS NOT NULL AND IsLegacyImported = 0;';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Assessments') AND name = 'UX_Assessments_NewLogicalRoot')
  EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_Assessments_NewLogicalRoot
    ON dbo.Assessments(EvaluatorUserId, UnitId, AreaId, VisitDateJalali)
    WHERE EvaluatorUserId IS NOT NULL AND IsLegacyImported = 0 AND RevisionNumber = 1;';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.Assessments') AND name = 'UX_Assessments_Root_Revision')
  EXEC sys.sp_executesql N'CREATE UNIQUE INDEX UX_Assessments_Root_Revision
    ON dbo.Assessments(AssessmentRootId, RevisionNumber)
    WHERE AssessmentRootId IS NOT NULL;';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.AssessmentAnswers') AND name = 'IX_AssessmentAnswers_QuestionId')
  EXEC sys.sp_executesql N'CREATE INDEX IX_AssessmentAnswers_QuestionId
    ON dbo.AssessmentAnswers(QuestionId)
    WHERE QuestionId IS NOT NULL;';

COMMIT TRANSACTION;
