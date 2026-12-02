/* Tofino Boardriders Club: shared script for every page. Edit the CONFIG block below. */
(function () {
  "use strict";

  /* ---------- the few things to edit ---------- */
  var CONFIG = {
    // The Web app URL from Google Apps Script (see Code.gs for the steps).
    endpoint: "https://script.google.com/macros/s/AKfycbzAkq5uPup8Z5TqHWFrdz2KxmgqjgiqG7H-D3yvrS87X45WgkcLJEKRJbgx2DNTbzud/exec",
    divisions: ["Open Men", "Open Women", "Masters Men", "Masters Women", "U18 Boys", "U18 Girls", "U14 Boys", "U14 Girls"],
    // Shown until the Google Sheet answers, and if it can't be reached. After setup, the sheet is the source of truth.
    meet: { title: "December meet", date: "", time: "9:00 am", beach: "Beach to be announced", note: "The beach is posted on Instagram at first light on meet day.", signupOpen: true },
    liveEverySeconds: 12,   // how often the Live page checks for new scores during a heat
    idleEverySeconds: 45    // how often when no heat is live
  };

  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function val(id) { return $(id).value.trim(); }
  function digits(s) { return s.replace(/\D/g, "").length; }
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function fmtDate(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T12:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  }
  function shortDate(iso) {
    var d = new Date(iso + "T12:00:00");
    return isNaN(d) ? iso : d.toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" });
  }
  function endpointReady() { return /^https:\/\/script\.google\.com\//.test(CONFIG.endpoint); }
  function score(n) { return typeof n === "number" && isFinite(n) ? n.toFixed(2) : "—"; }

  var meet = Object.assign({}, CONFIG.meet);
  function meetLabel() { return (meet.title || "Club meet") + (meet.date ? " · " + fmtDate(meet.date) : ""); }

  /* ---------- next meet (sign-up page) ---------- */
  function renderMeet() {
    if (!$("evTitle")) return;
    $("evTitle").textContent = meet.title || "Club meet";
    $("evDate").textContent = meet.date ? fmtDate(meet.date) : "Date to be announced";
    $("evBeach").textContent = meet.beach || "Beach to be announced";
    $("evTime").textContent = meet.time || "9:00 am";
    $("evNote").textContent = meet.note || "";
    $("evNote").hidden = !meet.note;
    var done = !$("signupDone").hidden;
    $("signupOpen").hidden = !meet.signupOpen || done;
    $("signupClosed").hidden = !!meet.signupOpen || done;
  }

  /* ---------- helpers shared by Live and Results ---------- */
  function getJSON(query) {
    var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 12000);
    return fetch(CONFIG.endpoint + (query ? "?" + query : ""), { signal: ctl.signal })
      .then(function (r) { return r.json(); })
      .then(function (d) { clearTimeout(t); if (!d || !d.ok) throw new Error((d && d.error) || "bad"); return d; })
      .catch(function (e) { clearTimeout(t); throw e; });
  }
  // The last answer is kept for this browser tab, so a page can show something the moment it opens while the fresh data loads.
  function memGet(k) { try { return JSON.parse(sessionStorage.getItem("tbc:" + k) || "null"); } catch (e) { return null; } }
  function memSet(k, v) { try { sessionStorage.setItem("tbc:" + k, JSON.stringify(v)); } catch (e) {} }
  // The Live tab in the menu only shows while a heat is live (the Live page itself still opens if someone goes straight to it).
  (function liveTab() {
    var links = [].slice.call(document.querySelectorAll('a[href="live.html"]')).filter(function (a) { return !a.getAttribute("aria-current"); });
    if (!links.length) return;
    function show(on) { links.forEach(function (a) { a.hidden = !on; }); }
    show(!!memGet("islive"));
    if (!endpointReady()) return;
    function check() {
      if (document.hidden) return;
      getJSON("view=islive").then(function (d) { memSet("islive", !!d.live); show(!!d.live); }).catch(function () {});
    }
    check(); setInterval(check, 30000);
    document.addEventListener("visibilitychange", check);
  })();
  function loadingBox(text) {
    var d = el("div", "loading"); d.setAttribute("role", "status");
    var sp = el("span", "spin"); sp.setAttribute("aria-hidden", "true");
    d.appendChild(sp); d.appendChild(document.createTextNode(text)); return d;
  }
  function showLoading(host, text) { host.textContent = ""; var p = el("section", "panel"); p.appendChild(loadingBox(text)); host.appendChild(p); }
  function showMessage(host, text) { host.textContent = ""; var p = el("section", "panel"); p.appendChild(el("p", "hint", text)); host.appendChild(p); }
  // A row of tabs. items: [{id, label, sub}]. Calls onPick(id).
  function tabRow(items, current, label, onPick, cls) {
    var row = el("div", "pills " + (cls || "")); row.setAttribute("role", "group"); row.setAttribute("aria-label", label);
    items.forEach(function (it) {
      var b = el("button", "pill" + (it.id === current ? " on" : ""));
      b.type = "button"; b.setAttribute("aria-pressed", String(it.id === current));
      b.appendChild(el("span", null, it.label));
      if (it.sub) b.appendChild(el("small", null, it.sub));
      b.addEventListener("click", function () { onPick(it.id); });
      row.appendChild(b);
    });
    return row;
  }

  // One heat as a ranked list. Tap a surfer to see every wave; the two counting waves are highlighted.
  function heatList(heat, openNames) {
    var live = heat.status === "live", placings = heat.status === "placings", ol = el("ol", "surfers");
    heat.surfers.forEach(function (s) {
      var li = el("li", "surfer" + (s.rank === 1 ? " lead" : "")), btn = el("button", "surfer-btn");
      btn.type = "button";
      var open = !!openNames[s.name];
      btn.setAttribute("aria-expanded", String(open));
      btn.appendChild(el("span", "rk", s.rank ? String(s.rank) : "–"));
      var who = el("span", "who"); who.appendChild(el("span", "nm", s.name));
      if (live && s.rank === 1 && s.lead != null && heat.surfers.length > 1) who.appendChild(el("small", "note-lead", "Leads by " + score(s.lead)));
      if (live && s.needed != null) who.appendChild(el("small", "note-need", "Needs " + score(s.needed)));
      btn.appendChild(who);
      if (placings) btn.classList.add("no-expand"); else btn.appendChild(el("strong", "tot", s.waves.length || s.total ? score(s.total) : "—"));
      var panel = el("div", "waves"); panel.hidden = !open;
      if (!s.waves.length) panel.appendChild(el("span", "wave-empty", "No wave scores yet."));
      else s.waves.forEach(function (w, i) {
        var chip = el("span", "wave" + (s.best.indexOf(i) >= 0 ? " best" : ""));
        chip.appendChild(el("small", null, "W" + (i + 1))); chip.appendChild(document.createTextNode(score(w)));
        if (s.j && s.j[i]) { var jl = el("small", "wj", s.j[i].map(function (x) { return x == null ? "–" : score(x); }).join(" · ")); jl.title = "Each judge's score"; chip.appendChild(jl); }
        panel.appendChild(chip);
      });
      btn.addEventListener("click", function () {
        if (placings) return;
        var now = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", String(now)); panel.hidden = !now;
        if (now) openNames[s.name] = true; else delete openNames[s.name];
      });
      li.appendChild(btn); li.appendChild(panel); ol.appendChild(li);
    });
    return ol;
  }
  function badge(heat) {
    if (heat.status === "live") return el("span", "badge live", "Live");
    return null;
  }

  /* ---------- Past results: meet > division > heat ---------- */
  if ($("resultsList")) (function () {
    var host = $("resultsList"), data = null, st = { meet: "", div: "", heat: "" }, open = {};
    // Older meets load one at a time, only when someone opens them.
    function drawLoadingMeet(m) {
      var box = el("section", "panel");
      box.appendChild(el("p", "level", "Meet"));
      box.appendChild(tabRow(data.meets.map(function (x) { return { id: x.dateISO, label: x.title, sub: shortDate(x.dateISO) }; }), st.meet, "Meets",
        function (id) { st.meet = id; st.div = ""; st.heat = ""; draw(); }));
      box.appendChild(el("p", "when", [fmtDate(m.dateISO), m.beach].filter(Boolean).join(" · ")));
      if (m.failed) {
        box.appendChild(el("p", "err", "We could not load this meet."));
        var rb = el("button", "ghost small", "Try again"); rb.type = "button";
        rb.addEventListener("click", function () { m.failed = false; draw(); }); box.appendChild(rb);
      } else {
        box.appendChild(loadingBox("Loading results…"));
        if (!m.loading) {
          m.loading = true;
          getJSON("view=resultsmeet&date=" + m.dateISO).then(function (d) { m.divisions = d.meet.divisions; m.loading = false; if (st.meet === m.dateISO) draw(); })
            .catch(function () { m.loading = false; m.failed = true; if (st.meet === m.dateISO) draw(); });
        }
      }
      host.appendChild(box);
    }
    function draw() {
      host.textContent = "";
      if (!data.meets.length) return showMessage(host, "No results posted yet.");
      var m = null, i;
      for (i = 0; i < data.meets.length; i++) if (data.meets[i].dateISO === st.meet) m = data.meets[i];
      if (!m) { m = data.meets[0]; st.meet = m.dateISO; st.div = ""; st.heat = ""; }
      if (!m.divisions) return drawLoadingMeet(m);
      var d = null;
      for (i = 0; i < m.divisions.length; i++) if (m.divisions[i].name === st.div) d = m.divisions[i];
      if (!d) { d = m.divisions[0]; st.div = d ? d.name : ""; st.heat = ""; }
      var h = null;
      if (d) for (i = 0; i < d.heats.length; i++) if (d.heats[i].heat === st.heat) h = d.heats[i];
      if (!h && d) { h = d.heats[0]; st.heat = h ? h.heat : ""; }

      var box = el("section", "panel");
      box.appendChild(el("p", "level", "Meet"));
      box.appendChild(tabRow(data.meets.map(function (x) { return { id: x.dateISO, label: x.title, sub: shortDate(x.dateISO) }; }), st.meet, "Meets",
        function (id) { st.meet = id; st.div = ""; st.heat = ""; draw(); }));
      box.appendChild(el("p", "when", [fmtDate(m.dateISO), m.beach].filter(Boolean).join(" · ")));
      if (d) {
        box.appendChild(el("p", "level", "Category"));
        box.appendChild(tabRow(m.divisions.map(function (x) { return { id: x.name, label: x.name }; }), st.div, "Categories",
          function (id) { st.div = id; st.heat = ""; draw(); }));
      }
      if (h) {
        box.appendChild(el("p", "level", "Heat"));
        box.appendChild(tabRow(d.heats.map(function (x) { return { id: x.heat, label: x.heat }; }), st.heat, "Heats",
          function (id) { st.heat = id; draw(); }, "heats"));
        var title = el("h3", "heat-title", d.name + " · " + h.heat), b = badge(h); if (b) title.appendChild(b);
        box.appendChild(title);
        box.appendChild(heatList(h, open));
        box.appendChild(el("p", "legend", "Best two waves (highlighted) are added for the heat score."));
      }
      host.appendChild(box);
    }
    if (!endpointReady()) return showMessage(host, "Results are not connected yet.");
    var seen = memGet("results");
    if (seen && seen.meets) { data = seen; draw(); } else showLoading(host, "Loading results…");
    getJSON("view=results").then(function (d) { data = d; memSet("results", d); draw(); })
      .catch(function () { if (!data) showMessage(host, "We could not load the results. Check your connection and try again."); });
  })();

  /* ---------- Live page ---------- */
  if ($("liveList")) (function () {
    var host = $("liveList"), pick = "", data = null, open = {}, timer = 0, first = true, errs = 0;
    function draw() {
      host.textContent = "";
      if (!data.heats.length) return showMessage(host, "No heats yet. Scores appear here as soon as the judges start.");
      if ($("liveTitle")) $("liveTitle").textContent = [data.title, data.date ? shortDate(data.date) : "", data.beach].filter(Boolean).join(" · ");
      if (data.dates.length > 1) {
        var p = el("div", "panel dates");
        p.appendChild(tabRow(data.dates.map(function (x) { return { id: x, label: shortDate(x) }; }), data.date, "Meet dates", function (id) { pick = id; load(); }));
        host.appendChild(p);
      }
      var live = data.heats.filter(function (h) { return h.status === "live"; });
      var rest = data.heats.filter(function (h) { return h.status !== "live"; });
      if (live.length) host.appendChild(el("h2", "section-title", "In the water now"));
      live.forEach(function (h) { host.appendChild(heatCard(h)); });
      if (!live.length) host.appendChild(el("p", "hint idle", "No heat is live right now. Showing the latest results."));
      if (rest.length) {
        host.appendChild(el("h2", "section-title", "Finished heats"));
        // latest rounds first: group by category in the order the sheet lists them
        rest.forEach(function (h) { host.appendChild(heatCard(h)); });
      }
    }
    function heatCard(h) {
      var card = el("section", "panel heatcard" + (h.status === "live" ? " is-live" : ""));
      var t = el("h3", "heat-title", h.division + " · " + h.heat), b = badge(h); if (b) t.appendChild(b);
      card.appendChild(t); card.appendChild(heatList(h, open)); return card;
    }
    function schedule() {
      clearTimeout(timer);
      var live = data && data.heats.some(function (h) { return h.status === "live"; });
      var s = (live ? CONFIG.liveEverySeconds : CONFIG.idleEverySeconds) * (errs ? 2 : 1);
      timer = setTimeout(load, s * 1000);
    }
    function load() {
      clearTimeout(timer);
      if (document.hidden && data) { schedule(); return; }
      getJSON("view=live" + (pick ? "&date=" + pick : "")).then(function (d) {
        errs = 0; data = d; pick = d.date; if (d.heats.length < 40) memSet("live:" + (pick || ""), d); draw(); if ($("liveStamp")) $("liveStamp").textContent = "Updated " + new Date().toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", second: "2-digit" });
      }).catch(function () {
        errs++; if (!data) showMessage(host, "We could not load the scores. Check your connection and try again.");
        else if ($("liveStamp")) $("liveStamp").textContent = "Connection lost. Retrying…";
      }).then(function () { first = false; schedule(); });
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && data) load(); });
    if (!endpointReady()) return showMessage(host, "Live scores are not connected yet.");
    var lastLive = memGet("live:" + (pick || ""));
    if (lastLive && lastLive.heats) { data = lastLive; pick = lastLive.date; draw(); } else showLoading(host, "Loading scores…");
    load();
  })();

  /* ---------- Judges page: log in, pick a heat, type scores ---------- */
  if ($("judgeApp")) (function () {
    var host = $("judgeApp"), code = "", meets = [], pick = { tab: "", div: "", heat: "" }, heat = null;
    var busy = false, editing = null, focusId = "", note = "", noteBad = false, form = null;
    var seat = 0, pollTimer = 0, seatLocked = false;
    try { var sm = /[?&]seat=([1-4])\b/.exec(location.search); if (sm) { seat = parseInt(sm[1], 10); seatLocked = true; } } catch (e) {}
    function seatName() { return seat ? "Judge " + seat + (seat === 1 ? " (head judge)" : "") : "Solo scoring"; }
    function isHead() { return !seat || seat === 1; }
    function setTitle() { try { document.title = (seat ? "Judge " + seat : "Judges") + " · Tofino Boardriders Club"; } catch (e) {} }
    var confirmClose = false, role = "judge", past = [], tool = null, orgNote = "", orgBad = false, orgOpen = false;
    var seatPicked = seatLocked;
    try { code = sessionStorage.getItem("tbcJudgeCode") || ""; if (!seatLocked && code) { var ss = sessionStorage.getItem("tbcJudgeSeat"); if (ss !== null) { seat = parseInt(ss, 10) || 0; seatLocked = seat > 0; seatPicked = true; } } var sp = JSON.parse(sessionStorage.getItem("tbcJudgePick") || "null"); if (sp) pick = sp; } catch (e) {}
    function keep() { try { sessionStorage.setItem("tbcJudgeSeat", String(seat)); } catch (e) {} try { sessionStorage.setItem("tbcJudgeCode", code); sessionStorage.setItem("tbcJudgePick", JSON.stringify(pick)); } catch (e) {} }
    function call(payload) { return send(Object.assign({ code: code }, payload)); }
    var SAVE_ERR = "Not saved. Check your connection and try again.";

    function showLogin(msg) {
      host.textContent = "";
      var p = el("section", "panel"), f = el("form", "stack"); f.noValidate = true;
      p.appendChild(el("h2", null, "Judges"));
      p.appendChild(el("p", "sub", "Choose who you are, then enter the judges' code from the organizer."));
      p.appendChild(el("p", "level", "Log in as"));
      p.appendChild(tabRow([{ id: "1", label: "Judge 1", sub: "head judge" }, { id: "2", label: "Judge 2" }, { id: "3", label: "Judge 3" }, { id: "4", label: "Judge 4" }, { id: "0", label: "Organizer", sub: "tools + solo" }],
        seatPicked ? String(seat) : "", "Log in as", function (id) {
          var typed = ($("j-code") || {}).value || ""; seat = parseInt(id, 10); seatPicked = true; showLogin(""); $("j-code").value = typed; $("j-code").focus();
        }));
      var fld = el("div", "field"), lb = el("label", null, seatPicked && seat === 0 ? "Organizer code" : "Judges' code"); lb.setAttribute("for", "j-code");
      var inp = el("input"); inp.type = "password"; inp.id = "j-code"; inp.autocomplete = "off"; inp.setAttribute("autocapitalize", "off");
      fld.appendChild(lb); fld.appendChild(inp);
      var err = el("p", "err", msg || ""); err.setAttribute("role", "alert");
      var btn = el("button", null, "Log in"); btn.type = "submit";
      f.appendChild(fld); f.appendChild(err); f.appendChild(btn); p.appendChild(f); host.appendChild(p);
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        if (!seatPicked) { err.textContent = "Tap Judge 1, 2, 3, 4 or Organizer first."; return; }
        if (!inp.value) { err.textContent = "Enter the code."; return; }
        btn.disabled = true; btn.textContent = "Checking…";
        login(inp.value, function (m) { err.textContent = m; btn.disabled = false; btn.textContent = "Log in"; });
      });
      inp.focus();
    }
    function login(c, fail) {
      code = c;
      call({ type: "judge_state" }).then(function (d) {
        if (!d || !d.ok) { code = ""; keep(); fail((d && d.error) || "Could not log in."); return; }
        if (seat === 0 && d.role !== "organizer") { code = ""; keep(); fail("That is not the organizer code."); return; }
        applyState(d); seatLocked = seat > 0; keep(); startPolling(); setTitle();
        try { history.replaceState(null, "", seat ? "?seat=" + seat : location.pathname); } catch (e) {}
        draw();
      }).catch(function () { fail("We could not reach the scoring system. Check your connection and try again."); });
    }
    function applyState(d) { meets = d.meets || []; role = d.role || "judge"; past = d.past || []; }
    function logout() {
      code = ""; heat = null; clearInterval(pollTimer); seatPicked = false;
      try { sessionStorage.removeItem("tbcJudgeCode"); sessionStorage.removeItem("tbcJudgeSeat"); } catch (e) {}
      try { history.replaceState(null, "", location.pathname); } catch (e) {} seat = 0; seatLocked = false; setTitle(); showLogin("");
    }

    function findMeet() { for (var i = 0; i < meets.length; i++) if (meets[i].tab === pick.tab) return meets[i]; return null; }
    function patchMeets() { // keep the pickers' status and counts in step with what was just saved; true if they changed
      var m = findMeet(), changed = false; if (!m || !heat) return false;
      m.divisions.forEach(function (d) { if (d.name === heat.division) d.heats.forEach(function (h) {
        if (h.name === heat.heat) { if (h.status !== heat.status || h.surfers !== heat.surfers.length) changed = true; h.status = heat.status; h.surfers = heat.surfers.length; }
      }); });
      return changed;
    }
    function statusLabel(s) { return s === "live" ? "Live" : s === "complete" ? "Finished" : s === "closed" ? "Closed" : ""; }

    function draw() {
      host.textContent = "";
      var bar = el("div", "jbar"), who = el("span", "jwho" + (seat ? " seat" + seat : ""), seatName()), acts = el("span", "jacts");
      var nb = el("button", "ghost small", "New meet"); nb.type = "button"; nb.addEventListener("click", function () { form = { mode: "new" }; draw(); });
      var out = el("button", "ghost small", "Log out"); out.type = "button"; out.addEventListener("click", logout);
      acts.appendChild(nb); acts.appendChild(out); bar.appendChild(who); bar.appendChild(acts); host.appendChild(bar);
      if (form) return drawForm();
      setTitle();
      var sp = el("div", "panel seatbar");
      if (seatLocked) sp.hidden = true;
      sp.appendChild(el("p", "level", "Scoring as"));
      sp.appendChild(tabRow([{ id: "0", label: "Solo" }, { id: "1", label: "Judge 1" }, { id: "2", label: "Judge 2" }, { id: "3", label: "Judge 3" }, { id: "4", label: "Judge 4" }], String(seat), "Judge seat",
        function (id) {
          seat = parseInt(id, 10); heat = null; editing = null; startPolling();
          try { history.replaceState(null, "", seat ? "?seat=" + seat : location.pathname); } catch (e) {}
          seatLocked = false;
          draw();
        }));
      host.appendChild(sp);
      if (!meets.length) {
        var none = el("section", "panel"); none.appendChild(el("p", "hint", "No open meets. Tap New meet to create one."));
        host.appendChild(none);
        if (role === "organizer" && past.length) host.appendChild(pastPanel());
        return;
      }
      var m = findMeet(), i;
      if (!m) { m = meets[0]; pick.tab = m.tab; pick.div = ""; pick.heat = ""; }
      var d = null; for (i = 0; i < m.divisions.length; i++) if (m.divisions[i].name === pick.div) d = m.divisions[i];
      if (!d) { d = m.divisions[0]; pick.div = d.name; pick.heat = ""; }
      var h = null; for (i = 0; i < d.heats.length; i++) if (d.heats[i].name === pick.heat) h = d.heats[i];
      if (!h) { h = d.heats[0]; pick.heat = h.name; }
      keep();

      var box = el("section", "panel");
      if (meets.length > 1) {
        box.appendChild(el("p", "level", "Meet"));
        box.appendChild(tabRow(meets.map(function (x) { return { id: x.tab, label: x.title, sub: shortDate(x.date) }; }), pick.tab, "Meets",
          function (id) { pick.tab = id; pick.div = ""; pick.heat = ""; heat = null; editing = null; draw(); }));
      } else box.appendChild(el("p", "when", [m.title, fmtDate(m.date), m.beach].filter(Boolean).join(" · ")));
      if (meets.length > 1) box.appendChild(el("p", "when", [fmtDate(m.date), m.beach].filter(Boolean).join(" · ")));
      if (m.editable) { var eb = el("button", "ghost small", "Edit meet details"); eb.type = "button"; eb.addEventListener("click", function () { form = { mode: "edit" }; draw(); }); box.appendChild(eb); }
      box.appendChild(el("p", "level", "Category"));
      box.appendChild(tabRow(m.divisions.map(function (x) { return { id: x.name, label: x.name }; }), pick.div,
        "Categories", function (id) { pick.div = id; pick.heat = ""; heat = null; editing = null; draw(); }));
      box.appendChild(el("p", "level", "Heat"));
      box.appendChild(tabRow(d.heats.map(function (x) { return { id: x.name, label: x.name, sub: [x.surfers + " surfers", statusLabel(x.status)].filter(Boolean).join(" · ") }; }), pick.heat,
        "Heats", function (id) { pick.heat = id; heat = null; editing = null; draw(); }, "heats"));
      host.appendChild(box);
      var area = el("div", null); area.id = "jHeat"; host.appendChild(area);
      if (role === "organizer") { host.appendChild(orgTools(m, d, h)); if (past.length) host.appendChild(pastPanel()); }
      if (heat && heat.tab === pick.tab && heat.division === pick.div && heat.heat === pick.heat) renderHeat();
      else loadHeat();
    }

    // Create a new meet (a new tab made from the template) or change this meet's name, date and beach.
    function drawForm() {
      var edit = form.mode === "edit", m = edit ? findMeet() : null;
      var p = el("section", "panel"), f = el("form", "stack"); f.noValidate = true;
      p.appendChild(el("h2", null, edit ? "Edit meet details" : "New meet"));
      p.appendChild(el("p", "sub", edit ? "Changing these updates every heat in this meet." : "This adds a new tab to the sheet with every division and heat ready to fill in."));
      function field(id, label, type, value, ph) {
        var w = el("div", "field"), lb = el("label", null, label); lb.setAttribute("for", id);
        var i = el("input"); i.type = type; i.id = id; i.value = value || ""; i.autocomplete = "off"; if (ph) i.placeholder = ph;
        w.appendChild(lb); w.appendChild(i); f.appendChild(w); return i;
      }
      var fn = field("m-name", "Meet name", "text", m ? m.title : "", "For example: December meet");
      var fd = field("m-date", "Date", "date", m ? m.date : "");
      var fb = field("m-beach", "Beach", "text", m && m.beach !== "Beach to be announced" ? m.beach : "", "For example: Cox");
      var err = el("p", "err", ""); err.setAttribute("role", "alert"); f.appendChild(err);
      var row = el("div", "row"), ok = el("button", null, edit ? "Save changes" : "Create meet"); ok.type = "submit";
      var cn = el("button", "ghost", "Cancel"); cn.type = "button"; cn.addEventListener("click", function () { form = null; draw(); });
      row.appendChild(ok); row.appendChild(cn); f.appendChild(row); p.appendChild(f); host.appendChild(p);
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        if (fn.value.trim().length < 2) { err.textContent = "Enter the meet name."; fn.focus(); return; }
        if (!fd.value) { err.textContent = "Pick the meet date."; fd.focus(); return; }
        ok.disabled = true; cn.disabled = true; ok.textContent = edit ? "Saving…" : "Creating…";
        var payload = { type: edit ? "judge_meetinfo" : "judge_newmeet", name: fn.value, date: fd.value, beach: fb.value };
        if (edit) payload.tab = pick.tab;
        call(payload).then(function (d) {
          if (d && d.auth) return logout();
          if (!d || !d.ok) { err.textContent = (d && d.error) || "That did not save. Try again."; ok.disabled = false; cn.disabled = false; ok.textContent = edit ? "Save changes" : "Create meet"; return; }
          applyState(d); pick.tab = d.tab; pick.div = ""; pick.heat = ""; heat = null; editing = null; form = null; note = ""; draw();
        }).catch(function () { err.textContent = "Not saved. Check your connection and try again."; ok.disabled = false; cn.disabled = false; ok.textContent = edit ? "Save changes" : "Create meet"; });
      });
      fn.focus();
    }

    function loadHeat() {
      var area = $("jHeat"); if (!area) return;
      confirmClose = false;
      area.textContent = ""; var p = el("section", "panel"); p.appendChild(loadingBox("Loading heat…")); area.appendChild(p);
      var want = { tab: pick.tab, division: pick.div, heat: pick.heat };
      call(Object.assign({ type: "judge_heat", seat: seat }, want)).then(function (d) {
        if (want.tab !== pick.tab || want.division !== pick.div || want.heat !== pick.heat) return; // picked something else meanwhile
        if (!d || !d.ok) { if (d && d.auth) return logout(); area.textContent = ""; var q = el("section", "panel"); q.appendChild(el("p", "err", (d && d.error) || "Could not load this heat.")); area.appendChild(q); return; }
        heat = mapPanel(d.heat); heat.rev = d.rev; renderHeat();
      }).catch(function () { area.textContent = ""; var q = el("section", "panel"); q.appendChild(el("p", "err", "We could not load this heat. Check your connection and try again.")); area.appendChild(q); });
    }

    // Panel judging (judge.html?seat=1 to 4): each judge types their own scores; the sheet averages them.
    function mapPanel(h) { if (seat && h && h.surfers) h.surfers.forEach(function (s) { s.waves = s.mine || []; }); return h; }
    function hasScore(s) { return seat ? !!(s.avg && s.avg.some(function (x) { return x != null; })) : s.waves.length > 0; }
    function refreshHeat() { // other judges' scores arrive without the page being reloaded
      if (!seat || !heat || !$("jHeat") || pending || busy || form || document.hidden) return;
      var want = { tab: heat.tab, division: heat.division, heat: heat.heat };
      call(Object.assign({ type: "judge_heat", seat: seat, rev: heat.rev || "" }, want)).then(function (d) {
        if (!d || !d.ok || d.same || pending || !heat || want.heat !== heat.heat || want.division !== heat.division || want.tab !== heat.tab) return;
        heat = mapPanel(d.heat); heat.rev = d.rev; renderHeat();
      }).catch(function () {});
    }
    function refreshAfterSave(tab) { // fetch the new averages, totals and ranks once the last save is done
      var h = pick; if (h.tab !== tab) return;
      call({ type: "judge_heat", seat: seat, tab: pick.tab, division: pick.div, heat: pick.heat }).then(function (d) {
        if (pending || !d || !d.ok) { return; }
        heat = mapPanel(d.heat); heat.rev = d.rev; renderHeat();
      }).catch(function () { loadHeat(); });
    }
    function startPolling() { clearInterval(pollTimer); if (seat) pollTimer = setInterval(refreshHeat, 5000); }

    // Every request goes through one queue, so saves reach the sheet in the order they were made.
    var queue = Promise.resolve(), pending = 0;
    function enqueue(fn) { var p = queue.then(fn, fn); queue = p.catch(function () {}); return p; }
    function stamp() { return "Saved " + new Date().toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", second: "2-digit" }); }
    function r2(n) { return Math.round(n * 100) / 100; }
    // Same scoring as the sheet side (best two waves, ties to the higher best wave), so the screen updates before the save finishes.
    function rescore(h) {
      var live = h.status === "live";
      h.surfers.forEach(function (s) {
        var o = s.waves.map(function (w, i) { return i; }).sort(function (a, b) { return (s.waves[b] - s.waves[a]) || (a - b); });
        s._b1 = o.length ? s.waves[o[0]] : 0; s._b2 = o.length > 1 ? s.waves[o[1]] : 0; s.total = r2(s._b1 + s._b2);
        delete s.lead; delete s.needed;
      });
      var pos = h.surfers.map(function (s, i) { return { s: s, i: i }; }).sort(function (a, b) {
        return ((b.s.waves.length ? 1 : 0) - (a.s.waves.length ? 1 : 0)) || (b.s.total - a.s.total) || (b.s._b1 - a.s._b1) || (b.s._b2 - a.s._b2) || (a.i - b.i);
      });
      var rank = 0, prev = "";
      pos.forEach(function (p, n) {
        if (!p.s.waves.length) { p.s.rank = 0; return; }
        var key = p.s.total + "|" + p.s._b1 + "|" + p.s._b2;
        if (key !== prev) { rank = n + 1; prev = key; }
        p.s.rank = rank;
      });
      var scored = pos.filter(function (p) { return p.s.waves.length; }).map(function (p) { return p.s; });
      if (scored.length) {
        var leader = scored[0], second = scored[1];
        leader.lead = r2(leader.total - (second ? second.total : 0));
        if (live) h.surfers.forEach(function (s) {
          if (s.rank === 1 || !s.waves.length) return;
          var need = r2(leader.total - s._b1 + 0.01); if (need <= 10) s.needed = need;
        });
      }
    }
    // Scores show on screen straight away and save in the background. If a save fails the page reloads from the sheet and says so.
    function saveWaves(s, arr, focus) {
      s.waves = arr; if (seat) { s.mine = arr; } else rescore(heat);
      editing = null; focusId = focus || ""; pending++; note = "Saving…"; noteBad = false; renderHeat();
      var row = s.row, tab = heat.tab;
      enqueue(function () { return call(seat ? { type: "judge_panel", seat: seat, tab: tab, row: row, waves: arr } : { type: "judge_waves", tab: tab, row: row, waves: arr }); }).then(function (d) {
        if (d && d.auth) return logout();
        if (!d || !d.ok) throw new Error((d && d.error) || SAVE_ERR);
        if (seat) { s.avg = d.avg; s.n = d.n; var av = d.avg.filter(function (x) { return x != null; }).sort(function (a, b) { return b - a; }); s.total = r2((av[0] || 0) + (av[1] || 0)); }
        pending--; if (!pending) { note = stamp(); noteBad = false; if ($("jHeat")) { if (seat) { refreshAfterSave(tab); renderHeat(); } else renderHeat(); } }
      }).catch(function (e) {
        pending--; var msg = (e && e.message && e.message !== "Failed to fetch") ? e.message : SAVE_ERR;
        heat = null; loadHeat(); // show what the sheet really holds
        note = "A score did not save: " + msg + " Check it below."; noteBad = true;
      });
    }

    function failSave(e) { // something did not save: show what the sheet really holds and say so
      var msg = (e && e.message && e.message !== "Failed to fetch") ? e.message : SAVE_ERR;
      heat = null; loadHeat(); note = "A change did not save: " + msg + " Check it below."; noteBad = true;
    }
    function done() { pending--; if (!pending) { note = stamp(); noteBad = false; if (heat && $("jHeat")) { if (patchMeets()) draw(); else renderHeat(); } } }
    function send1(payload) {
      return enqueue(function () { return call(Object.assign({ tab: heat ? heat.tab : pick.tab }, payload)); }).then(function (d) {
        if (d && d.auth) { logout(); throw new Error("Logged out."); }
        if (!d || !d.ok) throw new Error((d && d.error) || SAVE_ERR);
        return d;
      });
    }
    function afterLocal() { note = "Saving…"; noteBad = false; editing = null; if (patchMeets()) draw(); else renderHeat(); }

    // Everything below shows on screen first and saves in the background.
    function saveStatus(x, key) {
      heat.status = x; pending++; afterLocal();
      send1({ type: "judge_status", seat: seat, division: heat.division, heat: heat.heat, status: key }).then(done).catch(function (e) { pending--; failSave(e); });
    }
    function addSurfer(raw) {
      var name = raw.replace(/\s+/g, " ").trim().slice(0, 40);
      if (name.length < 2) { note = "Enter the surfer's name."; noteBad = true; focusId = "jAddName"; renderHeat(); return; }
      for (var i = 0; i < heat.surfers.length; i++) if (heat.surfers[i].name.toLowerCase() === name.toLowerCase()) { note = "That name is already in this heat."; noteBad = true; focusId = "jAddName"; renderHeat(); return; }
      var slot = heat.slots && heat.slots.length ? heat.slots.shift() : 0;
      focusId = "jAddName";
      if (!slot) { // no empty row left in the sheet: it adds one, which takes a moment, then the heat reloads
        busy = true; note = "Adding…"; noteBad = false; renderHeat();
        send1({ type: "judge_add", division: heat.division, heat: heat.heat, name: name }).then(function () { busy = false; note = stamp(); heat = null; loadHeat(); })
          .catch(function (e) { busy = false; failSave(e); });
        return;
      }
      var s = { row: slot, name: name, waves: [], mine: [], avg: [], n: [], total: 0, rank: 0 };
      heat.surfers.push(s); heat.surfers.sort(function (a, b) { return a.row - b.row; }); if (!seat) rescore(heat); pending++; afterLocal();
      send1({ type: "judge_add", division: heat.division, heat: heat.heat, name: name, row: slot }).then(function (d) { if (d.row && d.row !== s.row) s.row = d.row; done(); })
        .catch(function (e) { pending--; failSave(e); });
    }
    function saveName(s, raw) {
      var name = raw.replace(/\s+/g, " ").trim().slice(0, 40);
      if (name.length < 2) { note = "Enter the surfer's name."; noteBad = true; focusId = "jn-" + s.row; renderHeat(); return; }
      for (var i = 0; i < heat.surfers.length; i++) if (heat.surfers[i] !== s && heat.surfers[i].name.toLowerCase() === name.toLowerCase()) { note = "That name is already in this heat."; noteBad = true; focusId = "jn-" + s.row; renderHeat(); return; }
      s.name = name; pending++; focusId = ""; afterLocal();
      send1({ type: "judge_name", row: s.row, name: name }).then(done).catch(function (e) { pending--; failSave(e); });
    }
    function removeSurfer(s) {
      heat.surfers.splice(heat.surfers.indexOf(s), 1); if (heat.slots) { heat.slots.push(s.row); heat.slots.sort(function (a, b) { return a - b; }); }
      if (!seat) rescore(heat); pending++; focusId = ""; afterLocal();
      send1({ type: "judge_name", row: s.row, name: "" }).then(done).catch(function (e) { pending--; failSave(e); });
    }

    // Organizer tools: change the layout of the open meet, close it, or reopen a past one.
    function orgDo(payload, label, pickAfter) {
      if (busy) return;
      busy = true; orgNote = label; orgBad = false; tool = null; draw();
      call(payload).then(function (d) {
        if (d && d.auth) return logout();
        if (!d || !d.ok) { orgNote = (d && d.error) || SAVE_ERR; orgBad = true; return; }
        applyState(d); if (d.tab) pick.tab = d.tab;
        pick.div = d.division || ""; pick.heat = d.heat || ""; heat = null; editing = null; orgNote = "Done."; orgBad = false;
        if (pickAfter) pickAfter(d);
      }).catch(function () { orgNote = SAVE_ERR; orgBad = true; })
        .then(function () { busy = false; draw(); });
    }
    function orgTools(m, d, h) {
      var box = el("details", "panel otools"); box.open = orgOpen;
      box.addEventListener("toggle", function () { orgOpen = box.open; });
      box.appendChild(el("summary", null, "Organizer tools"));
      if (orgNote) { var on = el("p", "jnote" + (orgBad ? " bad" : ""), orgNote); on.setAttribute("role", "status"); box.appendChild(on); }
      function group(title, items) {
        box.appendChild(el("p", "level", title));
        var row = el("div", "jrow"); items.forEach(function (b) { row.appendChild(b); }); box.appendChild(row);
      }
      function tb(label, kind, cls) {
        var b = el("button", cls || "ghost small", label); b.type = "button"; b.disabled = busy;
        b.addEventListener("click", function () { tool = (tool && tool.kind === kind) ? null : { kind: kind, confirm: false }; orgOpen = true; draw(); });
        return b;
      }
      function sure(label, kind, onGo) {
        var on = tool && tool.kind === kind, b = el("button", "ghost small danger", on ? "Tap again to " + label.toLowerCase() : label); b.type = "button"; b.disabled = busy;
        b.addEventListener("click", function () { if (!on) { tool = { kind: kind }; orgOpen = true; draw(); } else onGo(); });
        return b;
      }
      group("Division: " + d.name, [tb("Add division", "adddiv"), tb("Rename", "renamediv"), sure("Delete division", "deldiv", function () {
        orgDo({ type: "judge_deldiv", tab: m.tab, division: d.name }, "Deleting…"); })]);
      group("Heat: " + h.name, [tb("Add heat", "addheat"), tb("Rename", "renameheat"), sure("Delete heat", "delheat", function () {
        orgDo({ type: "judge_delheat", tab: m.tab, division: d.name, heat: h.name }, "Deleting…", function () { pick.div = d.name; }); })]);
      if (tool && /^(adddiv|renamediv|addheat|renameheat)$/.test(tool.kind)) {
        var kind = tool.kind, f = el("form", "jrow"); f.noValidate = true;
        var ip = inputBox("jTool", /^rename/.test(kind) ? (kind === "renamediv" ? d.name : h.name) : "", kind === "adddiv" ? "New division name" : kind === "addheat" ? "New heat name" : "New name");
        var go = el("button", "", "Save"); go.type = "submit"; go.disabled = busy;
        var cn = el("button", "ghost", "Cancel"); cn.type = "button"; cn.addEventListener("click", function () { tool = null; draw(); });
        f.appendChild(ip); f.appendChild(go); f.appendChild(cn); box.appendChild(f);
        f.addEventListener("submit", function (e) {
          e.preventDefault();
          var nm = ip.value.trim(); if (!nm) { orgNote = "Enter a name."; orgBad = true; tool = { kind: kind }; draw(); return; }
          var p = { tab: m.tab, newname: nm };
          if (kind === "adddiv") orgDo(Object.assign({ type: "judge_adddiv" }, p), "Adding…");
          if (kind === "renamediv") orgDo(Object.assign({ type: "judge_renamediv", division: d.name }, p), "Saving…", function (r) { pick.heat = h.name; });
          if (kind === "addheat") orgDo(Object.assign({ type: "judge_addheat", division: d.name }, p), "Adding…");
          if (kind === "renameheat") orgDo(Object.assign({ type: "judge_renameheat", division: d.name, heat: h.name }, p), "Saving…");
        });
        focusId = "jTool";
      }
      group("Meet: " + m.title, [sure("Close meet", "closemeet", function () {
        orgDo({ type: "judge_closemeet", tab: m.tab }, "Closing…"); }), tb("Delete meet", "delmeet", "ghost small danger")]);
      if (tool && tool.kind === "delmeet") box.appendChild(deleteForm(m.tab, m.title));
      box.appendChild(el("p", "hint", "Closing a meet saves its results as a snapshot so the website loads faster. Past meets can be reopened to fix a mistake."));
      return box;
    }
    function deleteForm(tab, title) { // deleting a whole meet needs the word DELETE typed
      var f = el("form", "stack"); f.noValidate = true;
      f.appendChild(el("p", "err", "This permanently deletes “" + title + "”, its tab and every score. Type DELETE to confirm."));
      var ip = inputBox("jDelete", "", "Type DELETE"), row = el("div", "jrow");
      var go = el("button", "danger", "Delete meet"); go.type = "submit"; go.disabled = busy;
      var cn = el("button", "ghost", "Cancel"); cn.type = "button"; cn.addEventListener("click", function () { tool = null; orgOpen = true; draw(); });
      row.appendChild(ip); row.appendChild(go); row.appendChild(cn); f.appendChild(row);
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        if (ip.value.trim() !== "DELETE") { orgNote = "Type DELETE exactly to confirm."; orgBad = true; draw(); return; }
        orgDo({ type: "judge_deletemeet", tab: tab, confirm: "DELETE" }, "Deleting…");
      });
      return f;
    }
    function pastPanel() {
      var box = el("section", "panel");
      box.appendChild(el("h3", "heat-title", "Past meets"));
      past.forEach(function (x) {
        var r = el("div", "jrow past");
        r.appendChild(el("span", "jlabel", [x.title, shortDate(x.date)].filter(Boolean).join(" · ")));
        var b = el("button", "ghost small", "Reopen"); b.type = "button"; b.disabled = busy;
        b.addEventListener("click", function () { orgDo({ type: "judge_reopenmeet", tab: x.tab }, "Reopening…"); });
        var db = el("button", "ghost small danger", "Delete"); db.type = "button"; db.disabled = busy;
        db.addEventListener("click", function () { tool = { kind: "delpast", tab: x.tab }; orgOpen = true; draw(); });
        r.appendChild(b); r.appendChild(db); box.appendChild(r);
        if (tool && tool.kind === "delpast" && tool.tab === x.tab) box.appendChild(deleteForm(x.tab, x.title || x.tab));
      });
      return box;
    }

    function parseScore(t) {
      var n = parseFloat(String(t).replace(",", "."));
      if (!isFinite(n) || n < 0 || n > 10) return null;
      return Math.round(n * 100) / 100;
    }
    function bestIdx(w) {
      var o = w.map(function (x, i) { return i; }).sort(function (a, b) { return (w[b] - w[a]) || (a - b); });
      return o.slice(0, 2);
    }
    function btn(label, cls, onClick) { var b = el("button", cls || "", label); b.type = "button"; b.disabled = busy; b.addEventListener("click", onClick); return b; }
    function inputBox(id, value, ph, decimal) {
      var i = el("input", "jinput"); i.type = "text"; i.id = id; i.value = value || ""; i.placeholder = ph || ""; i.autocomplete = "off";
      if (decimal) i.setAttribute("inputmode", "decimal"); i.disabled = busy; return i;
    }
    function onEnter(input, fn) { input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); fn(); } }); }

    function surferCard(s) {
      var c = el("div", "jcard" + (s.rank === 1 ? " lead" : "")), top = el("div", "jtop");
      var rk = el("span", "rk", s.rank ? String(s.rank) : "–"), who = el("div", "who");
      var ro = heat.status === "closed", editName = !ro && editing && editing.kind === "name" && editing.row === s.row;
      if (editName) {
        var ni = inputBox("jn-" + s.row, s.name, "Surfer name"); who.appendChild(ni);
        var go = function () { saveName(s, ni.value); };
        onEnter(ni, go);
        var r = el("div", "jrow");
        r.appendChild(btn("Save name", "", go));
        r.appendChild(btn(editing.confirm ? "Tap again to remove" : "Remove surfer", "ghost danger", function () {
          if (!editing.confirm) { editing.confirm = true; renderHeat(); } else removeSurfer(s);
        }));
        r.appendChild(btn("Cancel", "ghost", function () { editing = null; renderHeat(); }));
        who.appendChild(r);
      } else {
        var nm = ro ? el("span", "nm-btn", s.name) : el("button", "nm-btn", s.name); nm.type = "button"; nm.disabled = busy; nm.title = "Tap to rename or remove";
        if (!ro) nm.addEventListener("click", function () { editing = { kind: "name", row: s.row }; focusId = "jn-" + s.row; renderHeat(); });
        who.appendChild(nm);
        if (heat.status === "live" && s.rank === 1 && s.lead != null && heat.surfers.length > 1) who.appendChild(el("small", "note-lead", "Leads by " + score(s.lead)));
        if (heat.status === "live" && s.needed != null) who.appendChild(el("small", "note-need", "Needs " + score(s.needed)));
      }
      top.appendChild(rk); top.appendChild(who);
      top.appendChild(el("strong", "tot", hasScore(s) ? score(s.total) : "—"));
      c.appendChild(top);

      var best = bestIdx(s.waves), chips = el("div", "jchips");
      s.waves.forEach(function (w, i) {
        var editW = editing && editing.kind === "wave" && editing.row === s.row && editing.i === i;
        var ch = el(ro ? "span" : "button", "jchip" + (best.indexOf(i) >= 0 ? " best" : "") + (editW ? " editing" : "")); ch.type = "button"; ch.disabled = busy;
        ch.appendChild(el("small", null, "W" + (i + 1))); ch.appendChild(document.createTextNode(score(w)));
        if (seat) ch.appendChild(el("small", "cn", s.avg && s.avg[i] != null ? "avg " + score(s.avg[i]) : (s.n && s.n[i] ? s.n[i] + " of " + (heat.min || 3) + " in" : "")));
        if (!ro) ch.addEventListener("click", function () { editing = { kind: "wave", row: s.row, i: i }; focusId = "je-" + s.row; renderHeat(); });
        chips.appendChild(ch);
      });
      c.appendChild(chips);
      if (ro) return c;

      var ed = editing && editing.kind === "wave" && editing.row === s.row ? editing : null;
      var line = el("div", "jrow");
      if (ed) {
        var wi = inputBox("je-" + s.row, String(s.waves[ed.i]), "Score", true);
        var save = function () {
          var n = parseScore(wi.value); if (n === null) { note = "Enter a score from 0 to 10."; noteBad = true; renderHeat(); return; }
          var arr = s.waves.slice(); arr[ed.i] = n; saveWaves(s, arr, "jw-" + s.row);
        };
        onEnter(wi, save);
        line.appendChild(el("span", "jlabel", "Wave " + (ed.i + 1)));
        line.appendChild(wi); line.appendChild(btn("Save", "", save));
        line.appendChild(btn("Delete wave", "ghost danger", function () { var arr = s.waves.slice(); arr.splice(ed.i, 1); saveWaves(s, arr, "jw-" + s.row); }));
        if (seat === 1) line.appendChild(btn("Set for all judges", "ghost small", function () {
          var n = parseScore(wi.value); if (n === null) { note = "Enter a score from 0 to 10."; noteBad = true; renderHeat(); return; }
          pending++; note = "Saving…"; noteBad = false; editing = null; renderHeat();
          send1({ type: "judge_panelset", seat: seat, row: s.row, wave: ed.i + 1, value: n }).then(function () { pending--; refreshAfterSave(heat.tab); })
            .catch(function (e) { pending--; failSave(e); });
        }));
        line.appendChild(btn("Cancel", "ghost", function () { editing = null; renderHeat(); }));
      } else {
        var wn = inputBox("jw-" + s.row, "", s.waves.length >= 15 ? "Max 15 waves" : "Wave " + (s.waves.length + 1) + " score", true);
        if (s.waves.length >= 15) wn.disabled = true;
        var add = function () {
          var n = parseScore(wn.value); if (n === null) { note = "Enter a score from 0 to 10."; noteBad = true; focusId = "jw-" + s.row; renderHeat(); return; }
          saveWaves(s, s.waves.concat([n]), "jw-" + s.row);
        };
        onEnter(wn, add);
        line.appendChild(wn); line.appendChild(btn("Add wave", "", add));
        if (s.waves.length >= 15) line.lastChild.disabled = true;
      }
      c.appendChild(line);
      return c;
    }

    function renderHeat() {
      var area = $("jHeat"); if (!area || !heat) return;
      var typed = {}, act = document.activeElement && document.activeElement.id;
      [].forEach.call(area.querySelectorAll("input"), function (i) { if (i.id && i.value) typed[i.id] = i.value; });
      if (act && !focusId && area.contains(document.activeElement) && /^j(w|e|n)-|^jAddName$/.test(act)) focusId = act;
      area.textContent = "";
      var box = el("section", "panel jheat");
      var t = el("h3", "heat-title", heat.division + " · " + heat.heat);
      var b = badge({ status: heat.status }) || (heat.status === "closed" ? el("span", "badge closed", "Closed") : null); if (b) t.appendChild(b);
      box.appendChild(t);
      if (heat.locked) { box.appendChild(el("p", "hint", "This heat is locked because it only has finishing places. Change it in the sheet.")); area.appendChild(box); return; }

      var closed = heat.status === "closed";
      if (seat) box.appendChild(el("p", "hint", "You are " + seatName() + ". Type your own score for each wave. A wave counts once " + (heat.min || 3) + " judges have scored it, as the average of everyone who has. You only see your own scores."));
      if (!isHead()) {
        box.appendChild(el("p", "jstate", "Heat status: " + (statusLabel(heat.status) || "Not started") + ". Judge 1 starts and finishes the heat."));
      } else if (!closed) {
        var seg = el("div", "seg"); seg.setAttribute("role", "group"); seg.setAttribute("aria-label", "Heat status");
        [["none", "Not started", ""], ["live", "Live", "live"], ["complete", "Finished", "complete"]].forEach(function (x) {
          var sb = el("button", "segbtn" + (heat.status === x[2] ? " on" : ""), x[1]); sb.type = "button"; sb.disabled = busy;
          sb.setAttribute("aria-pressed", String(heat.status === x[2]));
          sb.addEventListener("click", function () { if (heat.status !== x[2]) saveStatus(x[2], x[0]); });
          seg.appendChild(sb);
        });
        box.appendChild(seg);
        box.appendChild(el("p", "hint", "Set the heat to Live when it starts. It then shows on the Live page, and every score you add appears there within seconds."));
      } else box.appendChild(el("p", "hint", "This heat is closed. Scores and names are locked until it is reopened."));
      var st = el("p", "jnote" + (noteBad ? " bad" : ""), note); st.setAttribute("role", "status"); box.appendChild(st);

      if (!heat.surfers.length) box.appendChild(el("p", "hint", "No surfers in this heat yet. Add the first one below."));
      heat.surfers.forEach(function (s) { box.appendChild(surferCard(s)); });

      if (!closed) {
        var addRow = el("div", "jrow jadd"), ai = inputBox("jAddName", "", "Add a surfer (name)");
        var addGo = function () { addSurfer(ai.value); };
        onEnter(ai, addGo); addRow.appendChild(ai); addRow.appendChild(btn("Add surfer", "", addGo)); box.appendChild(addRow);
      }
      var more = el("div", "jrow");
      var cl = !isHead() ? null : closed ? btn("Reopen heat", "", function () { saveStatus("complete", "complete"); })
        : btn(confirmClose ? "Tap again to close heat" : "Close heat", "ghost small", function () {
          if (!confirmClose) { confirmClose = true; renderHeat(); } else { confirmClose = false; saveStatus("closed", "closed"); }
        });
      if (cl) more.appendChild(cl);
      more.appendChild(btn("Reload from sheet", "ghost small", function () { heat = null; note = ""; loadHeat(); }));
      box.appendChild(more);
      area.appendChild(box);
      Object.keys(typed).forEach(function (id) { var t = $(id); if (t && !t.value) t.value = typed[id]; });
      if (focusId) { var f = $(focusId); focusId = ""; if (f) { f.focus(); if (f.select && f.value && !typed[f.id]) f.select(); } }
    }

    if (!endpointReady()) return showMessage(host, "The scoring system is not connected yet.");
    startPolling();
    if (code) { host.textContent = ""; showLoading(host, "Loading…"); login(code, function (m) { showLogin(m); }); }
    else showLogin("");
  })();

  if ($("f-division")) {
    var sel = $("f-division");
    CONFIG.divisions.forEach(function (d) { var o = el("option", null, d); o.value = d; sel.appendChild(o); });
  }
  if ($("setupNote") && !endpointReady()) $("setupNote").hidden = false;
  renderMeet();

  /* ---------- talk to the Google Sheet ---------- */
  async function send(payload) {
    var res = await fetch(CONFIG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    return res.json();
  }
  var NET_ERR = "We could not reach the sign-up system. Check your connection and try again, or message the club on Instagram.";
  var NOT_CONNECTED = "This is not connected yet. Please message the club on Instagram.";

  (async function loadMeet() {
    if (!endpointReady() || !$("evTitle")) return;
    try {
      var d = await getJSON("view=meet");
      if (d.meet) {
        ["title", "time", "beach"].forEach(function (k) { if (typeof d.meet[k] === "string" && d.meet[k]) meet[k] = d.meet[k]; });
        ["date", "note"].forEach(function (k) { if (typeof d.meet[k] === "string") meet[k] = d.meet[k]; });
        if (typeof d.meet.signupOpen === "boolean") meet.signupOpen = d.meet.signupOpen;
      }
    } catch (e) { /* keep the built-in details */ }
    finally { renderMeet(); }
  })();

  /* ---------- sign-up page ---------- */
  if ($("signupForm")) {
    var fail = function (msg, id) { $("signupError").textContent = msg; if (id) $(id).focus(); return false; };

    $("signupForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      $("signupError").textContent = "";
      if (val("f-name").length < 2) return fail("Enter the rider's full name.", "f-name");
      if (!val("f-division")) return fail("Choose a division.", "f-division");
      if (!EMAIL.test(val("f-email"))) return fail("Enter an email address that works, like name@example.com.", "f-email");
      if (val("f-phone") && digits(val("f-phone")) < 7) return fail("That phone number looks too short. Leave it blank or enter the full number.", "f-phone");
      if (!$("f-board").checked) return fail("Confirm that you ride a shortboard and can catch green waves and compete safely.", "f-board");
      if (val("f-ecname").length < 2) return fail("Enter an emergency contact name.", "f-ecname");
      if (digits(val("f-ecphone")) < 7) return fail("Enter an emergency contact phone number.", "f-ecphone");
      if (!endpointReady()) return fail(NOT_CONNECTED);

      var payload = { type: "signup", meet: meetLabel(), name: val("f-name"), division: val("f-division"), email: val("f-email"), phone: val("f-phone"),
        ecName: val("f-ecname"), ecPhone: val("f-ecphone"), notes: val("f-notes"), website: val("f-website") };
      var btn = $("signupBtn"); btn.disabled = true; btn.textContent = "Signing up…";
      try {
        var d = await send(payload);
        if (!d || !d.ok) { $("signupError").textContent = (d && d.error) || "The sign-up did not save. Please try again."; return; }
        var ul = $("doneList"); ul.textContent = "";
        [["Meet", payload.meet], ["Rider", payload.name], ["Division", payload.division]].forEach(function (r) {
          var li = el("li"); li.appendChild(el("strong", null, r[0] + ": ")); li.appendChild(document.createTextNode(r[1])); ul.appendChild(li);
        });
        $("signupOpen").hidden = true; $("signupClosed").hidden = true; $("signupDone").hidden = false; $("signupDone").focus();
      } catch (x) { $("signupError").textContent = NET_ERR; }
      finally { btn.disabled = false; btn.textContent = "Sign up"; }
    });

    $("againBtn").addEventListener("click", function () {
      ["f-name", "f-division", "f-notes"].forEach(function (id) { $(id).value = ""; });
      $("f-board").checked = false;
      $("signupDone").hidden = true; renderMeet(); $("f-name").focus();
    });

    $("cancelForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      var err = $("cancelError"); err.textContent = ""; $("cancelDone").hidden = true;
      var name = val("c-name"), email = val("c-email");
      if (name.length < 2) { err.textContent = "Enter the rider's name exactly as you signed up."; $("c-name").focus(); return; }
      if (!EMAIL.test(email)) { err.textContent = "Enter the email address you signed up with."; $("c-email").focus(); return; }
      if (!endpointReady()) { err.textContent = NOT_CONNECTED; return; }
      var btn = $("cancelBtn"); btn.disabled = true;
      try {
        var d = await send({ type: "cancel", meet: meetLabel(), name: name, email: email });
        if (!d || !d.ok) { err.textContent = (d && d.error) || "Could not cancel. Please try again."; return; }
        $("cancelDone").hidden = false;
        $("cancelDone").textContent = "Cancelled. " + name + " is no longer signed up for " + meetLabel() + ".";
        $("c-name").value = ""; $("c-email").value = "";
      } catch (x) { err.textContent = NET_ERR; }
      finally { btn.disabled = false; }
    });
  }

  /* ---------- newsletter page ---------- */
  if ($("newsForm")) {
    $("newsForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      var err = $("newsError"); err.textContent = "";
      var email = val("n-email");
      if (!EMAIL.test(email)) { err.textContent = "Enter an email address that works, like name@example.com."; $("n-email").focus(); return; }
      if (!$("n-consent").checked) { err.textContent = "Tick the box to agree to get emails from the club."; $("n-consent").focus(); return; }
      if (!endpointReady()) { err.textContent = NOT_CONNECTED; return; }
      var btn = $("newsBtn"); btn.disabled = true; btn.textContent = "Subscribing…";
      try {
        var d = await send({ type: "newsletter", name: val("n-name"), email: email, consent: true, consentText: $("consentText").textContent, website: val("n-website") });
        if (!d || !d.ok) { err.textContent = (d && d.error) || "Could not subscribe. Please try again."; return; }
        $("newsForm").hidden = true; $("newsDone").hidden = false; $("newsDone").textContent = "You are subscribed. We will email " + email + " with club news.";
      } catch (x) { err.textContent = NET_ERR; }
      finally { btn.disabled = false; btn.textContent = "Subscribe"; }
    });

    $("unsubForm").addEventListener("submit", async function (e) {
      e.preventDefault();
      var err = $("unsubError"); err.textContent = ""; $("unsubDone").hidden = true;
      var email = val("u-email");
      if (!EMAIL.test(email)) { err.textContent = "Enter the email address you subscribed with."; $("u-email").focus(); return; }
      if (!endpointReady()) { err.textContent = NOT_CONNECTED; return; }
      var btn = $("unsubBtn"); btn.disabled = true;
      try {
        var d = await send({ type: "unsubscribe", email: email });
        if (!d || !d.ok) { err.textContent = (d && d.error) || "Could not unsubscribe. Please try again."; return; }
        $("unsubDone").hidden = false; $("unsubDone").textContent = "Done. " + email + " will not get any more club emails.";
      } catch (x) { err.textContent = NET_ERR; }
      finally { btn.disabled = false; }
    });
  }
})();
