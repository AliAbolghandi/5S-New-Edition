import {
  BadRequestException, ConflictException, Injectable, NotFoundException,
} from '@nestjs/common';
import * as sql from 'mssql/msnodesqlv8';
import { AuthenticatedUser } from '../auth/auth.types';
import { DatabaseService } from '../database/database.service';
import { VisitScheduleDto } from './dto/visit-schedule.dto';

type AreaPair = { unitId: number; areaId: number };

@Injectable()
export class VisitSchedulesService {
  constructor(private readonly database: DatabaseService) {}

  async getCatalog() {
    const pool = this.database.getPool();
    const [units, areas] = await Promise.all([
      pool.request().query('SELECT UnitId AS unitId, UnitName AS unitName FROM dbo.OrgUnits ORDER BY UnitName;'),
      pool.request().query('SELECT AreaId AS areaId, UnitId AS unitId, AreaName AS areaName FROM dbo.EvaluationAreas ORDER BY UnitId, AreaName;'),
    ]);
    return { units: units.recordset, areas: areas.recordset };
  }

  async list() {
    const pool = this.database.getPool();
    const groups = await pool.request().query(`
      SELECT VisitGroupId AS visitGroupId, StartDateJalali AS startDateJalali,
             EndDateJalali AS endDateJalali, AdminNameSnapshot AS adminNameSnapshot,
             IsActive AS isActive, CreatedAtUtc AS createdAtUtc, UpdatedAtUtc AS updatedAtUtc
      FROM dbo.VisitScheduleGroups
      WHERE IsActive = 1
      ORDER BY StartDateJalali DESC, EndDateJalali DESC, VisitGroupId DESC;
    `);
    const rows = await pool.request().query(`
      SELECT vs.VisitGroupId AS visitGroupId, vs.VisitScheduleId AS visitScheduleId,
             vs.UnitId AS unitId, vs.AreaId AS areaId,
             ou.UnitName AS unitName, ea.AreaName AS areaName
      FROM dbo.VisitSchedules vs
      LEFT JOIN dbo.OrgUnits ou ON ou.UnitId = vs.UnitId
      LEFT JOIN dbo.EvaluationAreas ea ON ea.AreaId = vs.AreaId AND ea.UnitId = vs.UnitId
      WHERE vs.IsActive = 1
      ORDER BY ou.UnitName, ea.AreaName;
    `);
    const byGroup = new Map<string, any[]>();
    for (const row of rows.recordset) {
      const key = String(row.visitGroupId);
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key)!.push(row);
    }
    return groups.recordset.map((group: any) => ({
      ...group,
      visitGroupId: String(group.visitGroupId),
      areas: byGroup.get(String(group.visitGroupId)) || [],
    }));
  }

  async create(user: AuthenticatedUser, input: VisitScheduleDto) {
    this.validateInput(input);
    const transaction = new sql.Transaction(this.database.getPool());
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      await this.acquireWriteLock(transaction);
      await this.assertNoOverlap(transaction, input.startDateJalali, input.endDateJalali);
      await this.assertAreaPairs(transaction, input.areas);

      const inserted = await new sql.Request(transaction)
        .input('StartDate', sql.Char(10), input.startDateJalali)
        .input('EndDate', sql.Char(10), input.endDateJalali)
        .input('AdminName', sql.NVarChar(200), this.userLabel(user))
        .input('ActorId', sql.BigInt, user.userId)
        .query(`
          INSERT INTO dbo.VisitScheduleGroups
            (StartDateJalali, EndDateJalali, AdminNameSnapshot, CreatedByUserId, UpdatedByUserId)
          OUTPUT INSERTED.VisitGroupId AS visitGroupId
          VALUES (@StartDate, @EndDate, @AdminName, @ActorId, @ActorId);
        `);
      const groupId = String(inserted.recordset[0].visitGroupId);
      const scheduleIds = await this.insertAreas(transaction, groupId, input.areas, input, user);
      await this.writeAudit(transaction, groupId, 'CREATE', user.userId, null, {
        startDateJalali: input.startDateJalali,
        endDateJalali: input.endDateJalali,
        areas: input.areas,
      });
      await transaction.commit();
      return { success: true, visitGroupId: groupId, visitScheduleIds: scheduleIds };
    } catch (error) {
      await transaction.rollback();
      this.rethrow(error);
    }
  }

  async update(user: AuthenticatedUser, groupId: number, input: VisitScheduleDto) {
    if (!Number.isSafeInteger(groupId) || groupId <= 0) throw new BadRequestException('شناسه گشت معتبر نیست.');
    this.validateInput(input);
    const transaction = new sql.Transaction(this.database.getPool());
    await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      await this.acquireWriteLock(transaction);
      const current = await new sql.Request(transaction)
        .input('GroupId', sql.BigInt, groupId)
        .query(`
          SELECT VisitGroupId, StartDateJalali, EndDateJalali
          FROM dbo.VisitScheduleGroups WITH (UPDLOCK, HOLDLOCK)
          WHERE VisitGroupId = @GroupId AND IsActive = 1;
        `);
      if (!current.recordset.length) throw new NotFoundException('گشت موردنظر پیدا نشد.');

      const old = current.recordset[0];
      const datesChanged = old.StartDateJalali !== input.startDateJalali
        || old.EndDateJalali !== input.endDateJalali;
      // Existing legacy overlaps remain visible. A date-changing edit must satisfy
      // the global rule; an area-only edit does not create a new date interval.
      if (datesChanged) {
        await this.assertNoOverlap(transaction, input.startDateJalali, input.endDateJalali, groupId);
      }
      await this.assertAreaPairs(transaction, input.areas);

      const beforeAreas = await new sql.Request(transaction)
        .input('GroupId', sql.BigInt, groupId)
        .query(`
          SELECT UnitId AS unitId, AreaId AS areaId, VisitScheduleId AS visitScheduleId
          FROM dbo.VisitSchedules WHERE VisitGroupId = @GroupId AND IsActive = 1;
        `);
      const beforeState = {
        startDateJalali: old.StartDateJalali,
        endDateJalali: old.EndDateJalali,
        areas: beforeAreas.recordset,
      };

      await new sql.Request(transaction)
        .input('GroupId', sql.BigInt, groupId)
        .input('StartDate', sql.Char(10), input.startDateJalali)
        .input('EndDate', sql.Char(10), input.endDateJalali)
        .input('ActorId', sql.BigInt, user.userId)
        .query(`
          UPDATE dbo.VisitScheduleGroups
          SET StartDateJalali = @StartDate, EndDateJalali = @EndDate,
              UpdatedByUserId = @ActorId, UpdatedAtUtc = SYSUTCDATETIME()
          WHERE VisitGroupId = @GroupId;

          UPDATE dbo.VisitSchedules
          SET StartDateJalali = @StartDate, EndDateJalali = @EndDate
          WHERE VisitGroupId = @GroupId;
        `);

      const desired = new Set(input.areas.map((area) => this.areaKey(area)));
      const existing = await new sql.Request(transaction)
        .input('GroupId', sql.BigInt, groupId)
        .query(`
          SELECT VisitScheduleId, UnitId, AreaId
          FROM dbo.VisitSchedules
          WHERE VisitGroupId = @GroupId
          ORDER BY IsActive DESC, VisitScheduleId ASC;
        `);

      for (const row of existing.recordset) {
        const key = row.UnitId == null || row.AreaId == null
          ? '' : this.areaKey({ unitId: Number(row.UnitId), areaId: Number(row.AreaId) });
        const keepActive = key !== '' && desired.has(key);
        await new sql.Request(transaction)
          .input('ScheduleId', sql.BigInt, row.VisitScheduleId)
          .input('IsActive', sql.Bit, keepActive)
          .query('UPDATE dbo.VisitSchedules SET IsActive = @IsActive WHERE VisitScheduleId = @ScheduleId;');
        if (keepActive) desired.delete(key);
      }

      const addedIds: string[] = [];
      for (const area of input.areas) {
        if (!desired.has(this.areaKey(area))) continue;
        const insertedArea = await new sql.Request(transaction)
          .input('GroupId', sql.BigInt, groupId)
          .input('StartDate', sql.Char(10), input.startDateJalali)
          .input('EndDate', sql.Char(10), input.endDateJalali)
          .input('UnitId', sql.Int, area.unitId)
          .input('AreaId', sql.Int, area.areaId)
          .input('AdminName', sql.NVarChar(200), this.userLabel(user))
          .query(`
            INSERT INTO dbo.VisitSchedules
              (VisitGroupId, StartDateJalali, EndDateJalali, UnitId, AreaId,
               AdminNameSnapshot, SourceRowNumber, SourceImportBatchId, IsActive)
            OUTPUT INSERTED.VisitScheduleId AS visitScheduleId
            VALUES
              (@GroupId, @StartDate, @EndDate, @UnitId, @AreaId,
               @AdminName, NULL, NULL, 1);
          `);
        addedIds.push(String(insertedArea.recordset[0].visitScheduleId));
      }

      await this.writeAudit(transaction, String(groupId), 'UPDATE', user.userId, beforeState, {
        startDateJalali: input.startDateJalali,
        endDateJalali: input.endDateJalali,
        areas: input.areas,
      });
      await transaction.commit();
      return { success: true, visitGroupId: String(groupId), addedVisitScheduleIds: addedIds };
    } catch (error) {
      await transaction.rollback();
      this.rethrow(error);
    }
  }

  private validateInput(input: VisitScheduleDto) {
    const validDate = (value: string) => {
      if (!/^\d{4}\/\d{2}\/\d{2}$/.test(value)) return false;
      const [year, month, day] = value.split('/').map(Number);
      const maxDay = month <= 6 ? 31 : 30;
      return year >= 1300 && month >= 1 && month <= 12 && day >= 1 && day <= maxDay;
    };
    if (!validDate(input.startDateJalali) || !validDate(input.endDateJalali)) {
      throw new BadRequestException('فرمت یا مقدار تاریخ شمسی معتبر نیست.');
    }
    if (input.startDateJalali > input.endDateJalali) {
      throw new BadRequestException('تاریخ شروع نباید بعد از تاریخ پایان باشد.');
    }
    const seen = new Set<string>();
    for (const area of input.areas) {
      const key = this.areaKey(area);
      if (seen.has(key)) throw new BadRequestException('ناحیه تکراری در فهرست انتخاب‌ها وجود دارد.');
      seen.add(key);
    }
  }

  private async acquireWriteLock(transaction: sql.Transaction) {
    const result = await new sql.Request(transaction).query(`
      DECLARE @LockResult INT;
      EXEC @LockResult = sys.sp_getapplock
        @Resource = N'5S:VisitScheduleWrite',
        @LockMode = 'Exclusive',
        @LockOwner = 'Transaction',
        @LockTimeout = 15000;
      SELECT @LockResult AS LockResult;
    `);
    if (Number(result.recordset[0]?.LockResult) < 0) {
      throw new ConflictException('ثبت هم‌زمان برنامه گشت امکان‌پذیر نیست؛ دوباره تلاش کنید.');
    }
  }

  private async assertNoOverlap(
    transaction: sql.Transaction, startDate: string, endDate: string, excludedGroupId?: number,
  ) {
    const request = new sql.Request(transaction)
      .input('StartDate', sql.Char(10), startDate)
      .input('EndDate', sql.Char(10), endDate);
    let excludeSql = '';
    if (excludedGroupId !== undefined) {
      request.input('ExcludedGroupId', sql.BigInt, excludedGroupId);
      excludeSql = 'AND VisitGroupId <> @ExcludedGroupId';
    }
    const result = await request.query(`
      SELECT TOP (1) VisitGroupId, StartDateJalali, EndDateJalali
      FROM dbo.VisitScheduleGroups WITH (UPDLOCK, HOLDLOCK)
      WHERE IsActive = 1
        AND StartDateJalali <= @EndDate
        AND EndDateJalali >= @StartDate
        ${excludeSql};
    `);
    if (result.recordset.length) {
      const conflict = result.recordset[0];
      throw new ConflictException(
        `بازه انتخاب‌شده با گشت شماره ${conflict.VisitGroupId} (${conflict.StartDateJalali} تا ${conflict.EndDateJalali}) تداخل دارد.`,
      );
    }
  }

  private async assertAreaPairs(transaction: sql.Transaction, areas: AreaPair[]) {
    const values = areas.map((_, index) => `(@Unit${index}, @Area${index})`).join(',');
    const request = new sql.Request(transaction);
    areas.forEach((area, index) => {
      request.input(`Unit${index}`, sql.Int, area.unitId);
      request.input(`Area${index}`, sql.Int, area.areaId);
    });
    const result = await request.query(`
      WITH Requested(UnitId, AreaId) AS
      (
        SELECT * FROM (VALUES ${values}) valuesTable(UnitId, AreaId)
      )
      SELECT COUNT(*) AS ValidCount
      FROM Requested requested
      INNER JOIN dbo.EvaluationAreas area
        ON area.AreaId = requested.AreaId AND area.UnitId = requested.UnitId;
    `);
    if (Number(result.recordset[0].ValidCount) !== areas.length) {
      throw new BadRequestException('یک یا چند ناحیه با واحد انتخاب‌شده در پایگاه داده مطابقت ندارد.');
    }
  }

  private async insertAreas(
    transaction: sql.Transaction, groupId: string, areas: AreaPair[],
    input: VisitScheduleDto, user: AuthenticatedUser,
  ) {
    const ids: string[] = [];
    for (const area of areas) {
      const result = await new sql.Request(transaction)
        .input('GroupId', sql.BigInt, groupId)
        .input('StartDate', sql.Char(10), input.startDateJalali)
        .input('EndDate', sql.Char(10), input.endDateJalali)
        .input('UnitId', sql.Int, area.unitId)
        .input('AreaId', sql.Int, area.areaId)
        .input('AdminName', sql.NVarChar(200), this.userLabel(user))
        .query(`
          INSERT INTO dbo.VisitSchedules
            (VisitGroupId, StartDateJalali, EndDateJalali, UnitId, AreaId,
             AdminNameSnapshot, SourceRowNumber, SourceImportBatchId, IsActive)
          OUTPUT INSERTED.VisitScheduleId AS visitScheduleId
          VALUES
            (@GroupId, @StartDate, @EndDate, @UnitId, @AreaId,
             @AdminName, NULL, NULL, 1);
        `);
      ids.push(String(result.recordset[0].visitScheduleId));
    }
    return ids;
  }

  private async writeAudit(
    transaction: sql.Transaction, groupId: string, action: 'CREATE' | 'UPDATE',
    actorId: string, before: unknown, after: unknown,
  ) {
    await new sql.Request(transaction)
      .input('GroupId', sql.BigInt, groupId)
      .input('Action', sql.VarChar(20), action)
      .input('ActorId', sql.BigInt, actorId)
      .input('BeforeJson', sql.NVarChar(sql.MAX), before == null ? null : JSON.stringify(before))
      .input('AfterJson', sql.NVarChar(sql.MAX), JSON.stringify(after))
      .query(`
        INSERT INTO dbo.VisitScheduleAudit
          (VisitGroupId, ActionCode, ActorUserId, BeforeStateJson, AfterStateJson)
        VALUES (@GroupId, @Action, @ActorId, @BeforeJson, @AfterJson);
      `);
  }

  private areaKey(area: AreaPair) { return `${area.unitId}:${area.areaId}`; }
  private userLabel(user: AuthenticatedUser) {
    return [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  }
  private rethrow(error: unknown): never {
    if (error instanceof BadRequestException || error instanceof ConflictException
      || error instanceof NotFoundException) throw error;
    throw error;
  }
}
