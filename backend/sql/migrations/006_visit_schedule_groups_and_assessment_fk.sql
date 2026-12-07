/*
  Migration 006 — grouped visit schedules, audit trail and assessment FK.
  Manual execution only. Review and back up db5S before applying.
  Legacy groups are formed only by exact StartDateJalali + EndDateJalali.
  Legacy assessments are deliberately NOT mapped; VisitScheduleId remains NULL.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.VisitScheduleGroups', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.VisitScheduleGroups
  (
    VisitGroupId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_VisitScheduleGroups PRIMARY KEY,
    StartDateJalali CHAR(10) NOT NULL,
    EndDateJalali CHAR(10) NOT NULL,
    AdminNameSnapshot NVARCHAR(200) NULL,
    CreatedByUserId BIGINT NULL,
    UpdatedByUserId BIGINT NULL,
    IsActive BIT NOT NULL CONSTRAINT DF_VisitScheduleGroups_IsActive DEFAULT (1),
    CreatedAtUtc DATETIME2(0) NOT NULL CONSTRAINT DF_VisitScheduleGroups_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
    UpdatedAtUtc DATETIME2(0) NULL,
    CONSTRAINT CK_VisitScheduleGroups_DateOrder CHECK (StartDateJalali <= EndDateJalali),
    CONSTRAINT FK_VisitScheduleGroups_CreatedBy FOREIGN KEY (CreatedByUserId) REFERENCES dbo.AppUsers(UserId),
    CONSTRAINT FK_VisitScheduleGroups_UpdatedBy FOREIGN KEY (UpdatedByUserId) REFERENCES dbo.AppUsers(UserId)
  );
END;

IF COL_LENGTH('dbo.VisitSchedules', 'VisitGroupId') IS NULL
  ALTER TABLE dbo.VisitSchedules ADD VisitGroupId BIGINT NULL;
IF COL_LENGTH('dbo.VisitSchedules', 'IsActive') IS NULL
  ALTER TABLE dbo.VisitSchedules ADD IsActive BIT NOT NULL
    CONSTRAINT DF_VisitSchedules_IsActive DEFAULT (1) WITH VALUES;

IF EXISTS
(
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID(N'dbo.VisitSchedules')
    AND name = N'SourceRowNumber' AND is_nullable = 0
)
  ALTER TABLE dbo.VisitSchedules ALTER COLUMN SourceRowNumber INT NULL;

IF EXISTS
(
  SELECT 1 FROM sys.columns
  WHERE object_id = OBJECT_ID(N'dbo.VisitSchedules')
    AND name = N'SourceImportBatchId' AND is_nullable = 0
)
  ALTER TABLE dbo.VisitSchedules ALTER COLUMN SourceImportBatchId UNIQUEIDENTIFIER NULL;

-- One parent group for each exact legacy date pair. The inner query already
-- aggregates each date pair; the outer query must not aggregate it again.
INSERT INTO dbo.VisitScheduleGroups (StartDateJalali, EndDateJalali, AdminNameSnapshot, CreatedAtUtc)
SELECT grouped.StartDateJalali, grouped.EndDateJalali,
       grouped.AdminNameSnapshot, grouped.CreatedAtUtc
FROM
(
  SELECT StartDateJalali, EndDateJalali,
         MAX(AdminNameSnapshot) AS AdminNameSnapshot,
         MIN(CreatedAtUtc) AS CreatedAtUtc
  FROM dbo.VisitSchedules
  GROUP BY StartDateJalali, EndDateJalali
) grouped
WHERE NOT EXISTS
(
  SELECT 1 FROM dbo.VisitScheduleGroups existing
  WHERE existing.StartDateJalali = grouped.StartDateJalali
    AND existing.EndDateJalali = grouped.EndDateJalali
);

-- Compile references to newly-added columns only after ALTER TABLE has run.
EXEC sys.sp_executesql N'
  UPDATE vs
  SET VisitGroupId = vg.VisitGroupId
  FROM dbo.VisitSchedules vs
  INNER JOIN dbo.VisitScheduleGroups vg
    ON vg.StartDateJalali = vs.StartDateJalali
   AND vg.EndDateJalali = vs.EndDateJalali
  WHERE vs.VisitGroupId IS NULL;

  IF EXISTS (SELECT 1 FROM dbo.VisitSchedules WHERE VisitGroupId IS NULL)
    THROW 51000, ''Migration 006 stopped: one or more visit rows could not be grouped.'', 1;
';

EXEC sys.sp_executesql N'
  IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N''FK_VisitSchedules_VisitGroup'')
    ALTER TABLE dbo.VisitSchedules WITH CHECK
      ADD CONSTRAINT FK_VisitSchedules_VisitGroup
      FOREIGN KEY (VisitGroupId) REFERENCES dbo.VisitScheduleGroups(VisitGroupId);
';

EXEC sys.sp_executesql N'
  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N''dbo.VisitSchedules'') AND name = N''UX_VisitSchedules_Group_Unit_Area_Active'')
  BEGIN
    IF EXISTS
    (
      SELECT VisitGroupId, UnitId, AreaId
      FROM dbo.VisitSchedules
      WHERE IsActive = 1 AND UnitId IS NOT NULL AND AreaId IS NOT NULL
      GROUP BY VisitGroupId, UnitId, AreaId
      HAVING COUNT(*) > 1
    )
      THROW 51001, ''Migration 006 stopped: duplicate active unit/area rows exist within a visit group. Review them manually.'', 1;

    CREATE UNIQUE INDEX UX_VisitSchedules_Group_Unit_Area_Active
      ON dbo.VisitSchedules(VisitGroupId, UnitId, AreaId)
      WHERE IsActive = 1 AND UnitId IS NOT NULL AND AreaId IS NOT NULL;
  END;
';

IF COL_LENGTH('dbo.Assessments', 'VisitScheduleId') IS NULL
  ALTER TABLE dbo.Assessments ADD VisitScheduleId BIGINT NULL;

EXEC sys.sp_executesql N'
  IF NOT EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = N''FK_Assessments_VisitSchedule'')
    ALTER TABLE dbo.Assessments WITH CHECK
      ADD CONSTRAINT FK_Assessments_VisitSchedule
      FOREIGN KEY (VisitScheduleId) REFERENCES dbo.VisitSchedules(VisitScheduleId);

  IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N''dbo.Assessments'') AND name = N''IX_Assessments_VisitScheduleId'')
    CREATE INDEX IX_Assessments_VisitScheduleId ON dbo.Assessments(VisitScheduleId)
      WHERE VisitScheduleId IS NOT NULL;
';

IF OBJECT_ID(N'dbo.VisitScheduleAudit', N'U') IS NULL
BEGIN
  CREATE TABLE dbo.VisitScheduleAudit
  (
    VisitScheduleAuditId BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_VisitScheduleAudit PRIMARY KEY,
    VisitGroupId BIGINT NOT NULL,
    ActionCode VARCHAR(20) NOT NULL,
    ActorUserId BIGINT NOT NULL,
    BeforeStateJson NVARCHAR(MAX) NULL,
    AfterStateJson NVARCHAR(MAX) NOT NULL,
    CreatedAtUtc DATETIME2(0) NOT NULL CONSTRAINT DF_VisitScheduleAudit_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_VisitScheduleAudit_Group FOREIGN KEY (VisitGroupId) REFERENCES dbo.VisitScheduleGroups(VisitGroupId),
    CONSTRAINT FK_VisitScheduleAudit_Actor FOREIGN KEY (ActorUserId) REFERENCES dbo.AppUsers(UserId),
    CONSTRAINT CK_VisitScheduleAudit_Action CHECK (ActionCode IN ('CREATE','UPDATE'))
  );
  CREATE INDEX IX_VisitScheduleAudit_Group_Date
    ON dbo.VisitScheduleAudit(VisitGroupId, CreatedAtUtc DESC);
END;

COMMIT TRANSACTION;
