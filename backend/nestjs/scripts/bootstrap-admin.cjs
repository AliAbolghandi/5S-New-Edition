'use strict';
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { StringDecoder } = require('node:string_decoder');
const { timingSafeEqual } = require('node:crypto');
const sql = require('mssql/msnodesqlv8');
const argon2 = require('argon2');

const MIN_PASSWORD_LENGTH = 8;
const PHONE_PATTERN = /^09[0-9]{9}$/;

function loadLocalEnv() {
  const envPath = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(envPath)) throw new Error('The .env file was not found. Copy .env.example to .env.');
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || Object.prototype.hasOwnProperty.call(process.env, match[1])) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    process.env[match[1]] = value;
  }
}

function requiredEnv(name) {
  const value = process.env[name] && process.env[name].trim();
  if (!value) throw new Error('Missing ' + name + ' in the backend .env file.');
  return value;
}

function assertDevelopmentDatabase() {
  const nodeEnv = String(process.env.NODE_ENV || 'development').toLowerCase();
  const server = requiredEnv('DB_SERVER').toLowerCase();
  const database = requiredEnv('DB_DATABASE').toLowerCase();
  if (nodeEnv !== 'development' || server !== 'ws-abolghandii-01' || database !== 'db5s') {
    throw new Error('Bootstrap is restricted to the confirmed local development target: ws-abolghandii-01 / db5S.');
  }
}

function odbcValue(value) {
  return '{' + String(value).replace(/}/g, '}}') + '}';
}

function readHidden(promptText) {
  const input = process.stdin;
  if (!input.isTTY || typeof input.setRawMode !== 'function') {
    return Promise.reject(new Error('Run this command in an interactive PowerShell terminal.'));
  }
  return new Promise((resolve, reject) => {
    const decoder = new StringDecoder('utf8');
    let value = '';
    let finished = false;
    const cleanup = () => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    const finish = (error) => {
      if (finished) return;
      finished = true;
      cleanup();
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk) => {
      for (const character of decoder.write(chunk)) {
        if (character === '\u0003') return finish(new Error('Operation cancelled.'));
        if (character === '\r' || character === '\n') return finish();
        if (character === '\u007f' || character === '\b') {
          const points = Array.from(value);
          points.pop();
          value = points.join('');
        } else if (character >= ' ' && character !== '\u007f') {
          value += character;
        }
      }
    };
    process.stdout.write(promptText);
    input.setRawMode(true);
    input.resume();
    input.on('data', onData);
  });
}

async function collectAdminInput() {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const targetConfirmation = (await terminal.question('Type db5S to confirm the local database: ')).trim();
    if (targetConfirmation !== 'db5S') throw new Error('Database target was not confirmed.');
    const firstName = (await terminal.question('First name: ')).trim();
    const lastName = (await terminal.question('Last name: ')).trim();
    const phoneNumber = (await terminal.question('Mobile number (09xxxxxxxxx): ')).trim();
    if (!firstName || firstName.length > 100) throw new Error('First name is required and must not exceed 100 characters.');
    if (!lastName || lastName.length > 100) throw new Error('Last name is required and must not exceed 100 characters.');
    if (!PHONE_PATTERN.test(phoneNumber)) throw new Error('Mobile number must contain exactly 11 digits and start with 09.');
    return { firstName, lastName, phoneNumber };
  } finally {
    terminal.close();
  }
}

async function collectPassword() {
  const password = await readHidden('Password (minimum 8 characters): ');
  const confirmation = await readHidden('Confirm password: ');
  if (Array.from(password).length < MIN_PASSWORD_LENGTH) throw new Error('Password must contain at least 8 characters.');
  const passwordBytes = Buffer.from(password, 'utf8');
  const confirmationBytes = Buffer.from(confirmation, 'utf8');
  const matches = passwordBytes.length === confirmationBytes.length && timingSafeEqual(passwordBytes, confirmationBytes);
  passwordBytes.fill(0);
  confirmationBytes.fill(0);
  if (!matches) throw new Error('Password confirmation does not match.');
  return password;
}

