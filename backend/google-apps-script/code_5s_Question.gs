/**
 * نسخهٔ بهبودیافتهٔ doPost با:
 * - بررسی وجود شیت‌ها
 * - جلوگیری از race condition با LockService
 * - اعتبارسنجی غیرتهاجمی و لاگ هشدارها
 * - خطایابی بهتر برای JSON نامعتبر
 * - منطق آپدیت/درج: اگر رکوردی با {تاریخ، کاربر، کارخانه، ناحیه} وجود داشت → حذف و جایگزین (update)
 *   در غیر این صورت → رکورد جدید (insert)
 */

function doPost(e) {
  try {
    // -------------------------
    // خواندن رشتهٔ JSON
    // -------------------------
    var rowsJson = e.parameter && e.parameter.rows
      ? e.parameter.rows
      : (e.postData && e.postData.contents ? e.postData.contents : null);

    if (!rowsJson) {
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "no data" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var rows;
    try {
      rows = JSON.parse(rowsJson);
    } catch (parseErr) {
      Logger.log("Invalid JSON in request: " + parseErr.toString());
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "invalid json: " + parseErr.toString() }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "empty rows" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------
    // باز کردن Spreadsheet
    // -------------------------
    var ss = SpreadsheetApp.openById("10qSi8uQ7qoNHgYL7vDy1KWNis2AhHTxBfquyoIwxiMM");
    if (!ss) {
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "cannot open spreadsheet" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var gradeSheet = ss.getSheetByName("grade");
    var sumSheet = ss.getSheetByName("sum_grade");

    if (!gradeSheet || !sumSheet) {
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "missing sheet(s)" }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // -------------------------
    // تاریخ جلالی
    // -------------------------
    var today = new Date();
    var gY = today.getFullYear();
    var gM = today.getMonth() + 1;
    var gD = today.getDate();
    var jalali = gregorianToJalali(gY, gM, gD);
    var jalaliStr = jalali[0] + "/" +
      (jalali[1] < 10 ? "0" + jalali[1] : jalali[1]) + "/" +
      (jalali[2] < 10 ? "0" + jalali[2] : jalali[2]);

    // -------------------------
    // آماده‌سازی values
    // -------------------------
    var values = rows.map(function (r) {
      return [
        r.tarikhBazdid || "",   //  تاریخ اعلام شده برای بازدید
        jalaliStr,               // تاریخ امتیاز دهی
        r.user || "",           // کاربر
        r.factory || "",        // کارخانه
        r.area || "",           // ناحیه
        r.qno || "",            // شماره سؤال
        r.category || "",       // دسته‌بندی
        r.question || "",       // شرح سؤال
        r.weight || "",         // وزن سؤال
        r.score || "",          // امتیاز
        r.description || ""    // توضیح (description)

      ];
    });


    // -------------------------
    // اعتبارسنجی غیرتهاجمی
    // -------------------------
    var warnings = [];
    rows.forEach(function (rr, i) {
      var scNum = Number(rr.score);
      var wtNum = Number(rr.weight);
      if (rr.score && isNaN(scNum)) warnings.push("row " + (i + 1) + ": invalid score");
      if (rr.weight && isNaN(wtNum)) warnings.push("row " + (i + 1) + ": invalid weight");
    });
    if (warnings.length > 0) Logger.log("Validation warnings: " + warnings.join(" | "));

    // -------------------------
    // محاسبهٔ مجموع
    // -------------------------
    // var total = 0;
    // rows.forEach(function (r) {
    //   var sc = Number(r.score) || 0;
    //   var wt = Number(r.weight) || 1;
    //   total += (sc * wt) / 5;
    // });

    // -------------------------
    // کلید یکتا
    // -------------------------
    var key = (rows[0].tarikhBazdid || "") + "|" + (rows[0].user || "") + "|" + (rows[0].factory || "") + "|" + (rows[0].area || "");
    //var key = jalaliStr + "|" + (rows[0].user || "") + "|" + (rows[0].factory || "") + "|" + (rows[0].area || "");
    //var key = (rows[0].user || "") + "|" + (rows[0].factory || "") + "|" + (rows[0].area || "");
    // -------------------------
    // LockService برای جلوگیری از race condition
    // -------------------------
    var lock = LockService.getScriptLock();
    var lockAcquired = false;
    var action = "insert";
    try {
      lock.waitLock(30000);
      lockAcquired = true;

      // --- بررسی و حذف رکوردهای قبلی در grade
      var gradeData = gradeSheet.getDataRange().getValues();
      for (var i = gradeData.length - 1; i >= 1; i--) {
        var r = gradeData[i];
        var existingKey = r[0] + "|" + r[2] + "|" + r[3] + "|" + r[4];
        if (existingKey === key) {
          gradeSheet.deleteRow(i + 1);
          action = "update";
        }
      }

      // --- بررسی و حذف رکوردهای قبلی در sum_grade
      var sumData = sumSheet.getDataRange().getValues();
      for (var j = sumData.length - 1; j >= 1; j--) {
        var r2 = sumData[j];
        //var existingKey2 = r2[0] + "|" + r2[1] + "|" + r2[2] + "|" + r2[3];
        var existingKey2 = r2[0] + "|" + r2[2] + "|" + r2[3] + "|" + r2[4];
        if (existingKey2 === key) {
          sumSheet.deleteRow(j + 1);
          action = "update";
        }
      }

      // --- درج در grade
      var lastRow = gradeSheet.getLastRow();
      var startRow = Math.max(2, lastRow + 1);
      gradeSheet.getRange(startRow, 1, values.length, values[0].length).setValues(values);




      // -------------------------
      // محاسبهٔ میانگین هر دسته S1 تا S5
      // -------------------------
      var totals = { S1: 0, S2: 0, S3: 0, S4: 0, S5: 0 };
      var total = 0;

      rows.forEach(function (r) {
        var sc = Number(r.score) || 0;
        var wt = Number(r.weight) || 1;
        var cat = (r.category || "").toUpperCase().trim();

        // جمع کل برای مجموع نهایی
        total += (sc * wt) / 5;

        // جمع وزنی هر دسته
        if (totals.hasOwnProperty(cat)) {
          totals[cat] += (sc * wt) / 5;
        }
      });

      // میانگین هر دسته (همون جمع وزنی تقسیم بر 5)
      var avgS1 = totals.S1;
      var avgS2 = totals.S2;
      var avgS3 = totals.S3;
      var avgS4 = totals.S4;
      var avgS5 = totals.S5;

      // --- درج در sum_grade
      var sumLast = sumSheet.getLastRow();
      var sumStart = Math.max(2, sumLast + 1);
      sumSheet.getRange(sumStart, 1, 1, 11).setValues([[
        rows[0].tarikhBazdid || "",
        jalaliStr,
        rows[0].user || "",
        rows[0].factory || "",
        rows[0].area || "",
        avgS1,
        avgS2,
        avgS3,
        avgS4,
        avgS5,
        total
      ]]);

      // -------------------------
      //  ارسال پیام به تلگرام و بله
      // -------------------------
      var msg =
        "📅 *تاریخ گشت:* " + (rows[0].tarikhBazdid || "-") + "\n\n" +

        "👤 *کاربر:* " + (rows[0].user || "-") + "\n\n" +

        "🗓 *تاریخ امتیازدهی:* " + jalaliStr + "\n" +
        "🏭 *ناحیه اصلی:* " + (rows[0].factory || "-") + "\n" +
        "📍 *قسمت:* " + (rows[0].area || "-") + "\n\n" +
        
        "✅ *مجموع امتیاز:* " + total +"%" ;

      try {
        // sendTelegramMessage(msg);
        sendBaleMessage(msg)
      } catch (telErr) {
        Logger.log("Telegram send error: " + telErr.toString());
      }





    } finally {
      if (lockAcquired) {
        try { lock.releaseLock(); } catch (releaseErr) { Logger.log("Failed to release lock: " + releaseErr); }
      }
    }

    // -------------------------
    // خروجی موفقیت‌آمیز
    // -------------------------
    return ContentService.createTextOutput(
      JSON.stringify({ result: "success", action: action, inserted: values.length })
    ).setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    Logger.log("doPost error: " + err.toString());
    return ContentService.createTextOutput(JSON.stringify({ result: "error", message: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

// -------------------------
// تابع ارسال پیام در تلگرام
// -------------------------
function sendTelegramMessage(text) {
  var TELEGRAM_BOT_TOKEN = "8218113742:AAGcTb7XGaEzkKI09puA4z2AVokPM8tJLTU";
  var TELEGRAM_CHAT_ID = "47461640";

  var url = "https://api.telegram.org/bot" + TELEGRAM_BOT_TOKEN + "/sendMessage";

  var payload = {
    chat_id: TELEGRAM_CHAT_ID,
    text: text,
    parse_mode: "HTML"
  };

  var options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var res = UrlFetchApp.fetch(url, options);
  Logger.log("Telegram response: " + res.getContentText());
}


// -------------------------
// تابع ارسال پیام در بله
// -------------------------
function sendBaleMessage(text) {
  var BALE_BOT_TOKEN = "1434994268:T5KNJmC4jfQsS5J08xtjsElVryriZE6jEtg";
  var BALE_CHAT_ID = "5863188962";

  var url = "https://tapi.bale.ai/bot" + BALE_BOT_TOKEN + "/sendMessage";

  var payload = {
    chat_id: BALE_CHAT_ID,
    text: text
  };

  var options = {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  var res = UrlFetchApp.fetch(url, options);
  Logger.log("Bale status: " + res.getResponseCode());
  Logger.log("Bale response: " + res.getContentText());

  if (res.getResponseCode() !== 200) {
    throw new Error("Bale API Error: " + res.getContentText());
  }
}



function testTelegram() {
  sendTelegramMessage("✅ تست ارسال پیام از Google Apps Script");
}

function testBale() {      

  sendBaleMessage(
        "👤 *کاربر:* " + "علی ابول قندی" + "\n\n" +
      
        "🏭 کارخانه: <b>" + "ریبار" + "</b>\n" +
        "📍 ناحیه: <b>" + "نورد" + "</b>\n" +
        "📅 تاریخ بازدید: <b>" + "1404/11/27" + "</b>\n" +
        "🗓 تاریخ ثبت: <b>" + "1404/11/30" + "</b>\n\n" +
        "✅ مجموع امتیاز: <b>" + "20" + "</b>\n" );
}



// -------------------------
// doGet برای OPTIONS
// -------------------------
function doGet(e) {
  return sendCorsResponse("OK");
}

function sendCorsResponse(output) {
  return ContentService.createTextOutput(output)
    .setMimeType(ContentService.MimeType.TEXT)
    .setHeader("Access-Control-Allow-Origin", "*")
    .setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
    .setHeader("Access-Control-Allow-Headers", "Content-Type");
}

// -------------------------
// تابع میلادی به شمسی
// -------------------------
function gregorianToJalali(gy, gm, gd) {
  var g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  var jy;
  if (gy > 1600) { jy = 979; gy -= 1600; } else { jy = 0; gy -= 621; }
  var gy2 = (gm > 2) ? (gy + 1) : gy;
  var days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  var jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  var jd = (days < 186) ? 1 + (days % 31) : 1 + ((days - 186) % 30);
  return [jy, jm, jd];
}

function ShamsiToGregorian(shamsi) {
  var parts = shamsi.split('/');
  var jy = parseInt(parts[0], 10);
  var jm = parseInt(parts[1], 10);
  var jd = parseInt(parts[2], 10);

  var gy, gm, gd;
  var g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  jy += 1595;
  var days = -355668 + (365 * jy) + Math.floor(jy / 33) * 8 + Math.floor((jy % 33 + 3) / 4) + jd + ((jm < 7) ? ((jm - 1) * 31) : (((jm - 7) * 30) + 186));
  gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  var leap = (gy % 4 == 0 && gy % 100 != 0) || (gy % 400 == 0);
  for (gm = 0; gm < 12; gm++) {
    var v = g_d_m[gm] + ((gm > 1 && leap) ? 1 : 0);
    if (days < v) break;
  }
  gd = days - g_d_m[gm - 1] - ((gm > 2 && leap) ? 1 : 0) + 1;
  gm = gm;
  return new Date(gy, gm - 1, gd);
}

