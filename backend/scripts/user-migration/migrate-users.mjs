import path from "node:path";
import process from "node:process";
import xlsx from "xlsx";
import argon2 from "argon2";
import sql from "mssql/msnodesqlv8";

const args = process.argv.slice(2);
const getArg = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const hasFlag = (name) => args.includes(name);

const filePath = getArg("--file");
const dryRun = hasFlag("--dry-run");
const restoreNumericPhones = hasFlag("--restore-leading-zero-for-numeric-phones");

if (!filePath) {
  console.error("Usage: npm run migrate -- --file <path-to-5s-Users.xlsx> [--restore-leading-zero-for-numeric-phones] [--dry-run]");
  process.exit(2);
}

const requiredHeaders = ["نام", "نام خانوادگی", "شماره همراه", "رمز عبور", "تاریخ ثبت نام", "سطح دسترسی"];

function fail(message) {
  throw new Error(message);
}

function asRequiredText(value, field, excelRow) {
  if (value === null || value === undefined || String(value).trim() === "") {
    fail(`ردیف ${excelRow}: مقدار «${field}» خالی است.`);
  }
  return String(value).trim();
}

function normalizePhone(value, excelRow) {
  let phone;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      fail(`ردیف ${excelRow}: شماره همراه عددی معتبر نیست.`);
    }
    phone = String(value);
    if (phone.length === 10 && restoreNumericPhones) {
      phone = "0" + phone;
    } else if (phone.length === 10) {
      fail(`ردیف ${excelRow}: صفر ابتدایی شماره همراه در فایل اکسل ذخیره نشده است. پس از تأیید قرارداد شماره همراه، گزینه --restore-leading-zero-for-numeric-phones را اضافه کنید.`);
    }
  } else {
    phone = String(value ?? "").trim();
  }

  if (!/^09\d{9}$/.test(phone)) {
    fail(`ردیف ${excelRow}: شماره همراه باید دقیقاً ۱۱ رقم و با 09 شروع شود.`);
  }
  return phone;
}

function readRegistrationDate(value, excelRow) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  return String(value).trim();
}

function readSource(file) {
  const workbook = xlsx.readFile(path.resolve(file), { cellDates: true });
  const sheet = workbook.Sheets.Users;
  if (!sheet) fail("شیت Users در فایل پیدا نشد.");

  const rows = xlsx.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null });
  const headers = rows[0] ?? [];
  for (const header of requiredHeaders) {
    if (!headers.includes(header)) fail(`ستون الزامی «${header}» در شیت Users وجود ندارد.`);
  }

  const index = Object.fromEntries(requiredHeaders.map((header) => [header, headers.indexOf(header)]));
  const records = [];

  rows.slice(1).forEach((row, offset) => {
    const excelRow = offset + 2;
    const values = requiredHeaders.map((header) => row[index[header]]);
    if (values.every((value) => value === null || value === undefined || String(value).trim() === "")) return;

    const rawPassword = row[index["رمز عبور"]];
    if (typeof rawPassword !== "string" || rawPassword.length === 0) {
      fail(`ردیف ${excelRow}: رمز عبور به‌صورت عددی یا خالی ذخیره شده است. برای حفظ دقیق رمز قبلی، فایل منبع باید رمز را به‌صورت متن واقعی صادر کند؛ تبدیل سلول عددی به Text پس از حذف صفرهای ابتدایی، آن‌ها را بازیابی نمی‌کند.`);
    }

    const rawRole = row[index["سطح دسترسی"]];
    const roleText = rawRole === null || rawRole === undefined ? "" : String(rawRole).trim();
    let roleCode;
    if (roleText.toLowerCase() === "admin") roleCode = "ADMIN";
    else if (roleText === "" || roleText.toLowerCase() === "evaluator") roleCode = "EVALUATOR";
    else fail(`ردیف ${excelRow}: سطح دسترسی ناشناخته «${roleText}» است.`);

    records.push({
      excelRow,
      firstName: asRequiredText(row[index["نام"]], "نام", excelRow),
      lastName: asRequiredText(row[index["نام خانوادگی"]], "نام خانوادگی", excelRow),
      phoneNumber: normalizePhone(row[index["شماره همراه"]], excelRow),
      password: rawPassword,
      roleCode,
      registrationDateSource: readRegistrationDate(row[index["تاریخ ثبت نام"]], excelRow)
    });
  });

  if (records.length !== 13) {
    fail(`تعداد رکوردهای معتبر ${records.length} است؛ انتظار می‌رفت ۱۳ کاربر تأییدشده وجود داشته باشد. انتقال متوقف شد.`);
  }

  const phones = records.map((record) => record.phoneNumber);
  if (new Set(phones).size !== phones.length) {
    fail("شماره همراه تکراری پس از نرمال‌سازی پیدا شد؛ انتقال متوقف شد.");
  }

  const adminCount = records.filter((record) => record.roleCode === "ADMIN").length;
  const evaluatorCount = records.filter((record) => record.roleCode === "EVALUATOR").length;
  if (adminCount !== 2 || evaluatorCount !== 11) {
    fail(`توزیع نقش‌ها با داده تأییدشده مطابقت ندارد (Admin=${adminCount}, Evaluator=${evaluatorCount}).`);
  }

  return records;
}

