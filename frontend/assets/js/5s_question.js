// Fallback: keep authentication calls available if auth.js was not loaded by the browser.
if (!window.AuthClient) {
  const AUTH_API_BASE_URL = "http://127.0.0.1:3000";
  async function authRequest(path, options = {}) {
    const response = await fetch(AUTH_API_BASE_URL + path, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
    let result = {};
    try { result = await response.json(); } catch {}
    if (!response.ok) {
      const error = new Error(result.message || "ارتباط با سرویس احراز هویت ناموفق بود.");
      error.status = response.status;
      throw error;
    }
    return result;
  }
  window.AuthClient = Object.freeze({
    login: (phoneNumber, password) => authRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phoneNumber, password })
    }),
    me: () => authRequest("/auth/me"),
    logout: () => authRequest("/auth/logout", { method: "POST" })
  });
}

// متغیرهای سراسری
    const sheetUrlQuestion = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=0&single=true&output=csv";
    const sheetUrl_VisitingArea = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRLQOZ1BULWMd-hYLNbp27FLhXSqic2zBD9Vw7w29BzzoTrwJliUAoRmVVKBWTdQq846up09UdiYLyc/pub?gid=181820697&single=true&output=csv";

    let data = [];
    let selectedFactory = "";
    let selectedArea = "";
    let TarikhBazdid = "";
    let TrikhArzyabi = "";
    let authenticatedUser = null;

    // شیء برای ذخیره کارخانه‌ها و نواحی مجاز در تاریخ جاری
    let allowedFactoriesAndAreas = {
      factories: new Set(),
      areas: new Map() // Map<کارخانه, Set<ناحیه>>
    };

    // توابع تبدیل تاریخ
    function toJalaali(gy, gm, gd) {
      const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
      let gy2 = (gm > 2) ? (gy + 1) : gy;
      let days = 355666 + (365 * gy) + Math.floor((gy + 3) / 4)
        - Math.floor((gy + 99) / 100) + Math.floor((gy + 399) / 400)
        + gd + g_d_m[gm - 1];
      let jy = -1595 + 33 * Math.floor(days / 12053);
      days %= 12053;
      jy += 4 * Math.floor(days / 1461);
      days %= 1461;
      if (days > 365) {
        jy += Math.floor((days - 1) / 365);
        days = (days - 1) % 365;
      }
      const jm = (days < 186) ? 1 + Math.floor(days / 31)
        : 7 + Math.floor((days - 186) / 30);
      const jd = 1 + ((days < 186) ? (days % 31)
        : ((days - 186) % 30));
      return { jy, jm, jd };
    }

    function dateToNumber(str) {
      const [y, m, d] = str.split("/").map(Number);
      return y * 10000 + m * 100 + d;
    }

    // تبدیل عدد انگلیسی به فارسی
    function toPersianDigits(str) {
      return str.toString().replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
    }

    // نمایش مدال
    function showModal(message) {
      document.getElementById("modalMessage").textContent = message;
      document.getElementById("alertModal").style.display = "block";
    }

    function closeModal() {
      document.getElementById("alertModal").style.display = "none";
    }

    // بارگذاری داده‌ها و تعیین کارخانه‌ها و نواحی مجاز
    async function loadData() {
      try {
        document.getElementById("factoryLoading").style.display = "block";

        // 1️⃣ خواندن آخرین ردیف پر از شیت admin برای تاریخ‌ها
        const resAdmin = await fetch(sheetUrl_VisitingArea);
        const textAdmin = await resAdmin.text();
        const delimiterAdmin = textAdmin.includes(";") ? ";" : ",";
        const rowsAdmin = textAdmin.trim().split("\n").filter(r => r.trim() !== "");

        // آخرین ردیف پر (به جز هدر)
        const lastRow = rowsAdmin[rowsAdmin.length - 1].split(delimiterAdmin).map(c => c.trim());

        // ستون A = تاریخ بازدید
        TarikhBazdid = lastRow[0] || "";
        // ستون B = تاریخ پایان ارزیابی
        TrikhArzyabi = lastRow[1] || "";

        if (!TrikhArzyabi || !/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(TrikhArzyabi)) {
          showModal("تاریخ ارزیابی نامعتبراست. لطفا به مدیریت شبکه اطلاع دهید");
          document.getElementById("factoryLoading").style.display = "none";
          return;
        }

        // نمایش تاریخ‌ها به فارسی
        let formattedTrikhArzyabi = TrikhArzyabi;
        const dateMatch = TrikhArzyabi.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
        if (dateMatch) {
          const year = dateMatch[1];
          const month = dateMatch[2].padStart(2, "0");
          const day = dateMatch[3].padStart(2, "0");
          formattedTrikhArzyabi = `${year}/${month}/${day}`;
        }

        const TrikhArzyabiElement = document.getElementById("TrikhArzyabiEnd-date");
        if (TrikhArzyabiElement) {
          TrikhArzyabiElement.textContent = toPersianDigits(formattedTrikhArzyabi);
        }

        // 2️⃣ خواندن کل شیت visiting area برای تعیین کارخانه‌ها و نواحی مجاز
        const dataVisiting = rowsAdmin.slice(1); // حذف هدر
        const today = new Date();
        const jToday = toJalaali(today.getFullYear(), today.getMonth() + 1, today.getDate());
        const todayNum = jToday.jy * 10000 + jToday.jm * 100 + jToday.jd;
        const TrikhArzyabiNum = dateToNumber(TrikhArzyabi);

        // بررسی زمان ارزیابی
        if (todayNum > TrikhArzyabiNum) {
          showModal("زمان ارزیابی در تاریخ " + toPersianDigits(TrikhArzyabi) + " به پایان رسیده است");
          document.getElementById("factoryLoading").style.display = "none";
          return;
        }

        // پاک کردن داده‌های قبلی
        allowedFactoriesAndAreas.factories.clear();
        allowedFactoriesAndAreas.areas.clear();

        // پردازش داده‌های visiting area
        dataVisiting.forEach(row => {
          const cells = row.split(delimiterAdmin).map(cell => cell.trim());
          if (cells.length >= 4) {
            const startDateStr = cells[0]; // تاریخ شروع
            const endDateStr = cells[1];   // تاریخ پایان
            const factory = cells[2];      // کارخانه
            const area = cells[3];         // ناحیه

            // تبدیل تاریخ‌ها به عدد
            const startNum = dateToNumber(startDateStr);
            const endNum = dateToNumber(endDateStr);

            // بررسی اینکه آیا امروز در بازه است
            if (todayNum >= startNum && todayNum <= endNum) {
              // افزودن کارخانه به لیست مجاز
              allowedFactoriesAndAreas.factories.add(factory);

              // افزودن ناحیه به کارخانه مربوطه
              if (!allowedFactoriesAndAreas.areas.has(factory)) {
                allowedFactoriesAndAreas.areas.set(factory, new Set());
              }
              allowedFactoriesAndAreas.areas.get(factory).add(area);
            }
          }
        });

        // 3️⃣ بارگیری داده‌های سوالات
        const res = await fetch(sheetUrlQuestion);
        const text = await res.text();
        const delimiter = text.includes(";") ? ";" : ",";
        const rows = text.split("\n").slice(1);
        data = rows.map(r => r.split(delimiter).map(cell => cell.trim()));

        // 4️⃣ رندر کارخانه‌ها
        renderFactories();

        document.getElementById("factoryLoading").style.display = "none";

      } catch (err) {
        console.error("خطا در لود داده‌ها:", err);
        document.getElementById("factoryLoading").style.display = "none";
        showModal("خطا در بارگذاری داده‌ها. لطفا اتصال اینترنت را بررسی کنید.");
      }
    }

    // رندر کارخانه‌ها با قفل کردن موارد غیرمجاز
    function renderFactories() {
      const container = document.getElementById("factory-container");
      document.getElementById("factoryLoading").style.display = "none";
      container.innerHTML = "";
      container.style.display = "flex";

      const factories = [...new Set(data.map(r => r[0]).filter(f => f))];

      factories.forEach(factory => {
        const btn = document.createElement("button");
        btn.className = "btn";
        btn.textContent = factory;

        // بررسی آیا کارخانه در لیست مجاز است
        if (allowedFactoriesAndAreas.factories.has(factory)) {
          // کارخانه مجاز است - فعال
          btn.onclick = () => {
            selectedFactory = factory;
            highlightSelection(container, btn);
            renderAreas(factory);
          };
        } else {
          // کارخانه غیرمجاز - قفل شده
          btn.classList.add("locked");
          btn.disabled = true;
          btn.title = "در این بازه زمانی امکان امتیاز دهی به این بخش وجود ندارد";
        }

        container.appendChild(btn);
      });
    }

    // رندر نواحی با قفل کردن موارد غیرمجاز
    function renderAreas(factory) {
      document.getElementById("factoryDivider").style.display = "block";

      const container = document.getElementById("area-container");
      const qContainer = document.getElementById("questions-container");

      qContainer.innerHTML = "";
      container.innerHTML = "";
      container.style.display = "flex";

      const areas = [...new Set(data.filter(r => r[0] === factory).map(r => r[1]).filter(a => a))];

      // دریافت نواحی مجاز برای این کارخانه
      const allowedAreasForFactory = allowedFactoriesAndAreas.areas.get(factory) || new Set();

      areas.forEach(area => {
        const btn = document.createElement("button");
        btn.className = "btn";
        btn.textContent = area;

        // بررسی آیا ناحیه برای این کارخانه مجاز است
        if (allowedAreasForFactory.has(area)) {
          // ناحیه مجاز است - فعال
          btn.onclick = () => {
            selectedArea = area;
            highlightSelection(container, btn);
            renderQuestions(factory, area);
          };
        } else {
          // ناحیه غیرمجاز - قفل شده
          btn.classList.add("locked");
          btn.disabled = true;
          btn.title = "این ناحیه در بازه زمانی جاری مجاز نیست";
        }

        container.appendChild(btn);
      });
    }

    // بقیه توابع بدون تغییر باقی می‌مانند
    function renderQuestions(factory, area) {
      const container = document.getElementById("questions-container");
      container.innerHTML = `<h3>سوالات ${area} - ${factory}</h3>`;

      const scoreLabels = ["خیلی ضعیف", "ضعیف", "متوسط", "خوب", "خیلی خوب", "عالی"];

      const questions = data.filter(r => r[0] === factory && r[1] === area);
      questions.forEach((row, index) => {
        const qDiv = document.createElement("div");
        qDiv.className = "question";
        qDiv.innerHTML = `
      <p>${row[4]} (وزن: ${row[5]})</p>
      <div class="score-options"
        data-qno="${row[2]}"
        data-category="${row[3]}"
        data-question="${row[4]}"
        data-weight="${row[5]}"
        data-score="">
        ${scoreLabels.map((label, num) =>
          `<button type="button" class="score-btn" onclick="selectScore(this, ${num})">${label}</button>`
        ).join("")}
      </div>
      <textarea class="desc-box" placeholder="اگر نیاز به توضیحاتی هست در اینجا بنویسید"></textarea>
    `;
        container.appendChild(qDiv);
      });

      container.innerHTML += `
    <div id="result">جمع امتیاز واحد: 0</div>
    <button class="btn" id="submitBtn" onclick="confirmSubmit()">ثبت ارزیابی</button>
    <div class="loading" id="submitLoading" style="display:none;">
      <div class="loading-spinner"></div>
      <p>در حال ثبت اطلاعات...</p>
    </div>
    <div id="successMessage" style="display:none; background: var(--success2); color:white; padding:12px; margin-top:15px; border-radius:var(--border-radius); box-shadow:var(--box-shadow); text-align:center;">
      ✅ اطلاعات با موفقیت ذخیره شدند
    </div>
  `;
    }

    function highlightSelection(container, activeBtn) {
      const buttons = container.querySelectorAll(".btn:not(.locked)");
      buttons.forEach(btn => {
        if (btn === activeBtn) {
          btn.classList.add("active");
          btn.classList.remove("disabled");
        } else {
          btn.classList.remove("active");
          btn.classList.add("disabled");
        }
      });
    }

    function selectScore(btn, score) {
      const parent = btn.parentElement;
      parent.dataset.score = score;
      parent.querySelectorAll(".score-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      updateResult();
    }

    function updateResult() {
      const qDivs = document.querySelectorAll(".score-options");
      let total = 0;
      qDivs.forEach(div => {
        const val = parseFloat(div.dataset.score) || 0;
        const w = parseFloat(div.dataset.weight) || 1;
        total += (val * w) / 5;
      });
      document.getElementById("result").textContent = "جمع امتیاز: %" + total.toFixed(2);
    }

    async function finalSubmit() {
      document.getElementById("submitLoading").style.display = "block";
      document.getElementById("submitBtn").style.display = "none";
      document.getElementById("successMessage").style.display = "none";

      const WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxIVwdnM4Nf2I3jrHXa5zK1oH0GSRbuB7NS_PrbQhkEJwaf-J9meWSkXrtn6FNsuUBi/exec";
      const user = authenticatedUser ? authenticatedUser.firstName + " " + authenticatedUser.lastName : "";

      let rows = [];

      const qDivs = document.querySelectorAll(".score-options");
      qDivs.forEach(div => {
        const descEl = div.parentElement.querySelector(".desc-box");
        const desc = descEl ? descEl.value.trim() : "";

        if (!TarikhBazdid) {
          showModal("تاریخ بازدید مشخص نیست. لطفا صفحه را رفرش کنید.");
          document.getElementById("submitLoading").style.display = "none";
          document.getElementById("submitBtn").style.display = "block";
          return;
        }

        rows.push({
          tarikhBazdid: TarikhBazdid,
          user: user,
          factory: selectedFactory,
          area: selectedArea,
          qno: div.dataset.qno || "",
          category: div.dataset.category || "",
          question: div.dataset.question || "",
          weight: div.dataset.weight || "1",
          score: div.dataset.score || "0",
          description: desc,
        });
      });

      const params = new URLSearchParams();
      params.append('rows', JSON.stringify(rows));

      try {
        const res = await fetch(WEBAPP_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: params.toString(),
          mode: "cors"
        });

        const text = await res.text();

        if (text.trim().toUpperCase() === "OK" || text.includes("success")) {
          document.getElementById("submitLoading").style.display = "none";
          document.getElementById("successMessage").style.display = "block";
          document.getElementById("questions-container").innerHTML = `
                <h3>سوالات ${selectedArea} - ${selectedFactory}</h3>
                <div id="successMessage" style="background: var(--success2); color:white; padding:12px; margin-top:15px; border-radius:var(--border-radius); box-shadow:var(--box-shadow); text-align:center;">
                    ✅ اطلاعات با موفقیت ذخیره شدند
                </div>
            `;
        } else {
          throw new Error("پاسخ نامشخص از سرور: " + text);
        }
      } catch (err) {
        alert("خطا در ارسال به سرور: " + err.message);
        document.getElementById("submitLoading").style.display = "none";
        document.getElementById("submitBtn").style.display = "block";
      }
    }

    function confirmSubmit() {
      const isConfirmed = confirm("آیا از ثبت امتیازات اطمینان دارید؟");
      if (isConfirmed) {
        finalSubmit();
      }
    }

    // Verify SQL Server session before loading assessment data.
