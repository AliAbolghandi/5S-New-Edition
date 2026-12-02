// @ts-nocheck
// =======================
// تنظیمات
// =======================
const SPREADSHEET_ID = '10qSi8uQ7qoNHgYL7vDy1KWNis2AhHTxBfquyoIwxiMM';
const SHEET_NAME = 'visiting area';

// =======================
// POST
// =======================
function doPost(e) {
  try {

    // ---------- CORS ----------
    const HEADERS = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    };

    // ---------- دریافت داده ----------
    let payload = [];

    if (e.parameter && e.parameter.rows) {
      payload = JSON.parse(e.parameter.rows);
    } else if (e.postData && e.postData.contents) {
      const body = JSON.parse(e.postData.contents);
      payload = body.rows || body;
    }

    if (!Array.isArray(payload)) {
      payload = [payload];
    }

    if (payload.length === 0) {
      return okResponse('داده‌ای برای ثبت دریافت نشد');
    }

    // ---------- آماده‌سازی ----------
    const rowsToAppend = payload.map(item => ([
      item.tarikhStart || '',
      item.tarikhEnd || '',
      item.factory || '',
      item.area || '',
      item.user || '',
      item.timestamp || new Date().toISOString()
    ]));

    const targetDate = rowsToAppend[0][0];

    // ---------- اتصال به شیت ----------
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    let sheet = ss.getSheetByName(SHEET_NAME);

    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
      sheet.getRange(1, 1, 1, 6).setValues([
        ['تاریخ شروع', 'تاریخ پایان', 'کارخانه', 'ناحیه', 'کاربر', 'تاریخ ثبت']
      ]);
    }

    Logger.log(JSON.stringify(payload));
    Logger.log("targetDate=" + targetDate);

    
    // ---------- حذف رکوردهای قبلی ----------
    if (targetDate) {
      Logger.log("targetDate=" + targetDate);
      const normalize = v =>
        v
          .toString()
          .trim()
          .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));

      const normalizedTarget = normalize(targetDate);

      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const data = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
        Logger.log("data=" + data);
        // از پایین به بالا حذف
        for (let i = data.length - 1; i >= 0; i--) {
          // sendBaleMessage(sheetDate+"_"+normalizedTarget);
          const sheetDate = normalize(data[i][0]);
          if (sheetDate === normalizedTarget) {
            sheet.deleteRow(i + 2); // +2 چون از ردیف 2 شروع کردیم
          }

        }
      }
    }


    // ---------- درج داده‌های جدید ----------
    const lastRow = sheet.getLastRow();
    sheet.getRange(lastRow + 1, 1, rowsToAppend.length, 6)
      .setValues(rowsToAppend);

    return okResponse('ثبت با موفقیت انجام شد');

  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({
        success: false,
        error: err.message
      }))
      .setMimeType(ContentService.MimeType.JSON)
      .setHeaders({ 'Access-Control-Allow-Origin': '*' });
  }
}

// =======================
// OPTIONS
// =======================
function doOptions() {
  return ContentService
    .createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT)
    .setHeaders({
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
}

// =======================
// پاسخ OK
// =======================
function okResponse(msg) {
  return ContentService
    .createTextOutput(JSON.stringify({
      success: true,
      message: msg
    }))
    .setMimeType(ContentService.MimeType.JSON)
    .setHeaders({
      'Access-Control-Allow-Origin': '*'
    });
}

function test() {
  const targetDate = "1404/11/12"
  const sheetDate = "1404/11/12"

  if (sheetDate === targetDate) {
    sendBaleMessage("ok")
    
    
  }
}

