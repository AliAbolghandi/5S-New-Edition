/*
  Server-side browser sessions for the 5S NestJS API.
  Run manually against the local development database db5S after reviewing this script.
  This migration is not executed by the application or bootstrap CLI.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.AppSessions', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppSessions
    (
        SessionId       BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_AppSessions PRIMARY KEY,
        UserId          BIGINT NOT NULL,
        TokenHash       CHAR(64) NOT NULL,
        CreatedAtUtc    DATETIME2(0) NOT NULL
            CONSTRAINT DF_AppSessions_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        RevokedAtUtc    DATETIME2(0) NULL,
        CONSTRAINT FK_AppSessions_AppUsers
            FOREIGN KEY (UserId) REFERENCES dbo.AppUsers(UserId)
    );

    CREATE UNIQUE INDEX UX_AppSessions_TokenHash
        ON dbo.AppSessions(TokenHash);

    CREATE INDEX IX_AppSessions_UserId_RevokedAtUtc
        ON dbo.AppSessions(UserId, RevokedAtUtc);
END;

COMMIT TRANSACTION;
