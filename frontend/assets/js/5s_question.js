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
    const ASSESSMENT_API_BASE_URL = "http://127.0.0.1:3000";

    let data = [];
    let selectedFactory = "";
    let selectedArea = "";
    let selectedUnitId = null;
    let selectedAreaId = null;
    let activeVisits = [];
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

    function getLatestRegisteredVisit(visits) {
      return [...visits].sort((a, b) => {
        const aTime = Date.parse(a.createdAtUtc) || 0;
        const bTime = Date.parse(b.createdAtUtc) || 0;
        if (aTime !== bTime) return bTime - aTime;
        return Number(b.visitGroupId) - Number(a.visitGroupId);
      })[0] || null;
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

        // Current date and active schedules are determined by the backend in Asia/Tehran.
        const response = await fetch(`${ASSESSMENT_API_BASE_URL}/assessment-data`, { credentials: "include" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message || "دریافت اطلاعات ارزیابی از سرور ناموفق بود.");
        if (!Array.isArray(result.questions) || !Array.isArray(result.visits)) throw new Error("ساختار اطلاعات دریافتی از سرور معتبر نیست.");
        activeVisits = result.visits;
        const latestVisit = getLatestRegisteredVisit(activeVisits);
        const endDateElement = document.getElementById("TrikhArzyabiEnd-date");
        if (latestVisit) {
          TrikhArzyabi = latestVisit.endDate;
          if (endDateElement) endDateElement.textContent = toPersianDigits(TrikhArzyabi);
        } else if (endDateElement) {
          endDateElement.textContent = "گشت فعالی ثبت نشده است";
        }
        allowedFactoriesAndAreas.factories.clear();
        allowedFactoriesAndAreas.areas.clear();
        activeVisits.forEach(visit => {
          if (!visit.unit || !visit.area) return;
          allowedFactoriesAndAreas.factories.add(visit.unit);
          if (!allowedFactoriesAndAreas.areas.has(visit.unit)) allowedFactoriesAndAreas.areas.set(visit.unit, new Set());
          allowedFactoriesAndAreas.areas.get(visit.unit).add(visit.area);
        });
        data = result.questions.map(question => [question.unit, question.area, String(question.questionNo), question.category, question.question, String(question.weight), String(question.questionId), question.unitId, question.areaId]);
        renderFactories();
        document.getElementById("factoryLoading").style.display = "none";

      } catch (err) {
        console.error("خطا در لود داده‌ها:", err);
        document.getElementById("factoryLoading").style.display = "none";
        showModal(err.message || "خطا در بارگذاری داده‌ها. لطفا اتصال به سرور را بررسی کنید.");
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
            const activeVisit = getLatestRegisteredVisit(activeVisits.filter(visit => visit.unit === factory && visit.area === area));
            if (!activeVisit) { showModal("برنامه گشت معتبر برای این ناحیه پیدا نشد."); return; }
            selectedUnitId = Number(activeVisit.unitId);
            selectedAreaId = Number(activeVisit.areaId);
            TarikhBazdid = activeVisit.startDate;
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
        data-question-id="${row[6]}"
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
      const submitButton = document.getElementById("submitBtn");
      const loading = document.getElementById("submitLoading");
      const success = document.getElementById("successMessage");
      const qDivs = [...document.querySelectorAll(".score-options")];
      if (!selectedUnitId || !selectedAreaId || qDivs.length !== 32) { showModal("اطلاعات واحد، ناحیه یا تعداد سؤال‌ها معتبر نیست."); return; }
      if (qDivs.some(div => !/^[1-5]?[0-9]+$/.test(div.dataset.questionId || "") || !/^[0-5]$/.test(div.dataset.score || ""))) {
        showModal("لطفاً برای تمام ۳۲ سؤال یک امتیاز از صفر تا پنج انتخاب کنید."); return;
      }
      loading.style.display = "block"; submitButton.style.display = "none"; success.style.display = "none";
      const payload = {
        unitId: selectedUnitId, areaId: selectedAreaId,
        answers: qDivs.map(div => ({ questionId: div.dataset.questionId, score: Number(div.dataset.score), comment: div.parentElement.querySelector(".desc-box")?.value.trim() || "" }))
      };
      try {
        const response = await fetch(`${ASSESSMENT_API_BASE_URL}/assessments`, {
          method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload)
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) { const message = Array.isArray(result.message) ? result.message.join("، ") : result.message; throw new Error(message || "ثبت ارزیابی در SQL Server ناموفق بود."); }
        loading.style.display = "none";
        success.textContent = result.replacedExisting
          ? `امتیازهای قبلی این ارزیابی با امتیازهای جدید جایگزین شدند. تاریخ امتیازدهی: ${toPersianDigits(result.evaluationDateJalali)}`
          : `ارزیابی با موفقیت ثبت شد. تاریخ امتیازدهی: ${toPersianDigits(result.evaluationDateJalali)}`;
        success.style.display = "block";
        document.getElementById("questions-container").querySelectorAll(".score-btn, .desc-box").forEach(el => el.disabled = true);
      } catch (error) { loading.style.display = "none"; submitButton.style.display = "block"; showModal(error.message || "خطا در ثبت ارزیابی."); }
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

    