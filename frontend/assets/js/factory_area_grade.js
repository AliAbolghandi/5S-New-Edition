// فعال‌سازی jalali datepicker
    jalaliDatepicker.startWatch();

    // منوی همبرگری
    const menuButton = document.getElementById("menuButton");
    const sideMenu = document.getElementById("sideMenu");

    menuButton.addEventListener("click", (event) => {
      event.stopPropagation();
      if (sideMenu.style.width === "250px") {
        sideMenu.style.width = "0";
      } else {
        sideMenu.style.width = "250px";
      }
    });

    document.addEventListener("click", (event) => {
      if (sideMenu.style.width === "250px" &&
        !sideMenu.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sideMenu.style.width = "0";
      }
    });

    sideMenu.addEventListener("click", (event) => {
      event.stopPropagation();
    });

    // Load identity and role only from the authenticated server session.
    document.addEventListener("DOMContentLoaded", async () => {
      try {
        const session = await window.AuthClient.me();
        const user = session.user;
        const welcome = document.querySelector("#dashboard .username");
        if (welcome) welcome.textContent = user.firstName + " " + user.lastName + " عزیز خوش آمدید ";
        if (user.roleCode === "ADMIN") {
          const adminBtn = document.createElement("a");
          adminBtn.href = "adminstration.html";
          adminBtn.textContent = "داشبورد مدیریت ";
          adminBtn.id = "admin-panel-btn";
          sideMenu.insertBefore(adminBtn, document.getElementById("logout"));
        }
        loadUnitsList();
        const today = new Date();
        const persianDate = jalaliDatepicker.getMoment(today);
        const startOfYear = `${persianDate.jy}/01/01`;
        const endOfYear = `${persianDate.jy}/12/29`;
        document.getElementById('startDate').value = startOfYear;
        document.getElementById('endDate').value = endOfYear;
      } catch (error) {
        console.error("اعتبار نشست کاربر تأیید نشد:", error);
        window.location.replace("index.html");
      }
    });

    // URL های داده
    const scoreSheetURL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=326213833&single=true&output=csv";
    const unitSheetURL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=0&single=true&output=csv";

    // متغیرهای سراسری
    let unitSubunitMap = {}; // نگاشت واحدها به زیرواحدها
    let allUnits = [];
    let chartInstance = null;

    // توابع کمکی
    function toNumber(value) {
      return parseFloat(value) || 0;
    }

    function parseCSV(text) {
      return text.trim().split("\n").map(r => r.split(","));
    }

    function jalaliToNumber(jDate) {
      if (!jDate) return 0;
      return parseInt(jDate.replaceAll("/", ""));
    }

    function toPersianNumber(str) {
      const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
      return str.toString().replace(/\d/g, d => persianDigits[d]);
    }

    function formatNumber(num) {
      return toPersianNumber(num.toFixed(2));
    }

    function getMonthName(month) {
      const monthNames = [
        'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
        'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
      ];
      return monthNames[month - 1];
    }

    // بارگذاری لیست واحدها و زیرواحدها
    async function loadUnitsList() {
      try {
        const unitCSV = await fetch(unitSheetURL).then(r => r.text());
        const unitRows = parseCSV(unitCSV).slice(1); // حذف هدر

        const unitsSet = new Set();
        unitSubunitMap = {};

        unitRows.forEach(row => {
          if (row.length < 2) return; // بررسی وجود حداقل 2 ستون

          const unit = row[0]?.trim();
          const subunit = row[1]?.trim(); // ستون دوم = زیرواحد/قسمت

          if (unit && subunit) {
            unitsSet.add(unit);
            if (!unitSubunitMap[unit]) {
              unitSubunitMap[unit] = new Set();
            }
            unitSubunitMap[unit].add(subunit);
          }
        });

        allUnits = [...unitsSet].sort();
        const unitSelect = document.getElementById('unitSelect');
        unitSelect.innerHTML = '<option value="">لطفاً یک واحد را انتخاب کنید</option>';

        allUnits.forEach(unit => {
          const option = document.createElement('option');
          option.value = unit;
          option.textContent = unit;
          unitSelect.appendChild(option);
        });

        // غیرفعال کردن دکمه اعمال فیلتر تا زمانی که واحد انتخاب شود
        document.getElementById('loadDataBtn').disabled = true;

      } catch (err) {
        console.error('خطا در بارگذاری لیست واحدها:', err);
        alert('خطا در بارگذاری لیست واحدها. لطفاً صفحه را بازخوانی کنید.');
      }
    }

    // رویداد تغییر واحد اصلی
    document.getElementById('unitSelect').addEventListener('change', function () {
      const selectedUnit = this.value;
      const subunitContainer = document.getElementById('subunitContainer');
      const subunitSelect = document.getElementById('subunitSelect');
      const loadBtn = document.getElementById('loadDataBtn');

      if (selectedUnit && unitSubunitMap[selectedUnit]) {
        // پاک کردن گزینه‌های قبلی
        subunitSelect.innerHTML = '<option value="">همه قسمتها</option>';

        // اضافه کردن زیرواحدهای مربوط به واحد انتخاب شده
        const subunits = [...unitSubunitMap[selectedUnit]].sort();
        subunits.forEach(subunit => {
          const option = document.createElement('option');
          option.value = subunit;
          option.textContent = subunit;
          subunitSelect.appendChild(option);
        });

        subunitContainer.style.display = 'flex'; // نمایش فیلتر
        loadBtn.disabled = false; // فعال کردن دکمه
      } else {
        subunitContainer.style.display = 'none'; // مخفی کردن فیلتر
        loadBtn.disabled = !selectedUnit; // اگر واحدی انتخاب نشده، دکمه غیرفعال باشد
      }
    });

    // بارگذاری داده‌های نمودار
  // جایگزین تابع loadChartData با این نسخه
