/**
 * Tofino Boardriders Club: sign-up backend (Google Apps Script)
 *
 * This script lives inside a Google Sheet. It
 *   - saves sign-ups and newsletter subscribers into tabs of that sheet,
 *   - lets people unsubscribe from the newsletter,
 *   - gives the website its meet details and results, read from the "Meet" and "Results" tabs.
 *
 * SETUP (about 10 minutes, free):
 *   1. Go to sheets.google.com and create a blank sheet. Name it "Boardriders".
 *   2. In the sheet, open Extensions > Apps Script. Delete the sample code and paste in this whole file. Save.
 *   3. In the toolbar, choose the function "setup" and click Run. Approve the permissions.
 *      (Google warns "app isn't verified". This is your own script. Click Advanced, then "Go to ... (unsafe)".)
 *      This creates the tabs: Meet, Results, Sign-ups, Newsletter.
 *   4. Click Deploy > New deployment. Click the gear, choose "Web app".
 *        Execute as: Me
 *        Who has access: Anyone
 *      Click Deploy and copy the Web app URL (it starts with https://script.google.com/macros/s/).
 *   5. Paste that URL into index.html where it says PASTE_YOUR_APPS_SCRIPT_URL_HERE.
 *
 * RUNNING THE CLUB
 *   - Next meet: edit the "Value" column on the Meet tab. Set signup_open to "no" to close online sign-up.
 *   - Results: add rows to the Results tab (Meet, Date, Beach, Division, Place, Name). Dates as 2026-12-12.
 *   - Sign-ups arrive on the Sign-ups tab. If someone cancels, their row is marked "Cancelled" in the Status column
 *     (the row stays, so you keep the record). Skip those rows when you build heats.
 *   - Newsletter people arrive on the Newsletter tab.
 *   - If you change this code later, use Deploy > Manage deployments > Edit > New version > Deploy.
 *
 * Only the Meet and Results tabs are ever sent to the website. Sign-ups and the newsletter list stay private.
 */

var SHEET = { MEET: "Meet", RESULTS: "Results", SIGNUPS: "Sign-ups", NEWS: "Newsletter" };
var HEADERS = {
  "Meet": ["Setting", "Value"],
  "Results": ["Meet", "Date", "Beach", "Division", "Place", "Name"],
  "Sign-ups": ["Received", "Meet", "Name", "Division", "Email", "Phone", "Emergency contact", "Emergency phone", "Notes", "Status", "Cancelled on"],
  "Newsletter": ["Received", "Name", "Email", "Consent wording", "Status", "Unsubscribed on"]
};
var MAX_LEN = 500;

/* ---------- one-time setup ---------- */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var h = HEADERS[name];
    // Always refresh the header row, so re-running setup after an update adds any new columns.
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight("bold");
    sh.setFrozenRows(1);
    // Plain text everywhere, so dates, phone numbers and "=" never get reinterpreted.
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat("@");
  });

  var meet = ss.getSheetByName(SHEET.MEET);
  if (meet.getLastRow() === 1) {
    meet.getRange(2, 1, 6, 2).setValues([
      ["title", "Club meet"],
      ["date", ""],
      ["time", "9:00 am"],
      ["beach", "Beach to be announced"],
      ["note", "The beach is posted on Instagram at first light on meet day."],
      ["signup_open", "yes"]
    ]);
    meet.setColumnWidth(1, 120); meet.setColumnWidth(2, 460);
  }

  var res = ss.getSheetByName(SHEET.RESULTS);
  if (res.getLastRow() === 1) {
    var meetName = "October meet", date = "2026-10-18", beach = "North Chesterman";
    var data = {
      "Open Men": ["Shea", "Harrison", "Kai", "Aaron", "Cole"],
      "Open Women": ["Jasmine", "Aqua", "Jade", "Ella", "Savannah", "Snow"],
      "Masters Women": ["Joey", "Sarah", "Laura", "Carley"],
      "U18 Boys": ["Shea", "Mica", "Dusty", "Eddie", "Jules"],
      "U18 Girls": ["Snow", "Ella", "Savannah", "Jade", "Bryna"]
    };
    var rows = [];
    Object.keys(data).forEach(function (div) {
      data[div].forEach(function (n, i) { rows.push([meetName, date, beach, div, String(i + 1), n]); });
    });
    res.getRange(2, 1, rows.length, 6).setValues(rows);
  }

  var sheet1 = ss.getSheetByName("Sheet1");
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) ss.deleteSheet(sheet1);
  ss.getSheets().forEach(function (s) { s.autoResizeColumns(1, s.getLastColumn()); });
  Logger.log("Setup finished. Now deploy as a Web app (see the steps at the top of this file).");
}

/* ---------- helpers ---------- */
function sheet_(name) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('Missing tab "' + name + '". Run setup() once.');
  return sh;
}
function stamp_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm"); }
function text_(v) {
  var s = String(v == null ? "" : v).trim().slice(0, MAX_LEN);
  if (/^[=@]/.test(s)) s = " " + s;
  return s;
}
function cell_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");
  return String(v == null ? "" : v).trim();
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function validEmail_(s) { return s.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }
function digits_(s) { return String(s || "").replace(/\D/g, "").length; }

