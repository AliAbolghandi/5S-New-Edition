/*
  Repair migration 004:
  Replace the oversized unique key created by migration 003.
  The assessment grouping identity is the exact five-part tuple used by the importer:
  visit date, evaluation date, auditor snapshot, unit, and area.
  Including SourceImportBatchId scopes uniqueness to one import batch.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.Assessments', N'U') IS NULL
BEGIN
    THROW 51000, N'dbo.Assessments does not exist. Apply migration 003 before migration 004.', 1;
END;

IF EXISTS
(
    SELECT 1
    FROM dbo.Assessments
    WHERE SourceImportBatchId IS NOT NULL
      AND SourceGroupKey IS NOT NULL
    GROUP BY
        SourceImportBatchId,
        VisitDateJalali,
        EvaluationDateJalali,
        AuditorNameSnapshot,
        UnitId,
        AreaId
    HAVING COUNT_BIG(*) > 1
)
BEGIN
    THROW 51001, N'Duplicate imported assessment identities exist. The old index was not changed; investigate duplicates before retrying.', 1;
END;

IF EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.Assessments')
      AND name = N'UX_Assessments_ImportBatch_Group'
)
BEGIN
    DROP INDEX UX_Assessments_ImportBatch_Group ON dbo.Assessments;
END;

CREATE UNIQUE INDEX UX_Assessments_ImportBatch_Group
  ON dbo.Assessments
    (SourceImportBatchId, VisitDateJalali, EvaluationDateJalali,
     AuditorNameSnapshot, UnitId, AreaId)
  WHERE SourceImportBatchId IS NOT NULL AND SourceGroupKey IS NOT NULL;

COMMIT TRANSACTION;