document.addEventListener("DOMContentLoaded",async()=>{
 try{
  const result=await window.AuthClient.me();authenticatedUser=result.user;
  const welcome=document.querySelector("#dashboard .username");
  if(welcome)welcome.textContent=authenticatedUser.firstName+" "+authenticatedUser.lastName+" عزیز خوش آمدید";
  const phoneText=document.querySelector("#dashboard .phone");
  if(phoneText)phoneText.textContent="از این که در بالا بردن کیفیت عملکرد مجتمع فولاد روهینا مشارکت می کنید بی نهایت سپاسگذاریم";
  if(authenticatedUser.roleCode==="ADMIN"){
   const adminBtn=document.createElement("a");adminBtn.href="adminstration.html";adminBtn.textContent="داشبورد مدیریت";adminBtn.id="admin-panel-btn";
   sideMenu.insertBefore(adminBtn,document.getElementById("logout"));
  }
  loadData();
 }catch(error){window.location.replace("index.html");}
});
const logoutLink=document.getElementById("logout");
if(logoutLink)logoutLink.addEventListener("click",async(event)=>{
 event.preventDefault();logoutLink.style.pointerEvents="none";
 try{await window.AuthClient.logout();window.location.replace("index.html");}
 catch(error){logoutLink.style.pointerEvents="";showModal(error.message||"خروج از حساب انجام نشد. دوباره تلاش کنید.");}
});

// Service Worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('../sw.js', { scope: '../' })
        .then(() => console.log('Service Worker ثبت شد'))
        .catch(err => console.error('ثبت Service Worker شکست خورد:', err));
    }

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

    