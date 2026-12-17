/* Hardcore Fitness Winter Garden — shared HTML builders
   Pure functions of the data in data.js. Used two ways:
   - in the browser by site.js (live clock, today's schedule, later the Google Sheet)
   - by scripts/bake.mjs, which writes the same HTML into each page file ahead of time,
     so search engines, link previews and visitors without JavaScript get full pages. */
(function (root) {
  "use strict";

  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  var DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WEEK = [1, 2, 3, 4, 5, 6, 0];

  var icon = {
    instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" width="18" height="18"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true"><path d="M3 12h17M13 5l7 7-7 7"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg>'
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- LED seven-segment digits ---------- */
  var SEG = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg", "-": "g", " ": "" };
  var W = 24, H = 40, T = 4.6, G = 0.9;
  function hseg(cx, cy, L) { var h = T / 2; return [[cx - L / 2, cy], [cx - L / 2 + h, cy - h], [cx + L / 2 - h, cy - h], [cx + L / 2, cy], [cx + L / 2 - h, cy + h], [cx - L / 2 + h, cy + h]]; }
  function vseg(cx, cy, L) { var h = T / 2; return [[cx, cy - L / 2], [cx + h, cy - L / 2 + h], [cx + h, cy + L / 2 - h], [cx, cy + L / 2], [cx - h, cy + L / 2 - h], [cx - h, cy - L / 2 + h]]; }
  var HL = W - T - 2 * G, VL = H / 2 - T / 2 - 2 * G;
  var SEGS = {
    a: hseg(W / 2, T / 2, HL), g: hseg(W / 2, H / 2, HL), d: hseg(W / 2, H - T / 2, HL),
    f: vseg(T / 2, H / 4 + T / 4, VL), b: vseg(W - T / 2, H / 4 + T / 4, VL),
    e: vseg(T / 2, (3 * H) / 4 - T / 4, VL), c: vseg(W - T / 2, (3 * H) / 4 - T / 4, VL)
  };
  function poly(pts, dx) { return pts.map(function (p) { return (p[0] + dx).toFixed(2) + "," + p[1].toFixed(2); }).join(" "); }

  // tight: close the empty left half of a "1" (used where unlit segments are hidden)
  function ledSVG(text, tight) {
    var x = 0, out = "";
    String(text).split("").forEach(function (ch) {
      if (ch === ":") {
        out += '<rect class="on" x="' + (x + 1.5) + '" y="11" width="4.6" height="4.6"/><rect class="on" x="' + (x + 1.5) + '" y="25" width="4.6" height="4.6"/>';
        x += 8 + 5;
        return;
      }
      var lit = SEG[ch] !== undefined ? SEG[ch] : "";
      var shift = tight && ch === "1" ? W - T - 2 : 0;
      x -= shift;
      "abcdefg".split("").forEach(function (s) {
        out += '<polygon class="' + (lit.indexOf(s) > -1 ? "on" : "off") + '" points="' + poly(SEGS[s], x) + '"/>';
      });
      x += W + 5;
    });
    x -= 5;
    return '<svg viewBox="-3 -1 ' + (x + 6) + ' 42" aria-hidden="true" focusable="false"><g transform="skewX(-6) translate(4 0)">' + out + "</g></svg>";
  }
  function led(text, suffix, label, cls) {
    return '<span class="led' + (cls ? " " + cls : "") + '">' + ledSVG(text, /led--bare/.test(cls || "")) + (suffix ? '<span class="led-suffix" aria-hidden="true">' + suffix + "</span>" : "") +
      '<span class="sr-only">' + esc(label || text + (suffix ? " " + suffix : "")) + "</span></span>";
  }

  /* ---------- Time and data helpers ---------- */
  function toMins(hhmm) { var p = hhmm.split(":"); return +p[0] * 60 + +p[1]; }
  function clock12(hhmm) {
    var m = toMins(hhmm), h = Math.floor(m / 60), mm = m % 60;
    var h12 = h % 12 || 12;
    return { digits: (h12 < 10 ? " " : "") + h12 + ":" + (mm < 10 ? "0" : "") + mm, ampm: h < 12 ? "AM" : "PM", text: h12 + ":" + (mm < 10 ? "0" : "") + mm + " " + (h < 12 ? "AM" : "PM") };
  }

  function make(HF) {
    function coachName(id) { var c = HF.coaches.filter(function (x) { return x.id === id; })[0]; return c ? c.name : ""; }
    function firstName(id) { return coachName(id).split(" ")[0]; }
    function bookHref(day, s) { return "visit.html?class=" + s[1] + "&day=" + day + "&time=" + s[0] + "#trial"; }
    function initials(name) { return name.split(" ").map(function (w) { return w[0]; }).join(""); }
    function teaches(id) {
      var set = {};
      Object.keys(HF.schedule).forEach(function (d) { HF.schedule[d].forEach(function (s) { if (s[2] === id) set[s[1]] = 1; }); });
      return Object.keys(HF.classes).filter(function (k) { return set[k]; });
    }
    // With a photo, the initials sit underneath it: if the photo can't load, it removes itself
    // and the initials show instead, so a broken link never shows as a broken image.
    // Drive photos the build has saved to the site (photos.js) load from here, in two sizes;
    // a photo added after the last build still loads from Drive.
    function driveId(url) { return (String(url || "").match(/drive\.google\.com\/thumbnail\?id=([\w-]+)/) || [])[1]; }
    function photoTag(c, sizes, lazy) {
      if (!c.photo) return "";
      var local = (root.HF_PHOTOS || {})[driveId(c.photo)];
      var src = !local ? ' src="' + esc(c.photo) + '"'
        : local.length > 1 ? ' src="' + local[0] + '" srcset="' + local[0] + " 480w, " + local[1] + ' 960w" sizes="' + sizes + '"'
        : ' src="' + local[0] + '"';
      return "<img" + src + ' alt=""' + (lazy ? ' loading="lazy"' : "") + ' decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove(\'plate--photo\');this.remove()">';
    }
    function plate(c, i, sizes, eager) {
      var photo = photoTag(c, sizes || "(min-width: 1000px) 30vw, (min-width: 600px) 45vw, 50vw", !eager);
      return '<div class="plate' + (i % 2 ? " plate--red" : "") + (photo ? " plate--photo" : "") + '" aria-hidden="true"><span class="initials">' + initials(c.name) + "</span>" + photo + "</div>";
    }

    /* ---------- Header + footer ---------- */
    var NAV = [
      ["classes", "classes.html", "Classes"],
      ["schedule", "schedule.html", "Schedule"],
      ["coaches", "coaches.html", "Coaches"],
      ["events", "events.html", "Events"],
      ["membership", "membership.html", "Membership"],
      ["visit", "visit.html", "Visit"]
    ];
    function navItems(page, cls) {
      return NAV.map(function (n) {
        var cur = n[0] === page ? ' aria-current="page"' : "";
        return "<li><a" + (cls ? ' class="' + cls + '"' : "") + ' href="' + n[1] + '"' + cur + ">" + n[2] + (cls === "big" ? icon.arrow.replace('aria-hidden="true"', 'aria-hidden="true" width="28" height="28"') : "") + "</a></li>";
      }).join("");
    }
    function header(page) {
      return '<a class="sr-only skip-link" href="#main">Skip to content</a>' +
        '<header class="site-header"><div class="wrap">' +
        '<a class="brand" href="index.html" aria-label="Hardcore Fitness Winter Garden, home"><img class="logo-dark" src="assets/img/logo-panel.webp" alt="" width="200" height="90"><img class="logo-light" src="assets/img/logo-panel-black.webp" alt="" width="200" height="90"><span>Winter<br>Garden</span></a>' +
        '<nav class="nav" aria-label="Main"><ul>' + navItems(page, "") + "</ul></nav>" +
        '<a class="btn btn--small header-cta" href="visit.html#trial">Free class</a>' +
        '<button class="icon-btn menu-btn" type="button" aria-expanded="false" aria-controls="mobile-nav" aria-label="Open menu">' + icon.menu + "</button>" +
        "</div></header>" +
        '<div class="mobile-nav" id="mobile-nav" aria-label="Menu"><ul>' + navItems(page, "big") + "</ul>" +
        '<a class="btn" href="visit.html#trial">Book a free class ' + icon.arrow + "</a>" +
        '<p class="muted">' + esc(HF.gym.street) + ", " + esc(HF.gym.city) + '<br><a href="tel:' + HF.gym.tel + '">' + HF.gym.phone + "</a></p>" + insta("social-link muted") + "</div>";
    }
    function insta(cls) {
      if (!HF.gym.instagram) return "";
      return '<p><a class="' + cls + '" href="' + esc(HF.gym.instagram) + '" rel="noopener" target="_blank">' + icon.instagram + "<span>" + esc(HF.gym.instagramHandle || "Instagram") + '</span><span class="sr-only"> on Instagram (opens in a new tab)</span></a></p>';
    }
    function footer(year) {
      return '<footer class="site-footer"><div class="wrap"><div class="footer-grid">' +
        '<div><img src="assets/img/logo-full.webp" alt="Hardcore Fitness Winter Garden" width="220" height="133" loading="lazy"></div>' +
        "<div><h2>Find us</h2><p>" + esc(HF.gym.street) + "<br>" + esc(HF.gym.city) + '</p><p><a href="tel:' + HF.gym.tel + '">' + HF.gym.phone + "</a></p>" + insta("social-link") + "</div>" +
        "<div><h2>Train</h2><ul>" +
        '<li><a href="classes.html">Classes</a></li><li><a href="schedule.html">Schedule</a></li><li><a href="membership.html">Membership</a></li><li><a href="visit.html#trial">Free first class</a></li></ul></div>' +
        "<div><h2>The gym</h2><ul>" +
        '<li><a href="coaches.html">Coaches</a></li><li><a href="events.html">Events</a></li><li><a href="visit.html">Visit</a></li></ul></div>' +
        "</div>" +
        '<div class="footer-base"><span>&copy; ' + year + " Hardcore Fitness Winter Garden. Hardcore Fitness&reg; is a registered trademark.</span>" +
        '<nav aria-label="Legal"><a href="privacy.html">Privacy Policy</a><a href="terms.html">Terms of Use</a></nav></div>' +
        "</div></footer>";
    }

    /* ---------- Coaches ---------- */
    // Home page: the first 5 coaches only (the skill's content-priority rule); the button links to all.
    function coachStrip() {
      // Coaches with a photo come first, so the home page never leads with blank plates.
      var list = HF.coaches.filter(function (c) { return !c.owner && c.show !== false; });
      list = list.filter(function (c) { return c.photo; }).concat(list.filter(function (c) { return !c.photo; }));
      return list.slice(0, 5).map(function (c, i) {
        return '<a href="coaches.html#' + c.id + '">' + plate(c, i, "(min-width: 1000px) 18vw, (min-width: 600px) 30vw, 50vw") + "<h3>" + esc(c.name) + '</h3><span class="label meta">' + esc(c.role === "Coach" ? "" : c.role + " · ") + esc(teaches(c.id).map(function (k) { return HF.classes[k].name; }).join(" · ")) + "</span></a>";
      }).join("");
    }
    // Bios come from the Sheet as one cell; each line break starts a new paragraph.
    function bioParas(bio) { return String(bio || "").split(/\n+/).map(function (p) { return p.trim(); }).filter(Boolean); }
    function shownCoaches() { return HF.coaches.filter(function (c) { return c.show !== false; }); }
    function chips(t) { return t.length ? '<div class="teaches">' + t.map(function (k) { return '<span class="chip">' + HF.classes[k].name + "</span>"; }).join("") + "</div>" : ""; }
    // The whole card opens the coach's profile. Without JavaScript the link still jumps to the card.
    function coachGrid() {
      return shownCoaches().map(function (c, i) {
        var paras = bioParas(c.bio);
        return '<article class="coach" id="' + c.id + '" data-teaches="' + teaches(c.id).join(" ") + '" data-reveal>' + plate(c, i) +
          '<h3><a class="coach-link" href="coaches.html#' + c.id + '" data-coach-open="' + c.id + '">' + esc(c.name) + '</a></h3>' +
          // Role and classes share one line, so the class takes no extra row.
          '<span class="label role">' + esc(c.role) + teaches(c.id).map(function (k) { return '<span class="role-class"> · ' + esc(HF.classes[k].name) + "</span>"; }).join("") + "</span>" +
          (paras.length ? '<p class="bio-short">' + esc(paras[0]) + "</p>" : '<p class="bio-short" aria-hidden="true"></p>') +
          '<span class="label coach-more" aria-hidden="true">' + (paras.length ? "Read full bio" : "View profile") + icon.arrow + "</span>" +
          "</article>";
      }).join("");
    }
    // The pop-out profile. timesHTML: the coach's next classes, built in site.js (it knows "now").
    function coachProfile(id, timesHTML) {
      var list = shownCoaches(), i = -1;
      list.forEach(function (c, n) { if (c.id === id) i = n; });
      if (i < 0) return "";
      var c = list[i], first = c.name.split(" ")[0], paras = bioParas(c.bio);
      return '<div class="profile-media">' + plate(c, i, "(min-width: 760px) 40vw, 100vw", true) + "</div>" +
        '<div class="profile-body">' +
          '<span class="label role">' + esc(c.role) + "</span>" +
          '<h2 id="profile-h">' + esc(c.name) + "</h2>" +
          chips(teaches(c.id)) +
          '<div class="profile-bio">' + paras.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>" +
          (timesHTML ? '<h3 class="label next-label">Next classes with ' + esc(first) + '</h3><div class="next-times">' + timesHTML + "</div>" : "") +
        "</div>" +
        '<div class="profile-actions"><a class="btn" href="visit.html?coach=' + c.id + '#trial">Request a consultation with ' + esc(first) + " " + icon.arrow + "</a></div>";
    }

    /* ---------- Schedule ----------
       now: { day, mins } in gym time, or null when baking (no "today", nothing past). */
    function dayTabs(selected, today) {
      return WEEK.map(function (d) {
        return '<button type="button" role="tab" data-day="' + d + '" aria-selected="' + (d === selected) + '">' + DAYS[d] + "<small>" + (d === today ? "Today" : HF.schedule[d].length + '<span class="w"> classes</span>') + "</small></button>";
      }).join("");
    }
    function filterButtons(active) {
      return [["all", "All classes"], ["lift", "Lift"], ["fight", "Fight Camp"], ["booty", "Booty Camp"]].map(function (f) {
        return '<button type="button" data-filter="' + f[0] + '" aria-pressed="' + (f[0] === active) + '">' + f[1] + "</button>";
      }).join("");
    }
    // showPast: today's finished classes are folded behind one button so the next class is first
    // (skill rules: content-priority, progressive disclosure).
    function coachLink(id) {
      var c = HF.coaches.filter(function (x) { return x.id === id && x.show !== false; })[0];
      return c ? '<a href="coaches.html#' + c.id + '">' + esc(c.name) + "</a>" : esc(coachName(id));
    }
    function scheduleRows(day, filter, now, next, showPast) {
      var rows = (HF.schedule[day] || []).filter(function (s) { return filter === "all" || s[1] === filter; });
      if (!rows.length) {
        return '<li class="sched-empty">No ' + (filter === "all" ? "" : HF.classes[filter].name + " ") + "classes on " + DAYS_LONG[day] + '. <a href="#" data-clear>Show all classes</a></li>';
      }
      var isToday = !!now && day === now.day;
      var nPast = isToday ? rows.filter(function (s) { return now.mins >= toMins(s[0]) + HF.gym.classMinutes; }).length : 0;
      var head = "";
      if (nPast) {
        head = '<li class="sched-past-toggle"><button type="button" data-toggle-past aria-expanded="' + !!showPast + '">' +
          (showPast ? "Hide" : "Show") + " " + nPast + " finished " + (nPast === 1 ? "class" : "classes") + " from earlier today</button></li>";
        if (nPast === rows.length && !showPast) head += '<li class="sched-empty">That\'s it for today. <a href="#" data-next-day>See the next day\'s classes</a></li>';
      }
      return head + rows.map(function (s) {
        var t = clock12(s[0]);
        var st = toMins(s[0]);
        var past = isToday && now.mins >= st + HF.gym.classMinutes;
        if (past && !showPast) return "";
        var live = isToday && now.mins >= st && !past;
        var isNext = !!next && next.day === day && next.offset === 0 && next.slot[0] === s[0] && !live;
        var status = live ? '<span class="label status">On the floor now</span>' : isNext ? '<span class="label status">Up next</span>' : "";
        var rowCls = (past ? "is-past" : "") + (isNext ? " is-next" : "");
        return "<li" + (rowCls ? ' class="' + rowCls.trim() + '"' : "") + ">" + led(t.digits, t.ampm, t.text) +
          '<span class="cls">' + HF.classes[s[1]].name + "</span>" +
          '<span class="who">' + coachLink(s[2]) + " " + status + "</span>" +
          (past ? '<span class="btn btn--small btn--ghost" aria-disabled="true">Done</span>'
                : '<a class="btn btn--small" href="' + bookHref(day, s) + '">Take it free<span class="sr-only"> — ' + HF.classes[s[1]].name + " " + DAYS_LONG[day] + " " + t.text + "</span> " + icon.arrow + "</a>") +
          "</li>";
      }).join("");
    }

    /* ---------- Events (ymd: "YYYY-MM-DD" in gym time; earlier events are left out) ---------- */
    function events(ymd) {
      var evs = HF.events.filter(function (e) { return e.date >= ymd; });
      return evs.length ? evs.map(function (e) {
        var d = new Date(e.date + "T12:00:00");
        var t = clock12(e.time);
        var dd = (d.getDate() < 10 ? "0" : "") + d.getDate();
        return '<li class="event" data-reveal><div><div class="date"><span class="mon">' + MONTHS[d.getMonth()] + "</span>" + led(dd, "", MONTHS[d.getMonth()] + " " + d.getDate()) + "</div>" +
          '<span class="label dow">' + DAYS_LONG[d.getDay()] + " · " + t.text + "</span></div>" +
          "<div><h3>" + esc(e.title) + "</h3><p>" + esc(e.text) + '</p><div class="meta">' + e.tags.map(function (g) { return '<span class="chip">' + esc(g) + "</span>"; }).join("") + "</div>" +
          '<p class="cal-links"><span class="label">Add to calendar</span><button type="button" class="inline-link" data-ics="' + esc(e.date + "|" + e.time + "|" + e.title) + '">Apple / Outlook</button>' +
          '<a class="inline-link" href="' + esc(googleCal(e)) + '" target="_blank" rel="noopener">Google<span class="sr-only"> Calendar (opens in a new tab)</span></a></p></div>' +
          '<a class="btn btn--small btn--ghost" href="visit.html?event=' + encodeURIComponent(e.title) + '#trial">I\'m in ' + icon.arrow + "</a></li>";
      }).join("") : '<li class="sched-empty events-empty"><strong>Nothing on the board right now.</strong> New events go up on Instagram first, and the front desk always knows what\'s next.' +
          '<span class="actions"><a class="btn btn--small btn--ghost" href="' + HF.gym.instagram + '" rel="noopener" target="_blank">' + icon.instagram + " Follow on Instagram</a>" +
          '<a class="btn btn--small btn--ghost" href="tel:' + HF.gym.tel + '">Call ' + HF.gym.phone + "</a></span></li>";
    }
    // Calendar times are local gym time with the gym's time zone named, so they land right anywhere.
    function calStamp(date, hhmm, addMins) {
      var m = toMins(hhmm) + (addMins || 0), d = new Date(date + "T12:00:00");
      d.setDate(d.getDate() + Math.floor(m / 1440)); m = m % 1440;
      var pad = function (n) { return (n < 10 ? "0" : "") + n; };
      return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + "T" + pad(Math.floor(m / 60)) + pad(m % 60) + "00";
    }
    function googleCal(e) {
      return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(e.title) +
        "&dates=" + calStamp(e.date, e.time) + "/" + calStamp(e.date, e.time, HF.gym.classMinutes) + "&ctz=" + encodeURIComponent(HF.gym.timeZone) +
        "&details=" + encodeURIComponent(e.text || "") + "&location=" + encodeURIComponent(HF.gym.name + ", " + HF.gym.street + ", " + HF.gym.city);
    }
    function icsFile(e) {
      var x = function (v) { return String(v || "").replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n"); };
      return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hardcore Fitness Winter Garden//Events//EN", "BEGIN:VEVENT",
        "UID:" + e.date + "-" + e.time.replace(":", "") + "@hardcorefitnesswg.com",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, ""),
        "DTSTART;TZID=" + HF.gym.timeZone + ":" + calStamp(e.date, e.time),
        "DTEND;TZID=" + HF.gym.timeZone + ":" + calStamp(e.date, e.time, HF.gym.classMinutes),
        "SUMMARY:" + x(e.title), "DESCRIPTION:" + x(e.text), "LOCATION:" + x(HF.gym.name + ", " + HF.gym.street + ", " + HF.gym.city),
        "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    }

    // Home page: the next event, as one line under the hero buttons. Empty when nothing is coming up,
    // so the line disappears instead of showing an empty box.
    // todayYmd: "YYYY-MM-DD" in gym time, or null when baking (then the date is written out).
    function nextEvent(ymd, todayYmd) {
      var e = HF.events.filter(function (x) { return x.date >= ymd; })[0];
      if (!e) return "";
      var d = new Date(e.date + "T12:00:00"), when = DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
      if (todayYmd) {
        var days = Math.round((d - new Date(todayYmd + "T12:00:00")) / 86400000);
        if (days === 0) when = "Today"; else if (days === 1) when = "Tomorrow";
      }
      return '<a href="events.html"><span class="label">Next event</span><span class="ev-title">' + esc(e.title) + '</span><span class="ev-when">' + when + ", " + clock12(e.time).text + "</span>" + icon.arrow + "</a>";
    }
    // The monthly price, said plainly (people look for it first). Empty until the Sheet has a price.
    // after: the closing band already says the first class is free, so it only adds what comes next.
    function priceLine(after) {
      var p = HF.plans.filter(function (x) { return /unlimited/i.test(x.name) && x.price && /\d/.test(x.price); })[0];
      if (!p) return "";
      return after ? "After that, unlimited classes are " + esc(p.price) + " a month." : "Unlimited classes for " + esc(p.price) + " a month. Your first class is free.";
    }
    function coachCount() { return HF.coaches.filter(function (c) { return c.show !== false; }).length; }

    /* ---------- Membership ---------- */
    function plans() {
      return HF.plans.map(function (p) {
        return '<div class="plan' + (p.featured ? " plan--featured" : "") + '" data-reveal><h3>' + esc(p.name) + "</h3><p>" + esc(p.text) + "</p>" +
          '<div class="price">' + (p.price ? esc(p.price) : "Ask us") + "<small>" + esc(p.per) + "</small></div>" +
          '<a class="btn btn--small' + (p.featured ? "" : " btn--ghost") + '" href="visit.html' + (p.price === "Free" || p.featured ? "#trial" : "?plan=" + encodeURIComponent(p.name) + "#trial") + '">' + esc(p.cta) + " " + icon.arrow + "</a></div>";
      }).join("");
    }

    /* ---------- Visit form + map ---------- */
    function classOptions() {
      return '<option value="">Pick a class</option>' + Object.keys(HF.classes).map(function (k) {
        return '<option value="' + k + '">' + HF.classes[k].name + "</option>";
      }).join("") + '<option value="any">Not sure yet</option>';
    }
    function map() {
      // The address card sits under the map, so a blocked or slow map still shows where to go.
      return '<div class="map-fallback"><strong>1401 Beulah Rd</strong><span>Suite 100, Winter Garden, FL 34787</span>' +
        '<a class="btn btn--small btn--ghost" href="https://www.google.com/maps/dir/?api=1&amp;destination=' + encodeURIComponent(HF.gym.mapsQuery) + '" rel="noopener">Get directions</a></div>' +
        '<iframe title="Map to ' + esc(HF.gym.name) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=' + encodeURIComponent(HF.gym.mapsQuery) + '&amp;output=embed"></iframe>';
    }

    return {
      coachName: coachName, firstName: firstName, bookHref: bookHref, teaches: teaches,
      header: header, footer: footer, coachStrip: coachStrip, nextEvent: nextEvent, priceLine: priceLine, coachCount: coachCount, coachGrid: coachGrid, coachProfile: coachProfile,
      dayTabs: dayTabs, filterButtons: filterButtons, scheduleRows: scheduleRows,
      events: events, icsFile: icsFile, plans: plans, classOptions: classOptions, map: map
    };
  }

  root.HFRender = {
    DAYS: DAYS, DAYS_LONG: DAYS_LONG, MONTHS: MONTHS, icon: icon,
    esc: esc, led: led, toMins: toMins, clock12: clock12, make: make
  };
})(typeof window !== "undefined" ? window : globalThis);