/* ---------- website reads meet details and results ---------- */
function doGet() {
  try {
    return json_({ ok: true, meet: readMeet_(), results: readResults_() });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function readMeet_() {
  var rows = sheet_(SHEET.MEET).getDataRange().getValues().slice(1), m = {};
  rows.forEach(function (r) { var k = cell_(r[0]).toLowerCase(); if (k) m[k] = cell_(r[1]); });
  return {
    title: m.title || "", date: m.date || "", time: m.time || "", beach: m.beach || "", note: m.note || "",
    signupOpen: !/^(no|n|false|closed|0)$/i.test(m.signup_open || "yes")
  };
}

function readResults_() {
  var rows = sheet_(SHEET.RESULTS).getDataRange().getValues().slice(1);
  var meets = [], idx = {};
  rows.forEach(function (r) {
    var title = cell_(r[0]), date = cell_(r[1]), beach = cell_(r[2]), div = cell_(r[3]);
    var place = parseInt(cell_(r[4]), 10), name = cell_(r[5]);
    if (!div || !name) return;
    var key = date + "|" + title;
    if (!idx[key]) { idx[key] = { title: title || "Club meet", dateISO: date, beach: beach, divisions: [], byName: {} }; meets.push(idx[key]); }
    var m = idx[key];
    if (!m.beach && beach) m.beach = beach;
    var d = m.byName[div];
    if (!d) { d = { name: div, rows: [] }; m.byName[div] = d; m.divisions.push(d); }
    d.rows.push({ p: isNaN(place) ? 999 : place, n: name });
  });
  return meets.map(function (m) {
    return {
      title: m.title, dateISO: m.dateISO, beach: m.beach,
      divisions: m.divisions.map(function (d) {
        d.rows.sort(function (a, b) { return a.p - b.p; });
        return { name: d.name, places: d.rows.map(function (x) { return x.n; }) };
      })
    };
  });
}

/* ---------- website sends sign-ups ---------- */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (d.website) return json_({ ok: true }); // hidden field only bots fill in
    lock.waitLock(15000);
    if (d.type === "signup") return json_(signup_(d));
    if (d.type === "cancel") return json_(cancel_(d));
    if (d.type === "newsletter") return json_(newsletter_(d));
    if (d.type === "unsubscribe") return json_(unsubscribe_(d));
    return json_({ ok: false, error: "Unknown request." });
  } catch (err) {
    return json_({ ok: false, error: "Something went wrong. Please try again." });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function signup_(d) {
  var name = text_(d.name), division = text_(d.division), email = text_(d.email).toLowerCase(), phone = text_(d.phone);
  var meet = text_(d.meet), ecName = text_(d.ecName), ecPhone = text_(d.ecPhone), notes = text_(d.notes);
  if (name.length < 2) return { ok: false, error: "Enter the rider's full name." };
  if (!division || division.length > 40) return { ok: false, error: "Choose a division." };
  if (!validEmail_(email)) return { ok: false, error: "Enter an email address that works." };
  if (digits_(phone) < 7) return { ok: false, error: "Enter a phone number." };
  if (ecName.length < 2 || digits_(ecPhone) < 7) return { ok: false, error: "Enter an emergency contact name and phone number." };

  var sh = sheet_(SHEET.SIGNUPS), last = sh.getLastRow();
  if (last > 1) {
    var start = Math.max(2, last - 499);
    var rows = sh.getRange(start, 1, last - start + 1, 10).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][1]) === meet && String(rows[i][2]).toLowerCase() === name.toLowerCase() && String(rows[i][4]).toLowerCase() === email && String(rows[i][9]) !== "Cancelled") {
        return { ok: true, duplicate: true };
      }
    }
  }
  sh.appendRow([stamp_(), meet, name, division, email, phone, ecName, ecPhone, notes]);
  return { ok: true };
}

function cancel_(d) {
  var name = text_(d.name), email = text_(d.email).toLowerCase(), meet = text_(d.meet);
  if (name.length < 2) return { ok: false, error: "Enter the rider's name exactly as you signed up." };
  if (!validEmail_(email)) return { ok: false, error: "Enter the email address you signed up with." };
  var sh = sheet_(SHEET.SIGNUPS), last = sh.getLastRow(), found = 0;
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, 10).getValues(), when = stamp_();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][1]) === meet && String(rows[i][2]).toLowerCase() === name.toLowerCase() &&
          String(rows[i][4]).toLowerCase() === email && String(rows[i][9]) !== "Cancelled") {
        sh.getRange(i + 2, 10, 1, 2).setValues([["Cancelled", when]]);
        found++;
      }
    }
  }
  if (!found) return { ok: false, error: "We could not find a sign-up with that name and email for this meet. Check the spelling, or message the club on Instagram." };
  return { ok: true };
}

function newsletter_(d) {
  var name = text_(d.name), email = text_(d.email).toLowerCase(), consent = text_(d.consentText);
  if (!validEmail_(email)) return { ok: false, error: "Enter an email address that works." };
  if (!d.consent) return { ok: false, error: "Tick the box to agree to get emails from the club." };
  var sh = sheet_(SHEET.NEWS), last = sh.getLastRow();
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, 5).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][2]).toLowerCase() === email && String(rows[i][4]) !== "Unsubscribed") return { ok: true, duplicate: true };
    }
  }
  sh.appendRow([stamp_(), name, email, consent, "", ""]);
  return { ok: true };
}

function unsubscribe_(d) {
  var email = text_(d.email).toLowerCase();
  if (!validEmail_(email)) return { ok: false, error: "Enter the email address you subscribed with." };
  var sh = sheet_(SHEET.NEWS), last = sh.getLastRow();
  if (last > 1) {
    var rows = sh.getRange(2, 1, last - 1, 5).getValues(), when = stamp_();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][2]).toLowerCase() === email && String(rows[i][4]) !== "Unsubscribed") {
        sh.getRange(i + 2, 5, 1, 2).setValues([["Unsubscribed", when]]);
      }
    }
  }
  return { ok: true }; // same answer whether or not the address was on the list
}
