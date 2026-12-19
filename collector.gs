/**
 * Pizza Setup — end-of-day collector for Google Sheets.
 *
 * Setup (once):
 * 1. Create a new Google Sheet. Open Extensions > Apps Script.
 * 2. Replace everything in Code.gs with this file.
 * 3. Change SECRET below to a long password only your team knows.
 * 4. Deploy > New deployment > type "Web app".
 *    Execute as: Me. Who has access: Anyone. Click Deploy and allow access.
 * 5. Copy the web app URL (ends in /exec) into Pizza Setup:
 *    Checklists > Close-down > Sheet connection, with the same SECRET.
 *
 * Each phone's report lands in tabs named Reports, Checklists, Temperatures,
 * Market tally and Dough batches. Sending the same day again from the same
 * phone replaces that phone's earlier rows for that day, so corrections are safe.
 */
const SECRET = 'change-me';

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (SECRET === 'change-me') return out({ ok: false, error: 'Set SECRET in the Apps Script first' });
    if (d.key !== SECRET) return out({ ok: false, error: 'Wrong team key' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return out({ ok: false, error: 'Missing market date' });
    const device = clean(d.device || 'Unnamed phone');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      let total = 0;
      Object.keys(d.tabs || {}).forEach(name => {
        const t = d.tabs[name];
        const sh = sheet(ss, name, ['Market date', 'Device', 'Report ID'].concat(t.headers || []));
        removeOld(sh, d.date, device);
        const rows = (t.rows || []).map(r => [d.date, device, d.id].concat(r.map(clean)));
        if (rows.length) {
          const width = Math.max.apply(null, rows.map(r => r.length));
          const padded = rows.map(r => r.concat(new Array(width - r.length).fill('')));
          sh.getRange(sh.getLastRow() + 1, 1, padded.length, width).setValues(padded);
          total += rows.length;
        }
      });
      const s = d.summary || {};
      const rep = sheet(ss, 'Reports', ['Market date', 'Device', 'Report ID', 'Received', 'Sent by', 'Setup', 'Checklist ticks', 'Temperature readings', 'Outside limit', 'Pizzas sold', 'Rows']);
      removeOld(rep, d.date, device);
      rep.appendRow([d.date, device, d.id, new Date(), clean(d.sender), clean(d.setup), clean(s.ticks), s.readings || 0, s.failed || 0, s.sold || 0, total]);
      return out({ ok: true, rows: total });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return out({ ok: false, error: String(err) });
  }
}

function doGet() { return out({ ok: true, app: 'Pizza Setup collector', keySet: SECRET !== 'change-me' }); }

function sheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange('A:C').setNumberFormat('@');
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}

function removeOld(sh, date, device) {
  const n = sh.getLastRow();
  if (n < 2) return;
  const v = sh.getRange(2, 1, n - 1, 2).getDisplayValues();
  for (let i = v.length - 1; i >= 0; i--) if (v[i][0] === date && v[i][1] === device) sh.deleteRow(i + 2);
}

// Stop anything that looks like a formula from running in the sheet.
function clean(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  const s = String(v);
  return /^[=+\-@]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" + s : s;
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
