/* Hardcore Fitness Winter Garden — shared page behavior
   HTML comes from render.js. Pages are pre-built by scripts/bake.mjs; this file adds what
   has to happen in the browser: the live clock, today's schedule, the form and the menus. */
(function () {
  "use strict";

  var HF = window.HF;
  var R = window.HFRender;
  var B = R.make(HF);
  var esc = R.esc, led = R.led, clock12 = R.clock12, toMins = R.toMins, icon = R.icon;
  var DAYS = R.DAYS, DAYS_LONG = R.DAYS_LONG;
  var page = document.body.dataset.page || "";
  // Fresh Google Sheet data (sheets.js) calls HF.refresh(), which re-runs each of these.
  var refreshers = [];
  HF.refresh = function () { refreshers.forEach(function (fn) { fn(); }); };
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.HF.icon = icon;
  window.HF.led = led;

  /* ---------- Draft notes: ?clean=1 hides them for presenting, ?clean=0 shows them ---------- */
  (function () {
    var params = new URLSearchParams(location.search);
    var clean = null;
    try { clean = sessionStorage.getItem("hf-clean"); } catch (e) {}
    if (params.has("clean")) {
      clean = params.get("clean") === "1" ? "1" : "0";
      try { sessionStorage.setItem("hf-clean", clean); } catch (e) {}
    }
    if (clean === "1") document.documentElement.classList.add("clean");
  })();

  /* ---------- Header + footer (only filled here if a page wasn't baked) ---------- */
  var headerSlot = document.querySelector("[data-header]:empty");
  if (headerSlot) headerSlot.outerHTML = B.header(page);
  var footerSlot = document.querySelector("[data-footer]:empty");
  if (footerSlot) footerSlot.outerHTML = B.footer(new Date().getFullYear());

  var btn = document.querySelector(".menu-btn");
  var mnav = document.getElementById("mobile-nav");
  if (btn && mnav) {
    var setMenu = function (open) {
      btn.setAttribute("aria-expanded", String(open));
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      btn.innerHTML = open ? icon.close : icon.menu;
      mnav.classList.toggle("is-open", open);
      document.body.style.overflow = open ? "hidden" : "";
    };
    btn.addEventListener("click", function () { setMenu(btn.getAttribute("aria-expanded") !== "true"); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && mnav.classList.contains("is-open")) { setMenu(false); btn.focus(); } });
  }

  /* ---------- Time helpers (gym time zone) ---------- */
  function gymNow() {
    var parts = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: HF.gym.timeZone, weekday: "short", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
    return {
      day: DAYS.indexOf(parts.weekday),
      mins: +parts.hour * 60 + +parts.minute,
      secs: +parts.hour * 3600 + +parts.minute * 60 + +parts.second,
      ymd: parts.year + "-" + parts.month + "-" + parts.day
    };
  }
  // Upcoming classes from now, across the next 7 days.
  function upcoming(limit, filter) {
    var now = gymNow(), list = [];
    for (var i = 0; i < 8 && list.length < limit; i++) {
      var day = (now.day + i) % 7;
      (HF.schedule[day] || []).forEach(function (s) {
        if (list.length >= limit) return;
        if (filter && s[1] !== filter) return;
        var startSecs = i * 86400 + toMins(s[0]) * 60;
        if (startSecs > now.secs) list.push({ day: day, offset: i, slot: s, inSecs: startSecs - now.secs });
      });
    }
    return list;
  }
  function onFloorNow() {
    var now = gymNow();
    return (HF.schedule[now.day] || []).filter(function (s) {
      var st = toMins(s[0]);
      return now.mins >= st && now.mins < st + HF.gym.classMinutes;
    })[0];
  }
  function hms(secs) {
    var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function dayWord(offset, day) { return offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : DAYS_LONG[day]; }

  /* ---------- Floor clock (home hero) ---------- */
  var clockEl = document.querySelector("[data-floor-clock]");
  if (clockEl) {
    var cls = clockEl.querySelector("[data-clock-class]");
    var time = clockEl.querySelector("[data-clock-time]");
    var count = clockEl.querySelector("[data-clock-count]");
    var meta = clockEl.querySelector("[data-clock-meta]");
    var when = clockEl.querySelector("[data-clock-when]");
    var cta = clockEl.querySelector("[data-clock-cta]");
    var lastKey = "";

    var render = function () {
      var next = upcoming(1)[0];
      if (!next) return;
      var key = next.day + next.slot[0];
      if (key !== lastKey) {
        lastKey = key;
        var t = clock12(next.slot[0]);
        cls.textContent = HF.classes[next.slot[1]].name;
        time.innerHTML = led(t.digits, t.ampm, t.text);
        when.textContent = dayWord(next.offset, next.day);
        cta.href = B.bookHref(next.day, next.slot);
        var now = onFloorNow();
        meta.innerHTML = "Coach " + esc(B.coachName(next.slot[2])) + ". " +
          (now ? "On the floor right now: " + esc(HF.classes[now[1]].name) + " with " + esc(B.firstName(now[2])) + "." : "60 minutes. All levels.");
      }
      count.innerHTML = led(hms(next.inSecs), "", "Starts in " + Math.floor(next.inSecs / 3600) + " hours " + Math.floor((next.inSecs % 3600) / 60) + " minutes");
    };

    refreshers.push(function () { lastKey = ""; render(); });

    if (!reduceMotion) {
      // Power-on test: every segment lights, then the real time settles in.
      time.innerHTML = led(" 8:88", "", "Loading");
      count.innerHTML = led("88:88:88", "", "Loading");
      time.querySelectorAll(".off").forEach(function (p) { p.setAttribute("class", "on"); });
      setTimeout(function () { render(); setInterval(render, 1000); }, 900);
    } else {
      render();
      setInterval(render, 1000);
    }
  }

  /* ---------- Data lists: baked into the page, refreshed here (later: from the Google Sheet) ---------- */
  var strip = document.querySelector("[data-coach-strip]");
  var cgrid = document.querySelector("[data-coach-grid]");
  var plansEl = document.querySelector("[data-plans]");
  var evList = document.querySelector("[data-events]");
  var renderLists = function () {
    if (strip) strip.innerHTML = B.coachStrip();
    if (cgrid) cgrid.innerHTML = B.coachGrid();
    if (plansEl) plansEl.innerHTML = B.plans();
    if (evList) evList.innerHTML = B.events(gymNow().ymd);
    // Home page extras. An empty line hides itself (no blank boxes when the Sheet has no data).
    document.querySelectorAll("[data-next-event]").forEach(function (el) { el.innerHTML = B.nextEvent(gymNow().ymd, gymNow().ymd); el.hidden = !el.innerHTML; });
    var price = B.priceLine();
    document.querySelectorAll("[data-price-line]").forEach(function (el) { el.innerHTML = B.priceLine(el.getAttribute("data-price-line") === "after"); });
    document.querySelectorAll("[data-price-wrap]").forEach(function (el) { el.hidden = !price; });
    document.querySelectorAll("[data-coach-count]").forEach(function (el) { el.textContent = "Meet all " + B.coachCount() + " coaches"; });
    document.querySelectorAll(".will-reveal [data-reveal]").forEach(function (el) { el.classList.add("is-in"); });
  };
  renderLists();
  refreshers.push(renderLists);

  /* ---------- Events: "Add to calendar" builds a small .ics file in the browser ---------- */
  if (evList) evList.addEventListener("click", function (e) {
    var b = e.target.closest("[data-ics]"); if (!b) return;
    var ev = HF.events.filter(function (x) { return x.date + "|" + x.time + "|" + x.title === b.getAttribute("data-ics"); })[0];
    if (!ev) return;
    var url = URL.createObjectURL(new Blob([B.icsFile(ev)], { type: "text/calendar;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url; a.download = ev.title.replace(/[^\w ]+/g, "").trim().replace(/\s+/g, "-").toLowerCase() + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });

  /* ---------- Coaches page: filter by class ----------
     Buttons with aria-pressed that wrap instead of clipping; the choice is kept in the address
     (?class=lift) so Back and shared links keep it; the count is announced as a full phrase
     (skill rules: chip reflow, state preservation, contextual live updates). */
  var cfil = document.querySelector("[data-coach-filters]");
  if (cfil && cgrid) {
    var shownEl = document.querySelector("[data-coach-shown]");
    var cq = new URLSearchParams(location.search).get("class");
    var coachFilter = HF.classes[cq] ? cq : "all";
    var applyCoachFilter = function () {
      var n = 0;
      cgrid.querySelectorAll(".coach").forEach(function (el) {
        var on = coachFilter === "all" || (" " + el.getAttribute("data-teaches") + " ").indexOf(" " + coachFilter + " ") > -1;
        el.hidden = !on; if (on) n++;
      });
      cfil.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filter === coachFilter)); });
      shownEl.textContent = coachFilter === "all" ? n + " coaches" : n + (n === 1 ? " coach teaches " : " coaches teach ") + HF.classes[coachFilter].name;
    };
    cfil.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      coachFilter = b.dataset.filter;
      var u = new URL(location.href);
      if (coachFilter === "all") u.searchParams.delete("class"); else u.searchParams.set("class", coachFilter);
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
      applyCoachFilter();
    });
    applyCoachFilter();
    refreshers.push(applyCoachFilter); // the grid is rebuilt when Sheet data arrives
  }

  /* ---------- Coaches page: profile pop-out ----------
     Each coach has an address (coaches.html#rob-roche), so the homepage strip and shared links
     open the profile, and the phone's Back button closes it. */
  var dlg = document.querySelector("[data-profile]");
  if (dlg && cgrid) {
    var dlgBody = dlg.querySelector("[data-profile-body]");
    var curCoach = null, pushedHash = false, lastFocus = null;
    var hashId = function () { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ""; } };
    var known = function (id) { return !!id && HF.coaches.some(function (c) { return c.id === id && c.show !== false; }); };
    var coachTimes = function (id) {
      return upcoming(500).filter(function (u) { return u.slot[2] === id; }).slice(0, 4).map(function (u) {
        var t = clock12(u.slot[0]);
        return '<a href="' + B.bookHref(u.day, u.slot) + '"><span class="day">' + (u.offset === 0 ? "Today" : DAYS[u.day]) + " · " + esc(HF.classes[u.slot[1]].name) + "</span>" + led(t.digits.trim(), t.ampm, dayWord(u.offset, u.day) + " " + t.text, "led--bare") + "</a>";
      }).join("");
    };
    var openProfile = function (id) {
      var html = B.coachProfile(id, coachTimes(id));
      if (!html) return;
      curCoach = id;
      dlgBody.innerHTML = html;
      dlgBody.scrollTop = 0;
      if (!dlg.open) {
        lastFocus = document.activeElement;
        document.documentElement.classList.add("has-modal");
        dlg.showModal();
        dlg.querySelector("[data-profile-close]").focus();
      }
    };
    var syncFromUrl = function () {
      var id = hashId();
      if (known(id)) openProfile(id);
      else if (dlg.open) { pushedHash = false; dlg.close(); }
    };
    dlg.addEventListener("close", function () {
      document.documentElement.classList.remove("has-modal");
      curCoach = null;
      if (known(hashId())) {
        if (pushedHash) history.back(); // undo our own history step
        else history.replaceState(null, "", location.pathname + location.search);
      }
      pushedHash = false;
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    });
    dlg.querySelector("[data-profile-close]").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); }); // click outside the panel
    cgrid.addEventListener("click", function (e) {
      var a = e.target.closest("[data-coach-open]");
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      e.preventDefault();
      var id = a.getAttribute("data-coach-open");
      if (hashId() !== id) { history.pushState(null, "", "#" + id); pushedHash = true; }
      openProfile(id);
    });
    window.addEventListener("popstate", function () { pushedHash = false; syncFromUrl(); });
    syncFromUrl();
    // Sheet data (bios, photos) can arrive after the page: refresh the open profile, or open the
    // one in the address now that the coach is known.
    refreshers.push(function () { if (dlg.open && curCoach) openProfile(curCoach); else syncFromUrl(); });
  }

  /* ---------- Classes page: mark the jump tab for the section on screen ---------- */
  var jump = document.querySelector(".jump-tabs");
  if (jump) {
    var jumpLinks = [].slice.call(jump.querySelectorAll("a"));
    // Each link watches the section it points to (the target itself, or the section around it).
    var jumpSecs = jumpLinks.map(function (a) { var t = document.getElementById(a.hash.slice(1)); return t && (t.tagName === "SECTION" ? t : t.closest("section")); });
    // The current section is the last one whose top has passed under the sticky bars.
    // Checked once per frame while scrolling (skill rule: throttle high-frequency events).
    var jumpTick = false;
    var markJump = function () {
      jumpTick = false;
      var line = jump.getBoundingClientRect().bottom + 24, cur = null;
      jumpSecs.forEach(function (sec, i) { if (sec && sec.getBoundingClientRect().top <= line) cur = jumpLinks[i]; });
      jumpLinks.forEach(function (a) { if (a === cur) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    };
    window.addEventListener("scroll", function () { if (!jumpTick) { jumpTick = true; requestAnimationFrame(markJump); } }, { passive: true });
    markJump();
  }

  /* ---------- Classes page: next times per class ---------- */
  var renderNextTimes = function () {
    document.querySelectorAll("[data-next-times]").forEach(function (el) {
      var key = el.getAttribute("data-next-times");
      el.innerHTML = upcoming(4, key).map(function (u) {
        var t = clock12(u.slot[0]);
        return '<a href="' + B.bookHref(u.day, u.slot) + '"><span class="day">' + (u.offset === 0 ? "Today" : DAYS[u.day]) + " · " + esc(B.firstName(u.slot[2])) + "</span>" + led(t.digits.trim(), t.ampm, dayWord(u.offset, u.day) + " " + t.text, "led--bare") + "</a>";
      }).join("");
    });
  };
  renderNextTimes();
  refreshers.push(renderNextTimes);

  /* ---------- Schedule page ---------- */
  var sched = document.querySelector("[data-schedule]");
  if (sched) {
    var tabs = document.querySelector("[data-day-tabs]");
    var filters = document.querySelector("[data-filters]");
    var today = gymNow().day;
    // Once today's last class is over, open on the day of the next class instead.
    var firstUp = upcoming(1)[0];
    var state = { day: firstUp ? firstUp.day : today, filter: "all", showPast: false };

    tabs.innerHTML = B.dayTabs(state.day, today);
    filters.innerHTML = B.filterButtons(state.filter);

    var drawSchedule = function () {
      sched.innerHTML = B.scheduleRows(state.day, state.filter, gymNow(), upcoming(1)[0], state.showPast);
    };

    tabs.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.day = +b.dataset.day;
      state.showPast = false;
      tabs.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-selected", String(x === b)); });
      drawSchedule();
    });
    filters.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      state.filter = b.dataset.filter;
      filters.querySelectorAll("button").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      drawSchedule();
    });
    sched.addEventListener("click", function (e) {
      if (e.target.matches("[data-clear]")) { e.preventDefault(); filters.querySelector('[data-filter="all"]').click(); }
      if (e.target.matches("[data-next-day]")) { e.preventDefault(); var nb = tabs.querySelector('[data-day="' + (state.day + 1) % 7 + '"]'); nb.click(); nb.focus(); }
      if (e.target.matches("[data-toggle-past]")) {
        state.showPast = !state.showPast;
        drawSchedule();
        sched.querySelector("[data-toggle-past]").focus(); // keep focus on the button after the list redraws
      }
    });
    drawSchedule();
    setInterval(drawSchedule, 30000);
    refreshers.push(function () {
      tabs.innerHTML = B.dayTabs(state.day, gymNow().day);
      drawSchedule();
    });
  }

  /* ---------- Visit page: free class form → ClubReady ----------
     Our own form, with ClubReady's field names. It is sent as a background request, not a
     page load: ClubReady's reply redirects to an old corporate thank-you page, and a background
     request can't move the visitor's page. On the live site it goes through /api/signup
     (see data.js), which keeps the key secret. */
  var form = document.querySelector("[data-trial-form]");
  if (form) {
    var q = new URLSearchParams(location.search);
    var selClass = form.querySelector("[data-class]");
    var selSlot = form.querySelector("[data-slot]");
    var note = form.querySelector("[data-note]");
    var status = form.querySelector("[data-form-status]");
    var submitBtn = form.querySelector("[data-submit]");
    var smsRequired = HF.signup.smsOptInRequired;

    selClass.innerHTML = B.classOptions();

    var fillSlots = function (keep) {
      var k = selClass.value;
      var list = upcoming(40, k && k !== "any" ? k : null).slice(0, 14);
      selSlot.innerHTML = '<option value="">Any time that works</option>' + list.map(function (u) {
        var v = u.day + "|" + u.slot[0];
        return '<option value="' + v + '"' + (keep === v ? " selected" : "") + ">" + dayWord(u.offset, u.day) + " " + clock12(u.slot[0]).text + " · " + HF.classes[u.slot[1]].name + "</option>";
      }).join("");
    };
    if (HF.classes[q.get("class")]) selClass.value = q.get("class");
    fillSlots(q.get("day") && q.get("time") ? q.get("day") + "|" + q.get("time") : "");
    if (q.get("event")) note.value = "I'd like to come to: " + q.get("event");
    if (q.get("plan")) note.value = "I have a question about the " + q.get("plan") + " membership.";
    // Open the folded details when something is already filled in, so nothing is sent unseen.
    var more = form.querySelector("[data-more]");
    if (more && note.value) more.open = true;
    selClass.addEventListener("change", function () { fillSlots(""); });
    refreshers.push(function () { fillSlots(selSlot.value); });

    // From a coach's profile: visit.html?coach=rob-roche turns the form into a consultation request.
    // The coach may only be in the Sheet, which loads a moment later, so the name is read from
    // the address first and corrected when the Sheet arrives.
    var coachId = /^[a-z][a-z-]{1,60}$/.test(q.get("coach") || "") ? q.get("coach") : "";
    var consultWith = "";
    var applyCoach = function () {
      if (!coachId) return;
      var c = HF.coaches.filter(function (x) { return x.id === coachId; })[0];
      consultWith = c ? c.name : coachId.split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
      var first = consultWith.split(" ")[0];
      document.getElementById("trial-h").textContent = "Book a consultation with " + first + ".";
      var lede = document.querySelector(".trial-intro .lede");
      if (lede) lede.textContent = "Tell us your goals. We'll call or text you to set up a time with " + first + ".";
      byId("f-note").placeholder = "Your goals, injuries or questions for " + first;
      if (more) more.open = true; // goals matter most for a consultation
      submitBtn.firstChild.textContent = "Request my consultation ";
      if (!selClass.value) { selClass.value = "any"; fillSlots(""); }
    };

    var byId = function (id) { return document.getElementById(id); };
    applyCoach();
    refreshers.push(applyCoach);
    var rules = [
      ["f-first", "e-first", function (v) { return v.trim() ? true : "Add your first name."; }],
      ["f-last", "e-last", function (v) { return v.trim() ? true : "Add your last name."; }],
      ["f-email", "e-email", function (v) { return !v.trim() ? "Add your email." : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) || "That email looks off. Check for a missing @ or dot."; }],
      ["f-phone", "e-phone", function (v) { return v.replace(/\D/g, "").length >= 10 || "Add a 10-digit phone number so we can confirm your spot."; }],
      ["f-class", "e-class", function (v) { return v ? true : "Pick a class, or choose “Not sure yet”."; }],
      ["f-gender", "e-gender", function (v) { return v ? true : "Pick an option. “Prefer not to say” is fine."; }],
      ["f-sms", "e-sms", function () { return !smsRequired || byId("f-sms").checked || "Check this box so we can text you to confirm your class."; }]
    ];
    var check = function (r) {
      var el = byId(r[0]), res = r[2](el.value), field = el.closest(".field");
      field.classList.toggle("has-error", res !== true);
      byId(r[1]).textContent = res === true ? "" : res;
      el.setAttribute("aria-invalid", String(res !== true));
      return res === true;
    };
    rules.forEach(function (r) {
      byId(r[0]).addEventListener(r[0] === "f-sms" || r[0].indexOf("class") > -1 || r[0] === "f-gender" ? "change" : "blur", function () {
        if (byId(r[1]).textContent || byId(r[0]).value) check(r);
      });
    });

    var showDone = function (slotText) {
      var done = document.querySelector("[data-form-done]");
      done.querySelector("[data-done-text]").textContent =
        "Thanks, " + byId("f-first").value.trim() + ". " + (consultWith
          ? "We'll call or text " + byId("f-phone").value.trim() + " to set up your consultation with " + consultWith.split(" ")[0] + "."
          : "A coach will call or text " + byId("f-phone").value.trim() + " to confirm " + slotText + ". Get here 10 minutes early and bring water.");
      form.classList.add("is-sent");
      done.focus();
    };
    var btnLabel = submitBtn.innerHTML;
    var showFailed = function () {
      submitBtn.innerHTML = btnLabel;
      submitBtn.disabled = false;
      submitBtn.removeAttribute("aria-busy");
      status.textContent = "We couldn't confirm that it went through. Please call or text 407-993-7000 and we'll book you in.";
      status.classList.add("is-error");
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var bad = rules.filter(function (r) { return !check(r); });
      if (bad.length) { byId(bad[0][0]).focus(); return; }
      var viaRelay = HF.signup.relayHosts.test(location.hostname);
      if (!viaRelay && !HF.signup.apiKey) { showFailed(); return; } // no key here: never show a false "thanks"

      // ClubReady has no class or time fields, so the pick travels in the message.
      var cls = selClass.value === "any" ? "Not sure yet" : HF.classes[selClass.value].name;
      var slotText = "any time that works";
      if (selSlot.value) {
        var pick = selSlot.value.split("|");
        slotText = DAYS_LONG[+pick[0]] + " " + clock12(pick[1]).text;
        var row = (HF.schedule[pick[0]] || []).filter(function (x) { return x[0] === pick[1]; })[0];
        if (selClass.value === "any" && row) cls = HF.classes[row[1]].name; // "Not sure yet" + a time → that time's class
      }
      var parts = consultWith ? ["Consultation request", "Coach: " + consultWith, "Class: " + cls, "When: " + slotText] : ["Free class request", "Class: " + cls, "When: " + slotText];
      if (byId("f-note").value.trim()) parts.push("Notes: " + byId("f-note").value.trim());
      form.elements.message.value = parts.join(" | ");
      form.elements.APIKey.value = viaRelay ? "" : HF.signup.apiKey;
      form.elements.emailok.value = "1";
      submitBtn.disabled = true;
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span>Sending\u2026';
      status.classList.remove("is-error");
      status.textContent = "Sending…";

      var fields = new URLSearchParams(new FormData(form));
      var trapped = !!(fields.get("company") || "").trim(); // spam trap filled in: a bot
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 20000);
      var sent;
      if (viaRelay) {
        // Live site: our own server function adds the key and checks ClubReady's answer.
        fields.delete("APIKey");
        sent = fetch(HF.signup.relay, {
          method: "POST", body: fields, cache: "no-store", signal: ctrl ? ctrl.signal : undefined
        }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.ok) throw new Error("not sent");
        }); });
      } else if (trapped) {
        sent = Promise.resolve();
      } else {
        // Local preview: straight to ClubReady. The reply is on another site, so we can't read it:
        // a reply of any kind = sent.
        fields.delete("company");
        sent = fetch(HF.signup.action + "?" + fields.toString(), {
          method: "GET", mode: "no-cors", credentials: "omit", cache: "no-store",
          referrerPolicy: "origin", signal: ctrl ? ctrl.signal : undefined
        });
      }
      sent.then(function () {
        clearTimeout(timer);
        status.textContent = "";
        showDone(selSlot.value ? cls + " on " + slotText : "a time for your free class");
      }, function () {
        clearTimeout(timer);
        showFailed();
      });
    });
  }

  /* ---------- Map embed (only filled here if a page wasn't baked) ---------- */
  document.querySelectorAll("[data-map]:empty").forEach(function (el) { el.innerHTML = B.map(); });

  /* ---------- Phone booking bar: appears after the first screen, hides near the footer ---------- */
  if (page !== "visit" && page !== "thanks" && "IntersectionObserver" in window) {
    var bar = document.createElement("div");
    bar.className = "mobile-cta";
    bar.innerHTML = '<a class="btn" href="visit.html#trial">Book a free class ' + icon.arrow + '</a>' +
      '<a class="icon-btn" href="tel:' + HF.gym.tel + '" aria-label="Call ' + HF.gym.phone + '">' + icon.phone + "</a>";
    document.body.appendChild(bar);
    var pastTop = false, nearEnd = false;
    var syncBar = function () { bar.classList.toggle("is-shown", pastTop && !nearEnd); };
    window.addEventListener("scroll", function () { pastTop = window.scrollY > window.innerHeight * 0.7; syncBar(); }, { passive: true });
    var ends = new Map();
    var endObs = new IntersectionObserver(function (en) {
      en.forEach(function (x) { ends.set(x.target, x.isIntersecting); });
      nearEnd = Array.from(ends.values()).some(Boolean);
      syncBar();
    });
    document.querySelectorAll(".site-footer, .cta").forEach(function (el) { endObs.observe(el); });
  }

  /* ---------- Reveal on scroll (content stays visible without JS) ---------- */
  if (!reduceMotion && "IntersectionObserver" in window) {
    document.documentElement.classList.add("will-reveal");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px" });
    document.querySelectorAll("[data-reveal]").forEach(function (el) { io.observe(el); });
  }
})();
