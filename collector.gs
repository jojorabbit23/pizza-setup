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
 *    Manager mode > Checklists > Close-down > Sheet connection, with the same SECRET.
 *
 * Updating this code later: keep your SECRET line, then
 * Deploy > Manage deployments > edit (pencil) > Version: New version > Deploy.
 * The /exec URL stays the same.
 *
 * Each phone's report lands in tabs named Reports, Checklists, Temperatures,
 * Market tally and Dough batches, tagged with the date, the phone and the staff role.
 * Sending the same day again from the same phone replaces that phone's earlier rows
 * for that day, so corrections are safe.
 */
const SECRET = 'change-me';

// Limits keep a broken or hostile request from filling the sheet.
const TABS = ['Checklists', 'Temperatures', 'Market tally', 'Dough batches'];
const ROLES = ['chef', 'foh', 'manager', ''];
const MAX_BYTES = 300000, MAX_ROWS = 400, MAX_COLS = 40, MAX_CELL = 1000;

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return out({ ok: false, error: 'Empty request' });
    if (e.postData.contents.length > MAX_BYTES) return out({ ok: false, error: 'Report too large' });
    const d = JSON.parse(e.postData.contents);
    if (SECRET === 'change-me') return out({ ok: false, error: 'Set SECRET in the Apps Script first' });
    if (!same(String(d.key || ''), SECRET)) return out({ ok: false, error: 'Wrong team key' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) return out({ ok: false, error: 'Missing market date' });
    const role = ROLES.indexOf(d.role || '') >= 0 ? (d.role || '') : '';
    const device = text(d.device || 'Unnamed phone', 40);
    const id = d.date + '|' + device;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      let total = 0;
      TABS.forEach(name => {
        const t = (d.tabs || {})[name];
        if (!t) return;
        const headers = (Array.isArray(t.headers) ? t.headers : []).slice(0, MAX_COLS).map(h => text(h, 80));
        const sh = sheet(ss, name, ['Market date', 'Device', 'Role', 'Report ID'].concat(headers));
        removeOld(sh, d.date, device);
        const rows = (Array.isArray(t.rows) ? t.rows : []).slice(0, MAX_ROWS)
          .filter(Array.isArray).map(r => [d.date, device, role, id].concat(r.slice(0, MAX_COLS).map(cell)));
        if (rows.length) {
          const width = Math.max.apply(null, rows.map(r => r.length));
          const padded = rows.map(r => r.concat(new Array(width - r.length).fill('')));
          sh.getRange(sh.getLastRow() + 1, 1, padded.length, width).setValues(padded);
          total += rows.length;
        }
      });
      const s = d.summary || {};
      const rep = sheet(ss, 'Reports', ['Market date', 'Device', 'Role', 'Report ID', 'Received', 'Sent by', 'Setup', 'Checklist ticks', 'Temperature readings', 'Outside limit', 'Pizzas sold', 'Rows']);
      removeOld(rep, d.date, device);
      rep.appendRow([d.date, device, role, id, new Date(), text(d.sender, 60), text(d.setup, 10), text(s.ticks, 300), num(s.readings), num(s.failed), num(s.sold), total]);
      return out({ ok: true, rows: total });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return out({ ok: false, error: 'Could not read the report' });
  }
}

function doGet() { return out({ ok: true, app: 'Pizza Setup collector', version: 2, keySet: SECRET !== 'change-me' }); }

// Creates the tab, or archives a tab in an older layout so columns never get mixed up.
function sheet(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (sh && sh.getLastColumn() > 0) {
    const have = sh.getRange(1, 1, 1, Math.min(4, sh.getLastColumn())).getDisplayValues()[0];
    if (have[2] !== 'Role') { sh.setName(name + ' (old ' + Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd HHmm') + ')'); sh = null }
  }
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange('A:D').setNumberFormat('@');
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  } else if (sh.getLastColumn() < headers.length) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  }
  return sh;
}

function removeOld(sh, date, device) {
  const n = sh.getLastRow();
  if (n < 2) return;
  const v = sh.getRange(2, 1, n - 1, 2).getDisplayValues();
  for (let i = v.length - 1; i >= 0; i--) if (v[i][0] === date && v[i][1] === device) sh.deleteRow(i + 2);
}

// Compares every character, so response timing does not give away how much of the key was right.
function same(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
function num(v) { const n = Number(v); return isFinite(n) ? n : 0 }
function text(v, max) { return cell(v === null || v === undefined ? '' : String(v).slice(0, max || MAX_CELL)) }
// Stop anything that looks like a formula from running in the sheet.
function cell(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return isFinite(v) ? v : '';
  if (typeof v === 'boolean') return v;
  const s = String(v).slice(0, MAX_CELL);
  return /^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s) ? "'" + s : s;
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