async function loadChartData() {
  const unit = document.getElementById('unitSelect').value;
  if (!unit) {
    alert('لطفاً یک واحد را انتخاب کنید.');
    return;
  }

  const subunit = document.getElementById('subunitSelect').value;
  const startDate = document.getElementById('startDate').value;
  const endDate = document.getElementById('endDate').value;

  // اعتبارسنجی تاریخ‌ها
  if (!startDate || !endDate) {
    alert('لطفاً تاریخ شروع و پایان را وارد کنید.');
    return;
  }

  const startDateNum = jalaliToNumber(startDate);
  const endDateNum = jalaliToNumber(endDate);

  if (startDateNum > endDateNum) {
    alert('تاریخ شروع نباید بزرگتر از تاریخ پایان باشد.');
    return;
  }

  // نمایش لودینگ
  document.getElementById('loading').style.display = 'block';
  document.getElementById('chartContainer').style.display = 'none';
  document.getElementById('statsContainer').style.display = 'none';
  document.getElementById('noDataMessage').style.display = 'none';
  document.getElementById('loadDataBtn').disabled = true;

  try {
    const scoreCSV = await fetch(scoreSheetURL).then(r => r.text());
    const scoreRows = parseCSV(scoreCSV);
    const headers = scoreRows[0];
    const data = scoreRows.slice(1);

    // پیدا کردن ایندکس ستون‌ها
    const dateIndex = 0;
    const unitIndex = headers.indexOf("واحد اصلی");
    const subunitIndex = headers.indexOf("قسمت");
    const s1Index = headers.indexOf("S1");
    const s2Index = headers.indexOf("S2");
    const s3Index = headers.indexOf("S3");
    const s4Index = headers.indexOf("S4");
    const s5Index = headers.indexOf("S5");

    if (unitIndex === -1 || subunitIndex === -1) {
      throw new Error("ستون‌های مورد نیاز در داده‌ها یافت نشد.");
    }

    // بررسی اینکه آیا "همه قسمتها" انتخاب شده است
    const isAllSubunits = !subunit || subunit === "";

    if (isAllSubunits) {
      // ========== حالت نمایش میانگین ماهانه ==========
      await loadMonthlyAverageData(data, headers, unit, startDateNum, endDateNum, 
                                   dateIndex, unitIndex, subunitIndex, s1Index, s2Index, s3Index, s4Index, s5Index);
    } else {
      // ========== حالت نمایش نقاط مجزا ==========
      await loadIndividualPointsData(data, headers, unit, subunit, startDateNum, endDateNum,
                                     dateIndex, unitIndex, subunitIndex, s1Index, s2Index, s3Index, s4Index, s5Index);
    }

  } catch (err) {
    document.getElementById('loading').style.display = 'none';
    alert('خطا در بارگذاری داده‌ها: ' + err.message);
    console.error(err);
    document.getElementById('loadDataBtn').disabled = false;
  }
}

