(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const state = {
    user: null, units: [], areas: [], schedules: [],
    selectedUnitId: null, selections: new Map(), visitGroupId: null
  };
  const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
  const englishDigits = "0123456789";
  function toEnglishDigits(value) {
    return String(value || "").replace(/[۰-۹]/g, (digit) => englishDigits[persianDigits.indexOf(digit)]);
  }
  function showModal(message) {
    $("modalMessage").textContent = message;
    $("alertModal").style.display = "flex";
  }
  window.closeModal = function () { $("alertModal").style.display = "none"; };
  function showResult(message, success) {
    const element = $("resultMsg");
    element.style.display = "block";
    element.style.background = success ? "var(--success2)" : "var(--danger)";
    element.style.color = "#fff";
    element.textContent = message;
  }
  function dateValue(id) {
    return toEnglishDigits($(id).dataset.jalali || $(id).value).trim().replace(/[-.\\]/g, "/");
  }
  function validateDates() {
    const start = dateValue("visitStart"), end = dateValue("visitEnd");
    const pattern = /^\d{4}\/\d{2}\/\d{2}$/;
    if (!pattern.test(start) || !pattern.test(end)) throw new Error("لطفاً تاریخ شروع و پایان را به‌درستی انتخاب کنید.");
    const [sy, sm, sd] = start.split("/").map(Number);
    const [ey, em, ed] = end.split("/").map(Number);
    if (sy < 1300 || ey < 1300 || sm < 1 || sm > 12 || em < 1 || em > 12 ||
        sd < 1 || sd > 31 || ed < 1 || ed > 31) throw new Error("تاریخ واردشده معتبر نیست.");
    if (start > end) throw new Error("تاریخ شروع نباید بعد از تاریخ پایان باشد.");
    return { start, end };
  }
  function renderUnits() {
    const container = $("factoryContainer");
    container.replaceChildren();
    for (const unit of state.units) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "factory-item" + (Number(state.selectedUnitId) === Number(unit.unitId) ? " active" : "");
      button.textContent = unit.unitName;
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = String((state.selections.get(Number(unit.unitId)) || new Set()).size);
      button.appendChild(badge);
      button.addEventListener("click", () => {
        state.selectedUnitId = Number(unit.unitId);
        renderUnits();
        renderAreas(state.selectedUnitId);
      });
      container.appendChild(button);
    }
    if (!state.units.length) {
      const empty = document.createElement("div");
      empty.className = "schedule-empty";
      empty.textContent = "واحدی برای انتخاب وجود ندارد.";
      container.appendChild(empty);
    }
  }
  function renderAreas(unitId) {
    const container = $("areaContainer");
    container.replaceChildren();
    const areas = state.areas.filter((area) => Number(area.unitId) === Number(unitId));
    if (!areas.length) {
      const empty = document.createElement("div");
      empty.className = "schedule-empty";
      empty.textContent = "برای این واحد ناحیه‌ای ثبت نشده است.";
      container.appendChild(empty);
      return;
    }
    if (!state.selections.has(Number(unitId))) state.selections.set(Number(unitId), new Set());
    const selected = state.selections.get(Number(unitId));
    for (const area of areas) {
      const row = document.createElement("div");
      row.className = "area-row";
      const label = document.createElement("label");
      label.textContent = area.areaName;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.has(Number(area.areaId));
      checkbox.addEventListener("change", () => {
        if (checkbox.checked) selected.add(Number(area.areaId));
        else selected.delete(Number(area.areaId));
        renderUnits();
      });
      row.append(label, checkbox);
      container.appendChild(row);
    }
  }
  function selectedAreas() {
    const result = [];
    for (const [unitId, areaIds] of state.selections.entries()) {
      for (const areaId of areaIds) result.push({ unitId, areaId });
    }
    return result;
  }
  function renderSchedules() {
    const container = $("scheduleList");
    container.replaceChildren();
    if (!state.schedules.length) {
      const empty = document.createElement("div");
      empty.className = "schedule-empty";
      empty.textContent = "هنوز برنامه گشتی ثبت نشده است.";
      container.appendChild(empty);
      return;
    }
    for (const schedule of state.schedules) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "schedule-card" + (String(state.visitGroupId) === String(schedule.visitGroupId) ? " active" : "");
      const title = document.createElement("strong");
      title.textContent = "گشت " + schedule.startDateJalali + " تا " + schedule.endDateJalali;
      const detail = document.createElement("span");
      const labels = (schedule.areas || []).filter((item) => item.unitName && item.areaName)
        .map((item) => item.unitName + " / " + item.areaName);
      detail.textContent = labels.length ? labels.join("، ") : "بدون ناحیه قابل انتساب";
      button.append(title, detail);
      button.addEventListener("click", () => selectSchedule(schedule));
      container.appendChild(button);
    }
  }
  function selectSchedule(schedule) {
    state.visitGroupId = String(schedule.visitGroupId);
    $("visitStart").value = schedule.startDateJalali;
    $("visitStart").dataset.jalali = schedule.startDateJalali;
    $("visitEnd").value = schedule.endDateJalali;
    $("visitEnd").dataset.jalali = schedule.endDateJalali;
    state.selections = new Map();
    for (const item of schedule.areas || []) {
      if (item.unitId == null || item.areaId == null) continue;
      const unitId = Number(item.unitId);
      if (!state.selections.has(unitId)) state.selections.set(unitId, new Set());
      state.selections.get(unitId).add(Number(item.areaId));
    }
    state.selectedUnitId = state.selections.size ? Number(state.selections.keys().next().value) : null;
    $("formHeading").textContent = "ویرایش برنامه گشت";
    $("editingLabel").textContent = "شناسه گشت: " + state.visitGroupId + " — سوابق ارزیابی قبلی با این ویرایش تغییر نمی‌کنند.";
    $("editingLabel").style.display = "block";
    $("submitBtn").textContent = "ذخیره تغییرات گشت";
    $("cancelEditBtn").style.display = "inline-block";
    $("resultMsg").style.display = "none";
    renderUnits();
    if (state.selectedUnitId !== null) renderAreas(state.selectedUnitId);
    renderSchedules();
    window.scrollTo({ top: $("main").offsetTop, behavior: "smooth" });
  }
  function startNewSchedule() {
    state.visitGroupId = null;
    state.selections = new Map();
    state.selectedUnitId = null;
    $("visitStart").value = "";
    $("visitStart").dataset.jalali = "";
    $("visitEnd").value = "";
    $("visitEnd").dataset.jalali = "";
    $("formHeading").textContent = "ثبت گشت جدید";
    $("editingLabel").style.display = "none";
    $("submitBtn").textContent = "ثبت گشت جدید";
    $("cancelEditBtn").style.display = "none";
    $("resultMsg").style.display = "none";
    renderUnits();
    $("areaContainer").replaceChildren();
    renderSchedules();
  }
  async function loadCatalog() {
    const result = await window.AuthClient.request("/visit-schedules/catalog");
    state.units = result.units || [];
    state.areas = result.areas || [];
    renderUnits();
  }
  async function loadSchedules() {
    const result = await window.AuthClient.request("/visit-schedules");
    state.schedules = result || [];
    renderSchedules();
  }
  async function submitSchedule() {
    let dates;
    try { dates = validateDates(); }
    catch (error) { showModal(error.message); return; }
    const areas = selectedAreas();
    if (!areas.length) { showModal("حداقل یک ناحیه باید انتخاب شود."); return; }
    const wasEdit = Boolean(state.visitGroupId);
    $("loading").style.display = "block";
    $("submitBtn").disabled = true;
    $("cancelEditBtn").disabled = true;
    $("resultMsg").style.display = "none";
    const payload = { startDateJalali: dates.start, endDateJalali: dates.end, areas };
    try {
      if (wasEdit) {
        await window.AuthClient.request("/visit-schedules/" + encodeURIComponent(state.visitGroupId), {
          method: "PATCH", body: JSON.stringify(payload)
        });
      } else {
        await window.AuthClient.request("/visit-schedules", { method: "POST", body: JSON.stringify(payload) });
      }
      await loadSchedules();
      startNewSchedule();
      showResult(wasEdit ? "تغییرات گشت ذخیره شد؛ ارزیابی‌های قبلی بدون تغییر باقی ماندند." : "گشت جدید با موفقیت ثبت شد.", true);
    } catch (error) {
      showModal(error.message || "ثبت تغییرات انجام نشد.");
    } finally {
      $("loading").style.display = "none";
      $("submitBtn").disabled = false;
      $("cancelEditBtn").disabled = false;
    }
  }
  async function initDatePickers() {
    if (!(window.jalaliDatepicker && typeof window.jalaliDatepicker.startWatch === "function")) {
      throw new Error("کتابخانه تقویم شمسی بارگذاری نشده است.");
    }
    for (const id of ["visitStart", "visitEnd"]) {
      window.jalaliDatepicker.startWatch({
        selector: "#" + id, format: "YYYY/MM/DD", persianDigit: true, closeAfterSelect: true,
        onSelect: function (unix, formatted) {
          $(id).value = formatted;
          $(id).dataset.jalali = toEnglishDigits(formatted);
        }
      });
    }
  }
  document.addEventListener("DOMContentLoaded", async () => {
    try {
      const session = await window.AuthClient.me();
      state.user = session.user;
      if (!state.user || state.user.roleCode !== "ADMIN") {
        window.top.location.replace("5s_question.html");
        return;
      }
      $("dashboard").style.display = "flex";
      document.querySelector("#dashboard .username").textContent =
        [state.user.firstName, state.user.lastName].filter(Boolean).join(" ") + " عزیز خوش آمدید";
      $("logout").addEventListener("click", async (event) => {
        event.preventDefault();
        try { await window.AuthClient.logout(); window.top.location.replace("index.html"); }
        catch (error) { showModal(error.message || "خروج از حساب انجام نشد."); }
      });
      $("submitBtn").addEventListener("click", submitSchedule);
      $("newScheduleBtn").addEventListener("click", startNewSchedule);
      $("cancelEditBtn").addEventListener("click", startNewSchedule);
      await Promise.all([loadCatalog(), loadSchedules()]);
      await initDatePickers();
      $("factory-loading").style.display = "none";
    } catch (error) {
      console.error("Visit schedule page initialization failed:", error);
      if (error.status === 401 || error.status === 403) window.top.location.replace("index.html");
      else showModal(error.message || "بارگذاری اطلاعات برنامه گشت ناموفق بود.");
    }
  });
  const menuButton = $("menuButton"), sideMenu = $("sideMenu");
  menuButton.addEventListener("click", (event) => {
    event.stopPropagation();
    sideMenu.style.width = sideMenu.style.width === "250px" ? "0" : "250px";
  });
  document.addEventListener("click", (event) => {
    if (sideMenu.style.width === "250px" && !sideMenu.contains(event.target) && !menuButton.contains(event.target)) sideMenu.style.width = "0";
  });
  sideMenu.addEventListener("click", (event) => event.stopPropagation());
})();
