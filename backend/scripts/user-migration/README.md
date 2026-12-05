# 5S User Migration

This is an isolated one-time migration utility. It does not replace the current Google Apps Script backend and does not change frontend login behavior.

## Confirmed source mapping

The supplied `5s-Users.xlsx` workbook contains 13 records in the `Users` sheet:

- `Admin`: 2 users
- blank access level: 11 users, mapped to `Evaluator` as explicitly confirmed
- source columns: `نام`, `نام خانوادگی`, `شماره همراه`, `رمز عبور`, `تاریخ ثبت نام`, `سطح دسترسی`

The migration preserves the registration-date source value as text. It does not reinterpret mixed Jalali text and Excel date values as a single date/time standard.

## Important source-data limitation

The inspected workbook stores 8 passwords as numeric Excel cells. Numeric cells cannot prove whether leading zeroes were originally present. Converting those cells to Text after the fact does not restore lost zeroes.

**Do not run the migration with a modified copy that merely changes numeric cells to Text.** Obtain an authoritative export where the original password values are preserved as text. The script deliberately stops before connecting to SQL Server if any password is numeric or blank.

Eleven phone values are numeric 10-digit cells. The source frontend validates phone numbers as 11 digits beginning with `09`, so the script can restore the missing leading zero only when the explicit option `--restore-leading-zero-for-numeric-phones` is supplied. This transformation is validated and duplicate-checked.

## 1. Create the tables

Connect to `ws-abolghandii-01` / database `db5S` using Windows Authentication and execute:

`backend/sql/migrations/001_create_app_users.sql`

This creates `dbo.AppRoles` and `dbo.AppUsers`, and seeds the `ADMIN` and `EVALUATOR` roles.

## 2. Install migration dependencies

From this directory, on the Windows development computer:

```powershell
npm install
```

The SQL connection uses Windows Integrated Authentication through the installed Microsoft ODBC driver. No SQL username or password is stored in this project.

## 3. Configure the local SQL connection

Set these environment variables in the same Windows terminal that will run the script:

```powershell
$env:DB_SERVER = "ws-abolghandii-01"
$env:DB_NAME = "db5S"
$env:DB_ODBC_DRIVER = "<exact registered Microsoft SQL Server ODBC driver name>"
```

Set `DB_ODBC_DRIVER` to the exact Microsoft SQL Server ODBC driver name installed on the development computer. The example above is a placeholder, not a confirmed driver name.

## 4. Validate the workbook without database writes

```powershell
npm run migrate -- --file "C:\path\to\5s-Users.xlsx" --restore-leading-zero-for-numeric-phones --dry-run
```

The current supplied workbook is expected to stop at the numeric-password validation. Do not bypass that check.

## 5. Run the migration

After obtaining a source file in which every original password is a text cell:

```powershell
npm run migrate -- --file "C:\path\to\authoritative-5s-Users.xlsx" --restore-leading-zero-for-numeric-phones
```

The script verifies the 13-row count, role distribution, required fields, phone format, duplicate phone numbers, and password cell types before database connection. It hashes passwords with Argon2id, inserts all users in one SQL transaction, and refuses to run if `dbo.AppUsers` is not empty.

## Security notes

- Plaintext passwords are never printed or inserted into SQL Server.
- Password hashing uses Argon2id (19 MiB memory, 2 iterations, parallelism 1).
- SQL uses parameterized statements and Windows Integrated Authentication.
- The script does not create an administrator password or reset any account.
- Run the utility only on a trusted Windows machine. Delete temporary source copies securely after the migration is verified.
- This utility does not mark the existing security findings as fixed and does not authorize cutover from Apps Script.
