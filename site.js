/* Tofino Boardriders Club: shared script for every page. Edit the CONFIG block below. */
(function () {
  "use strict";

  /* ---------- the few things to edit ---------- */
  var CONFIG = {
    // Paste the Web app URL from Google Apps Script here (see Code.gs for the steps).
    endpoint: "https://script.google.com/macros/s/AKfycbwE9GdoYtBCYdUBz0urd1dXmit-PEkavRWyLU660XQU6QRsIeztE4OcRjgSjCgDUUm1/exec",
    divisions: ["Open Men", "Open Women", "Masters Men", "Masters Women", "U18 Boys", "U18 Girls", "U14 Boys", "U14 Girls"],
    // Shown until the Google Sheet answers, and if it can't be reached. After setup, the sheet is the source of truth.
    meet: { title: "December meet", date: "", time: "9:00 am", beach: "Beach to be announced", note: "The beach is posted on Instagram at first light on meet day.", signupOpen: true },
    results: []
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
  function endpointReady() { return /^https:\/\/script\.google\.com\//.test(CONFIG.endpoint); }

  var meet = Object.assign({}, CONFIG.meet), results = CONFIG.results.slice();
  var loadingResults = !!$("resultsList") && endpointReady(); // show a spinner until the sheet answers
  function meetLabel() { return (meet.title || "Club meet") + (meet.date ? " · " + fmtDate(meet.date) : ""); }

  /* ---------- render ---------- */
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

  function topTwoIndices(waves) {
    var indexed = (waves || [])
      .map(function (val, idx) { return { val: Number(val), idx: idx }; })
      .filter(function (item) { return Number.isFinite(item.val); });

    indexed.sort(function (a, b) { return b.val - a.val; });

    var topIdx = {};
    indexed.slice(0, 2).forEach(function (item) {
      topIdx[item.idx] = true;
    });
    return topIdx;
  }

  function formatScore(n) {
    return typeof n === "number" && Number.isFinite(n) ? n.toFixed(2) : "—";
  }

function topTwoIndices(waves) {
    var indexed = (waves || [])
      .map(function (val, idx) { return { val: Number(val), idx: idx }; })
      .filter(function (item) { return Number.isFinite(item.val); });

    indexed.sort(function (a, b) { return b.val - a.val; });

    var topIdx = {};
    indexed.slice(0, 2).forEach(function (item) {
      topIdx[item.idx] = true;
    });
    return topIdx;
  }

  function formatScore(n) {
    return typeof n === "number" && Number.isFinite(n) ? n.toFixed(2) : "—";
  }

  function renderSurferList(places) {
    var ol = el("ol", "surfer-list");
    (places || []).forEach(function (entry) {
      var surfer = typeof entry === "string"
        ? { name: entry, score: null, waves: [] }
        : entry;

      var li = el("li", "surfer-item");
      var btn = el("button", "surfer-btn");
      btn.type = "button";
      btn.setAttribute("aria-expanded", "false");

      btn.appendChild(el("span", "surfer-name", surfer.name || "Surfer"));
      btn.appendChild(el("strong", "surfer-score", formatScore(surfer.score)));

      var breakdown = el("div", "wave-breakdown");
      breakdown.hidden = true;

      var waves = Array.isArray(surfer.waves) ? surfer.waves : [];
      if (!waves.length) {
        breakdown.appendChild(el("span", "wave-empty", "No wave scores recorded."));
      } else {
        var bestSet = topTwoIndices(waves);
        waves.forEach(function (w, i) {
          if (w === "" || w === null || w === undefined) return;
          var chip = el("span", "wave-chip" + (bestSet[i] ? " is-best" : ""));
          chip.textContent = "W" + (i + 1) + ": " + formatScore(Number(w));
          breakdown.appendChild(chip);
        });
      }

      btn.addEventListener("click", function () {
        var expanded = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!expanded));
        breakdown.hidden = expanded;
      });

      li.appendChild(btn);
      li.appendChild(breakdown);
      ol.appendChild(li);
    });
    return ol;
  }

  function renderResults() {
    var host = $("resultsList"); if (!host) return;
    host.textContent = "";
    if (loadingResults) {
      var lp = el("section", "panel"), ld = el("div", "loading"); ld.setAttribute("role", "status");
      var sp = el("span", "spin"); sp.setAttribute("aria-hidden", "true");
      ld.appendChild(sp); ld.appendChild(document.createTextNode("Loading results\u2026"));
      lp.appendChild(ld); host.appendChild(lp);
      return;
    }
    results.slice().sort(function (a, b) { return (b.dateISO || "").localeCompare(a.dateISO || ""); }).forEach(function (r) {
      var box = el("section", "panel");
      box.appendChild(el("h2", null, r.title || "Club meet"));
      box.appendChild(el("p", "when", [r.dateISO ? fmtDate(r.dateISO) : "", r.beach || ""].filter(Boolean).join(" · ")));
      var g = el("div", "divgrid");

      (r.divisions || []).forEach(function (d) {
        var c = el("div", "divcard");
        c.appendChild(el("h4", null, d.name));

        var heats = Array.isArray(d.heats) && d.heats.length
          ? d.heats
          : [{ name: "", places: d.places || [] }];

        heats.forEach(function (h) {
          if (h.name) {
            c.appendChild(el("h5", "heat-title", h.name));
          }
          c.appendChild(renderSurferList(h.places));
        });

        g.appendChild(c);
      });

      box.appendChild(g);
      host.appendChild(box);
    });
    if (!results.length) { var ep = el("section", "panel"); ep.appendChild(el("p", "hint", "No results posted yet.")); host.appendChild(ep); }
  }

  if ($("f-division")) {
    var sel = $("f-division");
    CONFIG.divisions.forEach(function (d) { var o = el("option", null, d); o.value = d; sel.appendChild(o); });
  }
  if ($("setupNote") && !endpointReady()) $("setupNote").hidden = false;
  renderMeet(); renderResults();

  /* ---------- talk to the Google Sheet ---------- */
  async function send(payload) {
    var res = await fetch(CONFIG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
    return res.json();
  }
  var NET_ERR = "We could not reach the sign-up system. Check your connection and try again, or message the club on Instagram.";
  var NOT_CONNECTED = "This is not connected yet. Please message the club on Instagram.";

  (async function loadLive() {
    if (!endpointReady() || !($("evTitle") || $("resultsList"))) return;
    try {
      var ctl = new AbortController(), t = setTimeout(function () { ctl.abort(); }, 8000);
      var res = await fetch(CONFIG.endpoint, { signal: ctl.signal });
      clearTimeout(t);
      var d = await res.json();
      if (!d || !d.ok) return;
      if (d.meet) {
        ["title", "time", "beach"].forEach(function (k) { if (typeof d.meet[k] === "string" && d.meet[k]) meet[k] = d.meet[k]; });
        ["date", "note"].forEach(function (k) { if (typeof d.meet[k] === "string") meet[k] = d.meet[k]; });
        if (typeof d.meet.signupOpen === "boolean") meet.signupOpen = d.meet.signupOpen;
      }
      if (Array.isArray(d.results) && d.results.length) results = d.results;
    } catch (e) { /* keep the built-in details */ }
    finally { loadingResults = false; renderMeet(); renderResults(); }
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
