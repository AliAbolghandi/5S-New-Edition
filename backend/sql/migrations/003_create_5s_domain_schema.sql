/*
  5S domain schema for SQL Server 2022.
  Apply manually to the local development database db5S after review.
  This script creates structures only; it does not import workbook data.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.AssessmentImportBatches', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AssessmentImportBatches
    (
        ImportBatchId       UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_AssessmentImportBatches PRIMARY KEY,
        SourceFileName      NVARCHAR(260) NOT NULL,
        SourceSha256        CHAR(64) NOT NULL,
        ImportedBy          NVARCHAR(128) NOT NULL,
        ImportedAtUtc       DATETIME2(0) NOT NULL CONSTRAINT DF_AssessmentImportBatches_ImportedAtUtc DEFAULT SYSUTCDATETIME(),
        QuestionRows        INT NOT NULL,
        VisitRows           INT NOT NULL,
        AssessmentRows      INT NOT NULL,
        AnswerRows          INT NOT NULL,
        SummaryRows         INT NOT NULL,
        CONSTRAINT UQ_AssessmentImportBatches_SourceSha256 UNIQUE (SourceSha256),
        CONSTRAINT CK_AssessmentImportBatches_RowCounts CHECK
          (QuestionRows >= 0 AND VisitRows >= 0 AND AssessmentRows >= 0 AND AnswerRows >= 0 AND SummaryRows >= 0)
    );
END;

IF OBJECT_ID(N'dbo.OrgUnits', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.OrgUnits
    (
        UnitId          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_OrgUnits PRIMARY KEY,
        UnitName        NVARCHAR(150) NOT NULL,
        CreatedAtUtc    DATETIME2(0) NOT NULL CONSTRAINT DF_OrgUnits_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_OrgUnits_UnitName UNIQUE (UnitName)
    );
END;

IF OBJECT_ID(N'dbo.EvaluationAreas', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.EvaluationAreas
    (
        AreaId          INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_EvaluationAreas PRIMARY KEY,
        UnitId          INT NOT NULL,
        AreaName        NVARCHAR(150) NOT NULL,
        CreatedAtUtc    DATETIME2(0) NOT NULL CONSTRAINT DF_EvaluationAreas_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_EvaluationAreas_OrgUnits FOREIGN KEY (UnitId) REFERENCES dbo.OrgUnits(UnitId),
        CONSTRAINT UQ_EvaluationAreas_Unit_Area UNIQUE (UnitId, AreaName)
    );
END;

IF OBJECT_ID(N'dbo.QuestionSets', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.QuestionSets
    (
        QuestionSetId       BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_QuestionSets PRIMARY KEY,
        AreaId              INT NOT NULL,
        VersionNumber       INT NOT NULL,
        StatusCode          VARCHAR(20) NOT NULL CONSTRAINT DF_QuestionSets_StatusCode DEFAULT ('PUBLISHED'),
        SourceImportBatchId UNIQUEIDENTIFIER NULL,
        CreatedAtUtc        DATETIME2(0) NOT NULL CONSTRAINT DF_QuestionSets_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_QuestionSets_EvaluationAreas FOREIGN KEY (AreaId) REFERENCES dbo.EvaluationAreas(AreaId),
        CONSTRAINT FK_QuestionSets_ImportBatch FOREIGN KEY (SourceImportBatchId) REFERENCES dbo.AssessmentImportBatches(ImportBatchId),
        CONSTRAINT UQ_QuestionSets_Area_Version UNIQUE (AreaId, VersionNumber),
        CONSTRAINT CK_QuestionSets_Version CHECK (VersionNumber > 0),
        CONSTRAINT CK_QuestionSets_Status CHECK (StatusCode IN ('DRAFT', 'PUBLISHED', 'ARCHIVED'))
    );
END;

IF OBJECT_ID(N'dbo.Questions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Questions
    (
        QuestionId       BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Questions PRIMARY KEY,
        QuestionSetId    BIGINT NOT NULL,
        QuestionNumber   SMALLINT NOT NULL,
        CategoryCode     CHAR(2) NOT NULL,
        QuestionText     NVARCHAR(1000) NOT NULL,
        Weight           DECIMAL(6,3) NOT NULL,
        SourceRowNumber  INT NULL,
        CONSTRAINT FK_Questions_QuestionSets FOREIGN KEY (QuestionSetId) REFERENCES dbo.QuestionSets(QuestionSetId),
        CONSTRAINT UQ_Questions_Set_Number UNIQUE (QuestionSetId, QuestionNumber),
        CONSTRAINT CK_Questions_Category CHECK (CategoryCode IN ('S1','S2','S3','S4','S5')),
        CONSTRAINT CK_Questions_Weight CHECK (Weight > 0),
        CONSTRAINT CK_Questions_Number CHECK (QuestionNumber BETWEEN 1 AND 999)
    );
END;

IF OBJECT_ID(N'dbo.VisitSchedules', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.VisitSchedules
    (
        VisitScheduleId       BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_VisitSchedules PRIMARY KEY,
        StartDateJalali       CHAR(10) NOT NULL,
        EndDateJalali         CHAR(10) NOT NULL,
        UnitId                INT NULL,
        AreaId                INT NULL,
        AdminNameSnapshot     NVARCHAR(200) NULL,
        RegisteredAtSource    NVARCHAR(50) NULL,
        SourceRowNumber       INT NOT NULL,
        SourceImportBatchId   UNIQUEIDENTIFIER NOT NULL,
        CreatedAtUtc          DATETIME2(0) NOT NULL CONSTRAINT DF_VisitSchedules_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_VisitSchedules_OrgUnits FOREIGN KEY (UnitId) REFERENCES dbo.OrgUnits(UnitId),
        CONSTRAINT FK_VisitSchedules_EvaluationAreas FOREIGN KEY (AreaId) REFERENCES dbo.EvaluationAreas(AreaId),
        CONSTRAINT FK_VisitSchedules_ImportBatch FOREIGN KEY (SourceImportBatchId) REFERENCES dbo.AssessmentImportBatches(ImportBatchId),
        CONSTRAINT CK_VisitSchedules_UnitAreaPair CHECK
          ((UnitId IS NULL AND AreaId IS NULL) OR (UnitId IS NOT NULL AND AreaId IS NOT NULL)),
        CONSTRAINT CK_VisitSchedules_DateOrder CHECK (StartDateJalali <= EndDateJalali)
    );
END;

IF OBJECT_ID(N'dbo.Assessments', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Assessments
    (
        AssessmentId             BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Assessments PRIMARY KEY,
        VisitDateJalali          CHAR(10) NOT NULL,
        EvaluationDateJalali     CHAR(10) NOT NULL,
        AuditorNameSnapshot      NVARCHAR(200) NOT NULL,
        UnitId                   INT NOT NULL,
        AreaId                   INT NOT NULL,
        QuestionSetId            BIGINT NULL,
        RevisionNumber           INT NOT NULL CONSTRAINT DF_Assessments_RevisionNumber DEFAULT (1),
        CorrectsAssessmentId     BIGINT NULL,
        IsLegacyImported         BIT NOT NULL CONSTRAINT DF_Assessments_IsLegacyImported DEFAULT (0),
        SourceGroupKey           NVARCHAR(1000) NULL,
        SourceImportBatchId      UNIQUEIDENTIFIER NULL,
        LegacyS1                 DECIMAL(9,3) NULL,
        LegacyS2                 DECIMAL(9,3) NULL,
        LegacyS3                 DECIMAL(9,3) NULL,
        LegacyS4                 DECIMAL(9,3) NULL,
        LegacyS5                 DECIMAL(9,3) NULL,
        LegacyTotal              DECIMAL(9,3) NULL,
        CreatedAtUtc             DATETIME2(0) NOT NULL CONSTRAINT DF_Assessments_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT FK_Assessments_OrgUnits FOREIGN KEY (UnitId) REFERENCES dbo.OrgUnits(UnitId),
        CONSTRAINT FK_Assessments_EvaluationAreas FOREIGN KEY (AreaId) REFERENCES dbo.EvaluationAreas(AreaId),
        CONSTRAINT FK_Assessments_QuestionSets FOREIGN KEY (QuestionSetId) REFERENCES dbo.QuestionSets(QuestionSetId),
        CONSTRAINT FK_Assessments_Corrects FOREIGN KEY (CorrectsAssessmentId) REFERENCES dbo.Assessments(AssessmentId),
        CONSTRAINT FK_Assessments_ImportBatch FOREIGN KEY (SourceImportBatchId) REFERENCES dbo.AssessmentImportBatches(ImportBatchId),
        CONSTRAINT CK_Assessments_Revision CHECK (RevisionNumber > 0)
    );
    CREATE UNIQUE INDEX UX_Assessments_ImportBatch_Group
      ON dbo.Assessments
        (SourceImportBatchId, VisitDateJalali, EvaluationDateJalali,
         AuditorNameSnapshot, UnitId, AreaId)
      WHERE SourceImportBatchId IS NOT NULL AND SourceGroupKey IS NOT NULL;
    CREATE INDEX IX_Assessments_Area_Dates
      ON dbo.Assessments(UnitId, AreaId, VisitDateJalali, EvaluationDateJalali);
END;

IF OBJECT_ID(N'dbo.AssessmentAnswers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AssessmentAnswers
    (
        AssessmentAnswerId    BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_AssessmentAnswers PRIMARY KEY,
        AssessmentId          BIGINT NOT NULL,
        QuestionNumber        SMALLINT NOT NULL,
        CategoryCode          CHAR(2) NOT NULL,
        QuestionTextSnapshot  NVARCHAR(1000) NOT NULL,
        WeightSnapshot        DECIMAL(6,3) NOT NULL,
        Score                 TINYINT NOT NULL,
        Comment               NVARCHAR(2000) NULL,
        LegacyContribution    DECIMAL(9,3) NULL,
        SourceRowNumber       INT NULL,
        CONSTRAINT FK_AssessmentAnswers_Assessments FOREIGN KEY (AssessmentId) REFERENCES dbo.Assessments(AssessmentId),
        CONSTRAINT UQ_AssessmentAnswers_Assessment_Question UNIQUE (AssessmentId, QuestionNumber),
        CONSTRAINT CK_AssessmentAnswers_Category CHECK (CategoryCode IN ('S1','S2','S3','S4','S5')),
        CONSTRAINT CK_AssessmentAnswers_Weight CHECK (WeightSnapshot > 0),
        CONSTRAINT CK_AssessmentAnswers_Score CHECK (Score BETWEEN 0 AND 5),
        CONSTRAINT CK_AssessmentAnswers_QuestionNumber CHECK (QuestionNumber BETWEEN 1 AND 999)
    );
    CREATE INDEX IX_AssessmentAnswers_Assessment_Category
      ON dbo.AssessmentAnswers(AssessmentId, CategoryCode);
END;

COMMIT TRANSACTION;
