// فعال‌سازی jalali datepicker
    jalaliDatepicker.startWatch();

    // منوی همبرگری
    const menuButton = document.getElementById("menuButton");
    const sideMenu = document.getElementById("sideMenu");

    menuButton.addEventListener("click", (event) => {
      event.stopPropagation(); // جلوگیری از انتشار رویداد به سند
      if (sideMenu.style.width === "250px") {
        sideMenu.style.width = "0";
      } else {
        sideMenu.style.width = "250px";
      }
    });

    // بستن منو با کلیک خارج از آن
    document.addEventListener("click", (event) => {
      // اگر منو باز است و کلیک خارج از منو و خارج از دکمه همبرگری باشد
      if (sideMenu.style.width === "250px" &&
        !sideMenu.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sideMenu.style.width = "0";
      }
    });

    // جلوگیری از بسته شدن منو هنگام کلیک روی خود منو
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
          adminBtn.textContent = "داشبورد مدیریت";
          adminBtn.id = "admin-panel-btn";
          sideMenu.insertBefore(adminBtn, document.getElementById("logout"));
        }
      } catch (error) {
        console.error("اعتبار نشست کاربر تأیید نشد:", error);
        window.location.replace("index.html");
      }
    });

    const scoreSheetURL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=326213833&single=true&output=csv";
    const unitSheetURL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=0&single=true&output=csv";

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

    async function loadReport() {
      document.getElementById("loading").style.display = "block";
      document.getElementById("reportTable").style.display = "none";

      const startDate = jalaliToNumber(document.getElementById("startDate").value);
      const endDate = jalaliToNumber(document.getElementById("endDate").value);

      // ===== کد جدید اینجا اضافه میشه =====
      const startInput = document.getElementById('startDate').value;
      const endInput = document.getElementById('endDate').value;



      // بررسی منطقی بودن تاریخ‌ها
      if (startDate > endDate) {
        document.getElementById("loading").style.display = "none";
        showModal('لطفاً تاریخ شروع و پایان را به صورت صحیح انتخاب کنید.');
        return;
      }



      try {
        const [unitCSV, scoreCSV] = await Promise.all([
          fetch(unitSheetURL).then(r => r.text()),
          fetch(scoreSheetURL).then(r => r.text())
        ]);

        const unitRows = parseCSV(unitCSV);

        const units = [...new Set(
          unitRows.slice(1)
            .map(r => r[0]?.trim())
            .filter(u => u)
        )];

        const scoreRows = parseCSV(scoreCSV);
        const headers = scoreRows[0];
        const data = scoreRows.slice(1);

        const dateIndex = 0;
        const unitIndex = headers.indexOf("واحد اصلی");
        const s1Index = headers.indexOf("S1");
        const s2Index = headers.indexOf("S2");
        const s3Index = headers.indexOf("S3");
        const s4Index = headers.indexOf("S4");
        const s5Index = headers.indexOf("S5");

        const grouped = {};

        units.forEach(unit => {
          grouped[unit] = {
            count: 0,
            S1: 0,
            S2: 0,
            S3: 0,
            S4: 0,
            S5: 0
          };
        });

        data.forEach(row => {
          const rowDate = jalaliToNumber(row[dateIndex]);
          const unit = row[unitIndex]?.trim();

          if (!grouped[unit]) return;

          if (startDate && rowDate < startDate) return;
          if (endDate && rowDate > endDate) return;

          grouped[unit].count++;
          grouped[unit].S1 += toNumber(row[s1Index]);
          grouped[unit].S2 += toNumber(row[s2Index]);
          grouped[unit].S3 += toNumber(row[s3Index]);
          grouped[unit].S4 += toNumber(row[s4Index]);
          grouped[unit].S5 += toNumber(row[s5Index]);
        });

        const tbody = document.querySelector("#reportTable tbody");
        tbody.innerHTML = "";

        units.forEach(unit => {
          const g = grouped[unit];

          const avgS1 = g.count ? g.S1 / g.count : 0;
          const avgS2 = g.count ? g.S2 / g.count : 0;
          const avgS3 = g.count ? g.S3 / g.count : 0;
          const avgS4 = g.count ? g.S4 / g.count : 0;
          const avgS5 = g.count ? g.S5 / g.count : 0;

          const totalScore = avgS1 + avgS2 + avgS3 + avgS4 + avgS5;

          const row = document.createElement("tr");
          row.innerHTML = `
                        <td>${unit}</td>
                        <td>${formatNumber(avgS1)}</td>
                        <td>${formatNumber(avgS2)}</td>
                        <td>${formatNumber(avgS3)}</td>
                        <td>${formatNumber(avgS4)}</td>
                        <td>${formatNumber(avgS5)}</td>
                        <td><b>${formatNumber(totalScore)}</b></td>
                    `;

          tbody.appendChild(row);
        });

        document.getElementById("loading").style.display = "none";
        document.getElementById("reportTable").style.display = "table";

      } catch (err) {
        document.getElementById("loading").innerHTML = "❌ خطا در بارگذاری داده‌ها.";
        console.error(err);
      }
    }

    // بارگذاری اولیه بدون فیلتر
    loadReport();

    // بستن منو با کلیک روی لینک‌ها (برای موبایل)
    document.querySelectorAll('.side-menu a').forEach(link => {
      link.addEventListener('click', () => {
        sideMenu.style.width = "0";
      });
    });

    // نمایش و بستن مدال
    function showModal(msg) {
      document.getElementById('modalMessage').textContent = msg;
      document.getElementById('alertModal').style.display = 'flex';
    }
    function closeModal() {
      document.getElementById('alertModal').style.display = 'none';
    }

