const scriptUrl = "https://script.google.com/macros/s/AKfycbwUTMGOScDXhVQCWbpnRFpGhIo86a4Q61fjP87LNhQ9FE1XCSxtIre40iV8JeQwu_2J/exec";

    // بارگذاری اطلاعات کاربر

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

    // بستن منو همبرگری با کلیک خارج از آن
    document.addEventListener("click", (event) => {
      // اگر منو باز است و کلیک خارج از منو و خارج از دکمه همبرگری باشد
      if (sideMenu.style.width === "250px" &&
        !sideMenu.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sideMenu.style.width = "0";
      }
    });

    // جلوگیری از بسته شدن منو همبرگری هنگام کلیک روی خود منو
    sideMenu.addEventListener("click", (event) => {
      event.stopPropagation();
    });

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
        await loadUserData(user.firstName + " " + user.lastName);
      } catch (error) {
        console.error("اعتبار نشست کاربر تأیید نشد:", error);
        window.location.replace("index.html");
      }
    });

    function formatDate(dateString) {
      if (!dateString) return "";
      const d = new Date(dateString);
      if (isNaN(d)) return dateString;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${y}/${m}/${day}`;
    }

    function formatNum(n) {
      if (n === "" || n == null) return "";
      const num = parseFloat(n);
      if (isNaN(num)) return n;
      return num.toFixed(2);
    }

    async function loadUserData(user) {
      try {

        const response = await fetch(`${scriptUrl}?sheet=sum_grade&user=${encodeURIComponent(user)}`);
        const data = await response.json();

        const tableBody = document.getElementById("tableBody");
        tableBody.innerHTML = "";

        if (data.length === 0) {
          document.getElementById("loading").innerHTML = "هیچ داده‌ای برای شما ثبت نشده است.";
          return;
        }

        data.forEach((row, i) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${toPersianNumber(i + 1)}</td>
            <td>${toPersianNumber(row.visit_date)}</td>
            <td>${toPersianNumber(formatDate(row.score_date))}</td>
            <td>${row.factory}</td>
            <td>${row.area}</td>
            <td><b>${toPersianNumber(formatNum(row.total))}</b></td>
          `;

          tableBody.appendChild(tr);
        });

        document.getElementById("loading").style.display = "none";
        document.getElementById("gradesTable").style.display = "table";
      } catch (err) {
        document.getElementById("loading").innerHTML = "❌ خطا در بارگذاری داده‌ها.";
        console.error(err);
      }
    }
    function toPersianNumber(str) {
      const persianDigits = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
      return str.toString().replace(/\d/g, d => persianDigits[d]);
    }

