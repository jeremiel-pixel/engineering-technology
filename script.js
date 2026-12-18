/* Drop & Go — shared script for index.html and delivery.html.
   Each feature checks that its elements exist, so one file works on both pages. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const storageKey = "drop-and-go-requests-v1";
  const money = value => "$" + value.toFixed(2);
  let requests = [];
  let toastTimer;

  /* ---------- Saved requests (localStorage) ---------- */
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (Array.isArray(saved)) requests = saved.filter(r => r && typeof r.id === "string" && typeof r.total === "number" && r.total >= 0).slice(0, 20);
  } catch (_) {}

  function addText(parent, tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    parent.append(element);
    return element;
  }

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.hidden = true, 3500);
  }

  /* ---------- Mobile menu (both pages) ---------- */
  function closeMenu() {
    $("navigation").classList.remove("open");
    $("menu-toggle").setAttribute("aria-expanded", "false");
    $("menu-toggle").textContent = "☰ Menu";
  }
  $("menu-toggle").addEventListener("click", () => {
    const open = $("navigation").classList.toggle("open");
    $("menu-toggle").setAttribute("aria-expanded", String(open));
    $("menu-toggle").textContent = open ? "✕ Close" : "☰ Menu";
  });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeMenu(); });
  document.addEventListener("click", event => { if (!event.target.closest("header")) closeMenu(); });

  /* ---------- Home page: lookup + saved list ---------- */
  if ($("lookup-form")) {
    function displayRequest(id) {
      const result = $("lookup-result");
      result.hidden = false;
      result.replaceChildren();
      const request = requests.find(item => item.id === id);
      if (!request) {
        addText(result, "strong", "We couldn't find that reference.");
        addText(result, "p", "Check the number and use the same browser where you saved the request. No real tracking service is connected.");
        return;
      }
      addText(result, "strong", request.id + " · Saved locally");
      addText(result, "p", "Pickup: " + request.pickup);
      addText(result, "p", "Delivery: " + request.destination);
      addText(result, "p", "Pickup date: " + request.date + " · " + request.size + " parcel · " + (request.speed === "express" ? "Same day" : "Standard"));
      addText(result, "p", "Estimated total: " + money(request.total));
      addText(result, "p", "Demo status: Request saved. No driver has been assigned or dispatched.", "subtle");
    }

    function renderSaved() {
      $("saved-requests").hidden = requests.length === 0;
      $("saved-list").replaceChildren();
      requests.slice(0, 5).forEach(request => {
        const li = document.createElement("li");
        const button = addText(li, "button", request.id, "text-button");
        button.type = "button";
        button.addEventListener("click", () => {
          $("reference").value = request.id;
          displayRequest(request.id);
        });
        addText(li, "span", request.date + " · " + money(request.total), "subtle");
        $("saved-list").append(li);
      });
    }

    $("lookup-form").addEventListener("submit", event => {
      event.preventDefault();
      displayRequest($("reference").value.trim().toUpperCase());
    });
    renderSaved();

    // Arriving from "View saved request" on the delivery page: index.html?ref=DG-XXXX#lookup
    const ref = new URLSearchParams(location.search).get("ref");
    if (ref) {
      $("reference").value = ref.toUpperCase();
      displayRequest(ref.toUpperCase());
    }
  }

  /* ---------- Delivery page: calculator, validation, saving ---------- */
  const form = $("delivery-form");
  if (form) {
    function todayLocal() {
      const date = new Date();
      return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
    }
    $("date").min = todayLocal();

    function calculate() {
      const base = { small: 5, medium: 8, large: 12 }[$("size").value];
      const km = Number($("distance").value);
      const validDistance = $("distance").value !== "" && Number.isInteger(km) && km >= 1 && km <= 30;
      const distance = Math.max(0, km - 3);
      const speed = $("speed").value === "express" ? 5 : 0;
      $("base-price").textContent = money(base);
      $("distance-price").textContent = validDistance ? money(distance) : "—";
      $("speed-price").textContent = money(speed);
      $("total-price").textContent = validDistance ? money(base + distance + speed) : "—";
      $("estimate-note").textContent = validDistance ? "First 3 km included. Then $1 per extra km." : "Enter a whole-number distance from 1 to 30 km.";
      return base + distance + speed;
    }
    ["size", "distance", "speed"].forEach(id => $(id).addEventListener("input", calculate));

    // Arriving from a "Choose small/medium/large" button: delivery.html?size=medium
    const sizeParam = new URLSearchParams(location.search).get("size");
    if (["small", "medium", "large"].includes(sizeParam)) $("size").value = sizeParam;
    calculate();

    function validate(field) {
      field.setCustomValidity("");
      if (field.type !== "checkbox" && field.required && !field.value.trim()) field.setCustomValidity("Please complete this field.");
      if (field.id === "phone" && field.value && !/^[+\d\s().-]{7,30}$/.test(field.value)) field.setCustomValidity("Enter a phone number with 7–15 digits.");
      if (field.id === "phone" && field.value && (field.value.replace(/\D/g, "").length < 7 || field.value.replace(/\D/g, "").length > 15)) field.setCustomValidity("Enter a phone number with 7–15 digits.");
      if (field.id === "pickup" || field.id === "destination") {
        if (field.value.trim().length < 8) field.setCustomValidity("Please include a street and town.");
      }
      if (field.id === "destination" && field.value.trim() && field.value.trim().toLowerCase() === $("pickup").value.trim().toLowerCase()) field.setCustomValidity("Use a different address from the pickup address.");
      $("date").min = todayLocal();
      const valid = field.checkValidity();
      field.setAttribute("aria-invalid", String(!valid));
      const error = $(field.id + "-error");
      if (error) error.textContent = valid ? "" : field.type === "checkbox" ? "Please confirm that you understand this is a demo." : field.validationMessage;
      return valid;
    }

    form.addEventListener("input", event => {
      const field = event.target;
      if (field.hasAttribute("aria-invalid")) validate(field);
      $("success").hidden = true;
    });

    form.addEventListener("submit", event => {
      event.preventDefault();
      let firstInvalid = null;
      form.querySelectorAll("[required]").forEach(field => {
        if (!validate(field) && !firstInvalid) firstInvalid = field;
      });
      if (firstInvalid) { firstInvalid.focus(); return; }

      let id;
      do { id = "DG-" + Math.random().toString(36).slice(2, 10).toUpperCase(); }
      while (requests.some(request => request.id === id));
      const request = {
        id,
        pickup: $("pickup").value.trim(),
        destination: $("destination").value.trim(),
        date: $("date").value,
        size: $("size").value,
        speed: $("speed").value,
        total: calculate()
      };
      const updated = [request, ...requests].slice(0, 20);
      let persisted = true;
      try { localStorage.setItem(storageKey, JSON.stringify(updated)); }
      catch (_) { persisted = false; }
      requests = updated;

      const success = $("success");
      success.replaceChildren();
      addText(success, "h2", persisted ? "Your delivery plan is saved!" : "Your plan is saved for this session.");
      addText(success, "p", persisted ? "Keep this reference to find your request on this browser:" : "Browser storage is unavailable. This request will be lost when you reload:");
      addText(success, "p", id, "reference");
      addText(success, "p", "Estimated total: " + money(request.total) + ". This is a demo request, not a confirmed delivery.");
      const view = addText(success, "a", "View saved request →", "button secondary");
      view.href = "index.html?ref=" + encodeURIComponent(id) + "#lookup";
      success.hidden = false;
      form.reset();
      form.querySelectorAll("[aria-invalid]").forEach(field => field.removeAttribute("aria-invalid"));
      calculate();
      success.scrollIntoView({ behavior: "smooth", block: "center" });
      toast(persisted ? "Request saved on this device." : "Saved for this session only.");
    });
  }
})();
