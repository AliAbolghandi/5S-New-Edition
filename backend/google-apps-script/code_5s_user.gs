// @ts-nocheck

function doPost(e) {
  try {
    var sheetId = "1cWxpCHUQ7NbSg3fgiCJehKyLVlvSZtVpbTg7V0PTKoM";
    var sheetName = "Users";
    var ss = SpreadsheetApp.openById(sheetId);
    var sheet = ss.getSheetByName(sheetName);

    var name = e.parameter.tbxName;
    var family = e.parameter.tbxFamily;
    var phone = e.parameter.tbxPhone;
    var pass = e.parameter.tbxPass;
    var action = e.parameter.action;

    if (action === "register") {
      // 🔹    بررسی تکراری نبودن کاربر با چک کردن شماره همراه
      var data = sheet.getRange(2, 3, sheet.getLastRow() - 1, 1).getValues(); // ستون C = شماره همراه
      for (var i = 0; i < data.length; i++) {
        if (data[i][0] == phone) {
          return ContentService.createTextOutput(JSON.stringify({
            result: "error",
            message: "کاربر با این شماره قبلاً ثبت شده است"
          })).setMimeType(ContentService.MimeType.JSON);
        }
      }

      // تاریخ شمسی امروز
      var today = new Date();
      var gy = today.getFullYear();
      var gm = today.getMonth() + 1;
      var gd = today.getDate();
      var jalaliDate = gregorianToJalali(gy, gm, gd);
      var jalaliStr = jalaliDate[0] + "-" +
        (jalaliDate[1] < 10 ? "0" + jalaliDate[1] : jalaliDate[1]) + "-" +
        (jalaliDate[2] < 10 ? "0" + jalaliDate[2] : jalaliDate[2]);


      sheet.appendRow([name, family, phone, pass, jalaliStr]);

      return ContentService.createTextOutput(JSON.stringify({ result: "success" }))
        .setMimeType(ContentService.MimeType.JSON);


    }
    else if (action === "login") {
      var phone = e.parameter.tbxPhone_login;
      var pass = e.parameter.tbxPass_login;

      var lastRow = sheet.getLastRow();
      var data = sheet.getRange(2, 3, lastRow - 1, 2).getValues();
      // ستون C = شماره موبایل، ستون D = پسورد

      for (var i = 0; i < data.length; i++) {
        var rowPhone = data[i][0];
        var rowPass = data[i][1];

        if (rowPhone == phone) {
          if (rowPass == pass) {
            var name = sheet.getRange(i + 2, 1).getValue();   // ستون A
            var family = sheet.getRange(i + 2, 2).getValue(); // ستون B
            var phone = sheet.getRange(i + 2, 3).getValue(); // ستون c
            
            return ContentService.createTextOutput(JSON.stringify({
              result: "success",
              message: "ورود موفق بود",
              name: name,
              family: family,
              phone: phone
            })).setMimeType(ContentService.MimeType.JSON);
          } else {
            return ContentService.createTextOutput(JSON.stringify({
              result: "error",
              message: "رمز عبور اشتباه است"
            })).setMimeType(ContentService.MimeType.JSON);
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        result: "error",
        message: "کاربری با این شماره پیدا نشد"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    else {
      return ContentService.createTextOutput(JSON.stringify({ result: "error", message: "action نامعتبر است" }))
        .setMimeType(ContentService.MimeType.JSON);
    }
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ result: "error", message: error }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
function doGet(e) {
  return ContentService.createTextOutput(JSON.stringify({ result: "use POST instead" }))
    .setMimeType(ContentService.MimeType.JSON);
}

// تابع تبدیل میلادی به شمسی
function gregorianToJalali(gy, gm, gd) {
  var g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  var jy;
  if (gy > 1600) {
    jy = 979;
    gy -= 1600;
  } else {
    jy = 0;
    gy -= 621;
  }
  var gy2 = (gm > 2) ? (gy + 1) : gy;
  var days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  var jm = (days < 186) ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  var jd = (days < 186) ? 1 + (days % 31) : 1 + ((days - 186) % 30);
  return [jy, jm, jd];
}

