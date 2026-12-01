function doGet(e) {
  const sheetName = e.parameter.sheet || "sum_grade";
  const user = e.parameter.user || "";
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = data.slice(1);

  // فرض ترتیب ستون‌ها:
  // تاریخ بازدید | تاریخ امتیاز دهی | کاربر | کارخانه | ناحیه | S1 | S2 | S3 | S4 | S5 | مجموع امتیاز

  const filtered = rows
    .filter(r => r[2] && r[2].trim() === user)
    .map(r => ({
      visit_date: r[0],
      score_date: r[1],
      user: r[2],
      factory: r[3],
      area: r[4],
      s1: r[5],
      s2: r[6],
      s3: r[7],
      s4: r[8],
      s5: r[9],
      total: r[10]
    }));

  return ContentService.createTextOutput(JSON.stringify(filtered))
    .setMimeType(ContentService.MimeType.JSON);
}
