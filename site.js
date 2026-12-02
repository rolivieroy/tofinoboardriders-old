/* Tofino Boardriders Club: shared script for every page. Edit the CONFIG block below. */
(function () {
  "use strict";

  /* ---------- the few things to edit ---------- */
  var CONFIG = {
    // The Web app URL from Google Apps Script (see Code.gs for the steps).
    endpoint: "https://script.google.com/macros/s/AKfycbwE9GdoYtBCYdUBz0urd1dXmit-PEkavRWyLU660XQU6QRsIeztE4OcRjgSjCgDUUm1/exec",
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
    function draw() {
      host.textContent = "";
      if (!data.meets.length) return showMessage(host, "No results posted yet.");
      var m = null, i;
      for (i = 0; i < data.meets.length; i++) if (data.meets[i].dateISO === st.meet) m = data.meets[i];
      if (!m) { m = data.meets[0]; st.meet = m.dateISO; st.div = ""; st.heat = ""; }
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
    showLoading(host, "Loading results…");
    getJSON("view=results").then(function (d) { data = d; draw(); })
      .catch(function () { showMessage(host, "We could not load the results. Check your connection and try again."); });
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
        errs = 0; data = d; pick = d.date; draw(); if ($("liveStamp")) $("liveStamp").textContent = "Updated " + new Date().toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit", second: "2-digit" });
      }).catch(function () {
        errs++; if (!data) showMessage(host, "We could not load the scores. Check your connection and try again.");
        else if ($("liveStamp")) $("liveStamp").textContent = "Connection lost. Retrying…";
      }).then(function () { first = false; schedule(); });
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden && data) load(); });
    if (!endpointReady()) return showMessage(host, "Live scores are not connected yet.");
    showLoading(host, "Loading scores…"); load();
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