// تابع برای نمایش میانگین ماهانه (حالت همه قسمتها)
async function loadMonthlyAverageData(data, headers, unit, startDateNum, endDateNum,
                                      dateIndex, unitIndex, subunitIndex, s1Index, s2Index, s3Index, s4Index, s5Index) {
  
  // گروه‌بندی داده‌ها بر اساس ماه
  const monthlyData = {};

  data.forEach(row => {
    const rowUnit = row[unitIndex]?.trim();
    if (rowUnit !== unit) return;

    const rowDate = row[dateIndex];
    const rowDateNum = jalaliToNumber(rowDate);

    if (rowDateNum < startDateNum || rowDateNum > endDateNum) return;

    // استخراج سال و ماه از تاریخ شمسی
    const dateParts = rowDate.split('/');
    if (dateParts.length < 2) return;

    const [year, month] = dateParts.map(Number);
    const monthKey = `${year}/${month}`;

    if (!monthlyData[monthKey]) {
      monthlyData[monthKey] = {
        count: 0,
        total: 0,
        scores: []
      };
    }

    const s1 = toNumber(row[s1Index]);
    const s2 = toNumber(row[s2Index]);
    const s3 = toNumber(row[s3Index]);
    const s4 = toNumber(row[s4Index]);
    const s5 = toNumber(row[s5Index]);

    const totalScore = s1 + s2 + s3 + s4 + s5;

    monthlyData[monthKey].count++;
    monthlyData[monthKey].total += totalScore;
    monthlyData[monthKey].scores.push(totalScore);
  });

  // مرتب‌سازی ماه‌ها
  const sortedMonths = Object.keys(monthlyData).sort((a, b) => {
    const [yearA, monthA] = a.split('/').map(Number);
    const [yearB, monthB] = b.split('/').map(Number);
    if (yearA !== yearB) return yearA - yearB;
    return monthA - monthB;
  });

  if (sortedMonths.length === 0) {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('noDataMessage').style.display = 'block';
    document.getElementById('loadDataBtn').disabled = false;
    return;
  }

  // محاسبه میانگین‌ها
  const averages = sortedMonths.map(monthKey => {
    const data = monthlyData[monthKey];
    return data.total / data.count;
  });

  // محاسبه آمار
  const allScores = Object.values(monthlyData).flatMap(d => d.scores);
  const avgScore = allScores.reduce((a, b) => a + b, 0) / allScores.length;
  const maxScore = Math.max(...allScores);
  const minScore = Math.min(...allScores);
  const totalCount = allScores.length;

  // بروزرسانی آمار
  document.getElementById('avgScore').textContent = formatNumber(avgScore);
  document.getElementById('maxScore').textContent = formatNumber(maxScore);
  document.getElementById('minScore').textContent = formatNumber(minScore);
  document.getElementById('totalCount').textContent = toPersianNumber(totalCount);

  // ایجاد برچسب‌های ماه‌ها
  const labels = sortedMonths.map(monthKey => {
    const [year, month] = monthKey.split('/').map(Number);
    return `${getMonthName(month)} ${year}`;
  });

  // نمایش نمودار میانگین ماهانه
  const ctx = document.getElementById('performanceChart').getContext('2d');

  if (chartInstance) {
    chartInstance.destroy();
  }

  // ایجاد گرادیانت برای سطح زیر نمودار
  const gradient = ctx.createLinearGradient(0, 0, 0, 400);
  gradient.addColorStop(0, 'rgba(67, 97, 238, 0.6)');
  gradient.addColorStop(0.4, 'rgba(67, 97, 238, 0.3)');
  gradient.addColorStop(1, 'rgba(67, 97, 238, 0.05)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: `میانگین ماهانه امتیازات - ${unit}`,
        data: averages,
        borderColor: 'var(--primary)',
        borderWidth: 3,
        pointBackgroundColor: 'var(--primary-dark)',
        pointBorderColor: 'white',
        pointBorderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 9,
        pointHoverBackgroundColor: 'var(--primary-dark2)',
        tension: 0.3,
        fill: true,
        backgroundColor: gradient,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          rtl: true,
          titleFont: {
            family: 'Yekan',
            size: 13,
            weight: 'bold'
          },
          bodyFont: {
            family: 'Yekan',
            size: 12
          },
          callbacks: {
            title: function(tooltipItems) {
              return `ماه ${tooltipItems[0].label}`;
            },
            label: function(context) {
              return `میانگین امتیاز: ${toPersianNumber(context.raw.toFixed(2))}`;
            },
            afterLabel: function(context) {
              const index = context.dataIndex;
              const monthKey = sortedMonths[index];
              const monthData = monthlyData[monthKey];
              return `تعداد ارزیابی‌ها: ${toPersianNumber(monthData.count)}`;
            }
          }
        },
        legend: {
          display: true,
          position: 'top',
          labels: {
            font: {
              family: 'Yekan',
              size: 12
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'میانگین امتیاز ماهانه',
            font: {
              family: 'Yekan',
              size: 14,
              weight: 'bold'
            }
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.08)'
          },
          ticks: {
            font: {
              family: 'Yekan',
              size: 11
            },
            callback: function (value) {
              return toPersianNumber(value.toFixed(1));
            }
          }
        },
        x: {
          title: {
            display: true,
            text: 'ماه',
            font: {
              family: 'Yekan',
              size: 14,
              weight: 'bold'
            }
          },
          grid: {
            display: false
          },
          ticks: {
            font: {
              family: 'Yekan',
              size: 11
            }
          }
        }
      }
    }
  });

  // نمایش المان‌ها
  document.getElementById('loading').style.display = 'none';
  document.getElementById('chartContainer').style.display = 'block';
  document.getElementById('statsContainer').style.display = 'grid';
  document.getElementById('loadDataBtn').disabled = false;
}