async function hashPasswords(records) {
  return Promise.all(records.map(async (record) => ({
    ...record,
    passwordHash: await argon2.hash(record.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    })
  })));
}

async function main() {
  const records = readSource(filePath);
  console.log(`اعتبارسنجی اولیه موفق: ${records.length} کاربر (۲ Admin و ۱۱ Evaluator).`);

  if (dryRun) {
    console.log("حالت Dry Run فعال است؛ هیچ اتصالی به دیتابیس برقرار نشد و هیچ داده‌ای درج نشد.");
    return;
  }

  const server = process.env.DB_SERVER;
  const database = process.env.DB_NAME;
  const driver = process.env.DB_ODBC_DRIVER;
  if (!server || !database || !driver) {
    fail("متغیرهای DB_SERVER، DB_NAME و DB_ODBC_DRIVER باید در محیط ویندوز تنظیم شوند.");
  }

  const prepared = await hashPasswords(records);
  const connectionString = `Driver={${driver}};Server=${server};Database=${database};Trusted_Connection=Yes;TrustServerCertificate=Yes;`;
  const pool = await sql.connect({ connectionString });
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin();

    const roleResult = await new sql.Request(transaction).query(
      "SELECT RoleId, RoleCode FROM dbo.AppRoles WHERE RoleCode IN (N'ADMIN', N'EVALUATOR');"
    );
    const roleIds = new Map(roleResult.recordset.map((row) => [row.RoleCode, row.RoleId]));
    if (!roleIds.has("ADMIN") || !roleIds.has("EVALUATOR")) {
      fail("نقش‌های پایه پیدا نشدند؛ ابتدا فایل SQL migration را اجرا کنید.");
    }

    const existing = await new sql.Request(transaction).query("SELECT COUNT_BIG(*) AS UserCount FROM dbo.AppUsers;");
    if (Number(existing.recordset[0].UserCount) !== 0) {
      fail("جدول dbo.AppUsers خالی نیست. برای جلوگیری از درج تکراری، انتقال متوقف شد.");
    }

    for (const record of prepared) {
      await new sql.Request(transaction)
        .input("FirstName", sql.NVarChar(100), record.firstName)
        .input("LastName", sql.NVarChar(100), record.lastName)
        .input("PhoneNumber", sql.NVarChar(20), record.phoneNumber)
        .input("PasswordHash", sql.NVarChar(255), record.passwordHash)
        .input("RoleId", sql.SmallInt, roleIds.get(record.roleCode))
        .input("RegistrationDateSource", sql.NVarChar(50), record.registrationDateSource)
        .query(`
          INSERT INTO dbo.AppUsers
            (FirstName, LastName, PhoneNumber, PasswordHash, RoleId, RegistrationDateSource)
          VALUES
            (@FirstName, @LastName, @PhoneNumber, @PasswordHash, @RoleId, @RegistrationDateSource);
        `);
    }

    await transaction.commit();
    console.log(`انتقال ${prepared.length} کاربر با موفقیت انجام شد. هیچ رمز متنی در دیتابیس ذخیره نشد.`);
  } catch (error) {
    await transaction.rollback();
    throw error;
  } finally {
    await pool.close();
  }
}

main().catch((error) => {
  console.error(`خطا: ${error.message}`);
  process.exitCode = 1;
});
