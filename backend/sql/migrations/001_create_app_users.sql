/*
  5S user authentication schema
  Target: SQL Server 2022 / db5S
  Roles confirmed from Users.xlsx: Admin and Evaluator.
  Passwords are stored only as Argon2id hashes.
*/
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.AppRoles', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppRoles
    (
        RoleId       SMALLINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_AppRoles PRIMARY KEY,
        RoleCode     NVARCHAR(30) NOT NULL,
        RoleName     NVARCHAR(50) NOT NULL,
        CreatedAtUtc DATETIME2(0) NOT NULL
            CONSTRAINT DF_AppRoles_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        CONSTRAINT UQ_AppRoles_RoleCode UNIQUE (RoleCode)
    );
END;

IF OBJECT_ID(N'dbo.AppUsers', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.AppUsers
    (
        UserId                   BIGINT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_AppUsers PRIMARY KEY,
        FirstName                NVARCHAR(100) NOT NULL,
        LastName                 NVARCHAR(100) NOT NULL,
        PhoneNumber              NVARCHAR(20) NOT NULL,
        PasswordHash             NVARCHAR(255) NOT NULL,
        RoleId                   SMALLINT NOT NULL,
        RegistrationDateSource   NVARCHAR(50) NULL,
        IsActive                 BIT NOT NULL
            CONSTRAINT DF_AppUsers_IsActive DEFAULT (1),
        CreatedAtUtc             DATETIME2(0) NOT NULL
            CONSTRAINT DF_AppUsers_CreatedAtUtc DEFAULT SYSUTCDATETIME(),
        UpdatedAtUtc             DATETIME2(0) NULL,
        CONSTRAINT FK_AppUsers_AppRoles
            FOREIGN KEY (RoleId) REFERENCES dbo.AppRoles(RoleId),
        CONSTRAINT CK_AppUsers_PhoneNumber
            CHECK (LEN(PhoneNumber) = 11
               AND PhoneNumber LIKE N'09_________'
               AND PhoneNumber NOT LIKE N'%[^0-9]%')
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.AppRoles WHERE RoleCode = N'ADMIN')
    INSERT dbo.AppRoles (RoleCode, RoleName) VALUES (N'ADMIN', N'Admin');

IF NOT EXISTS (SELECT 1 FROM dbo.AppRoles WHERE RoleCode = N'EVALUATOR')
    INSERT dbo.AppRoles (RoleCode, RoleName) VALUES (N'EVALUATOR', N'Evaluator');

IF NOT EXISTS
(
    SELECT 1
    FROM sys.indexes
    WHERE object_id = OBJECT_ID(N'dbo.AppUsers')
      AND name = N'UX_AppUsers_PhoneNumber'
)
    CREATE UNIQUE INDEX UX_AppUsers_PhoneNumber
        ON dbo.AppUsers (PhoneNumber);

COMMIT TRANSACTION;