// تابع برای نمایش نقاط مجزا (حالت انتخاب قسمت خاص)
async function loadIndividualPointsData(data, headers, unit, subunit, startDateNum, endDateNum,
                                       dateIndex, unitIndex, subunitIndex, s1Index, s2Index, s3Index, s4Index, s5Index) {
  
  // ذخیره تمام نقاط داده
  const allDataPoints = [];

  data.forEach(row => {
    const rowUnit = row[unitIndex]?.trim();
    if (rowUnit !== unit) return;

    const rowSubunit = row[subunitIndex]?.trim();
    if (rowSubunit !== subunit) return;

    const rowDate = row[dateIndex];
    const rowDateNum = jalaliToNumber(rowDate);

    if (rowDateNum < startDateNum || rowDateNum > endDateNum) return;

    const dateParts = rowDate.split('/');
    if (dateParts.length < 3) return;

    const [year, month, day] = dateParts.map(Number);
    
    const s1 = toNumber(row[s1Index]);
    const s2 = toNumber(row[s2Index]);
    const s3 = toNumber(row[s3Index]);
    const s4 = toNumber(row[s4Index]);
    const s5 = toNumber(row[s5Index]);
    const totalScore = s1 + s2 + s3 + s4 + s5;

    allDataPoints.push({
      date: rowDate,
      year: year,
      month: month,
      day: day,
      score: totalScore,
      dateNum: rowDateNum
    });
  });

  // مرتب‌سازی داده‌ها بر اساس تاریخ
  allDataPoints.sort((a, b) => a.dateNum - b.dateNum);

  if (allDataPoints.length === 0) {
    document.getElementById('loading').style.display = 'none';
    document.getElementById('noDataMessage').style.display = 'block';
    document.getElementById('loadDataBtn').disabled = false;
    return;
  }

  // استخراج داده‌ها برای نمودار
  const scores = allDataPoints.map(point => point.score);
  const labels = allDataPoints.map(point => {
    return `${point.year}/${point.month}/${point.day}`;
  });

  // محاسبه آمار
  const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);
  const totalCount = scores.length;

  // بروزرسانی آمار
  document.getElementById('avgScore').textContent = formatNumber(avgScore);
  document.getElementById('maxScore').textContent = formatNumber(maxScore);
  document.getElementById('minScore').textContent = formatNumber(minScore);
  document.getElementById('totalCount').textContent = toPersianNumber(totalCount);

  // نمایش نمودار نقاط مجزا
  const ctx = document.getElementById('performanceChart').getContext('2d');

  if (chartInstance) {
    chartInstance.destroy();
  }

  // ایجاد گرادیانت برای سطح زیر نمودار
  const gradient = ctx.createLinearGradient(0, 0, 0, 400);
  gradient.addColorStop(0, 'rgba(67, 97, 238, 0.6)');
  gradient.addColorStop(0.4, 'rgba(67, 97, 238, 0.3)');
  gradient.addColorStop(1, 'rgba(67, 97, 238, 0.05)');

  chartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: `امتیاز هر ارزیابی - ${subunit}`,
        data: scores,
        borderColor: 'var(--primary)',
        borderWidth: 3,
        pointBackgroundColor: 'var(--primary-dark)',
        pointBorderColor: 'white',
        pointBorderWidth: 2,
        pointRadius: 6,
        pointHoverRadius: 9,
        pointHoverBackgroundColor: 'var(--primary-dark2)',
        tension: 0.4,
        fill: true,
        backgroundColor: gradient,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        tooltip: {
          rtl: true,
          titleFont: {
            family: 'Yekan',
            size: 13,
            weight: 'bold'
          },
          bodyFont: {
            family: 'Yekan',
            size: 12
          },
          callbacks: {
            title: function(tooltipItems) {
              const index = tooltipItems[0].dataIndex;
              return `تاریخ: ${labels[index]}`;
            },
            label: function(context) {
              return `امتیاز: ${toPersianNumber(context.raw.toFixed(2))}`;
            },
            afterLabel: function(context) {
              const index = context.dataIndex;
              if (index > 0) {
                const prevScore = scores[index - 1];
                const currentScore = scores[index];
                const change = currentScore - prevScore;
                const changePercent = (change / prevScore) * 100;
                if (change > 0) {
                  return `📈 تغییر: +${toPersianNumber(change.toFixed(2))} (${toPersianNumber(changePercent.toFixed(1))}%)`;
                } else if (change < 0) {
                  return `📉 تغییر: ${toPersianNumber(change.toFixed(2))} (${toPersianNumber(changePercent.toFixed(1))}%)`;
                }
              }
              return '';
            }
          }
        },
        legend: {
          display: true,
          position: 'top',
          labels: {
            font: {
              family: 'Yekan',
              size: 12
            }
          }
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: 'امتیاز',
            font: {
              family: 'Yekan',
              size: 14,
              weight: 'bold'
            }
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.08)'
          },
          ticks: {
            font: {
              family: 'Yekan',
              size: 11
            },
            callback: function (value) {
              return toPersianNumber(value.toFixed(1));
            }
          }
        },
        x: {
          title: {
            display: true,
            text: 'تاریخ ارزیابی',
            font: {
              family: 'Yekan',
              size: 14,
              weight: 'bold'
            }
          },
          grid: {
            display: false
          },
          ticks: {
            font: {
              family: 'Yekan',
              size: 10
            },
            maxRotation: 45,
            minRotation: 45,
            autoSkip: true,
            maxTicksLimit: 10
          }
        }
      }
    }
  });

  // نمایش المان‌ها
  document.getElementById('loading').style.display = 'none';
  document.getElementById('chartContainer').style.display = 'block';
  document.getElementById('statsContainer').style.display = 'grid';
  document.getElementById('loadDataBtn').disabled = false;
}