function createConnectionPool() {
  const connectionString = [
    'Driver=' + odbcValue(requiredEnv('DB_ODBC_DRIVER')),
    'Server=' + odbcValue(requiredEnv('DB_SERVER')),
    'Database=' + odbcValue(requiredEnv('DB_DATABASE')),
    'Trusted_Connection=Yes',
    'Encrypt=' + (String(process.env.DB_ENCRYPT || 'true').toLowerCase() === 'true' ? 'Yes' : 'No'),
    'TrustServerCertificate=' + (String(process.env.DB_TRUST_SERVER_CERTIFICATE || 'false').toLowerCase() === 'true' ? 'Yes' : 'No')
  ].join(';') + ';';
  return new sql.ConnectionPool({
    connectionString,
    connectionTimeout: 15000,
    requestTimeout: 15000,
    pool: { max: 1, min: 0, idleTimeoutMillis: 10000 }
  });
}

async function insertInitialAdmin(pool, user, passwordHash) {
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const lockSql = [
      'DECLARE @LockResult INT;',
      "EXEC @LockResult = sys.sp_getapplock @Resource = N'5S.InitialAdminBootstrap', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 15000;",
      'SELECT @LockResult AS LockResult;'
    ].join('\n');
    const lockResult = await new sql.Request(transaction).query(lockSql);
    if (lockResult.recordset[0].LockResult < 0) throw new Error('Could not obtain the initial-admin bootstrap lock.');

    const guardResult = await new sql.Request(transaction).query([
      "SELECT (SELECT TOP (1) RoleId FROM dbo.AppRoles WHERE RoleCode = N'ADMIN') AS AdminRoleId,",
      "CASE WHEN EXISTS (SELECT 1 FROM dbo.AppUsers AS u INNER JOIN dbo.AppRoles AS r ON r.RoleId = u.RoleId WHERE r.RoleCode = N'ADMIN') THEN 1 ELSE 0 END AS HasAdmin;"
    ].join('\n'));

    const guard = guardResult.recordset[0];
    if (!guard.AdminRoleId) throw new Error('ADMIN role is missing from dbo.AppRoles.');
    if (guard.HasAdmin) throw new Error('An ADMIN account already exists. Bootstrap is permanently disabled.');

    const insertRequest = new sql.Request(transaction);
    insertRequest.input('FirstName', sql.NVarChar(100), user.firstName);
    insertRequest.input('LastName', sql.NVarChar(100), user.lastName);
    insertRequest.input('PhoneNumber', sql.NVarChar(20), user.phoneNumber);
    insertRequest.input('PasswordHash', sql.NVarChar(255), passwordHash);
    insertRequest.input('RoleId', sql.SmallInt, guard.AdminRoleId);
    const insertSql = [
      'INSERT INTO dbo.AppUsers (FirstName, LastName, PhoneNumber, PasswordHash, RoleId, IsActive)',
      'VALUES (@FirstName, @LastName, @PhoneNumber, @PasswordHash, @RoleId, 1);'
    ].join('\n');
    await insertRequest.query(insertSql);
    await transaction.commit();
  } catch (error) {
    try { await transaction.rollback(); } catch { /* preserve original failure */ }
    throw error;
  }
}

async function main() {
  loadLocalEnv();
  assertDevelopmentDatabase();
  console.log('5S initial ADMIN account bootstrap');
  console.log('Target: ws-abolghandii-01 / db5S');
  console.log('This command can create the first ADMIN account only once.\n');
  const user = await collectAdminInput();
  const password = await collectPassword();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  const pool = createConnectionPool();
  try {
    await pool.connect();
    await insertInitialAdmin(pool, user, passwordHash);
    console.log('\nInitial ADMIN account created successfully.');
    console.log('Login username: ' + user.phoneNumber);
  } finally {
    if (pool.connected) await pool.close();
  }
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : 'Unknown error.';
  console.error('\nBootstrap failed: ' + message);
  process.exitCode = 1;
});
