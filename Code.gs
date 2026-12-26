/**
 * PuVVNL Workshop Distributor — Google Sheets → Supabase PUSH SYNC
 * Runs inside Google (no browser settings needed). Reads the latest tabs of the
 * weekly material sheet and the daily oil sheet and writes them to Supabase.
 *
 * ONE-TIME SETUP
 *   1. Fill the 3 values marked  >>>  below (password of the app admin login).
 *   2. Save (Ctrl+S).
 *   3. Select function  installTrigger  in the toolbar → Run → Authorize → Allow.
 *      This does a FULL sync once and then syncs every 15 minutes automatically.
 */

var CONFIG = {
  SUPABASE_URL: 'https://bprbvdlynhxvxuxdyetm.supabase.co',
  SUPABASE_KEY: 'sb_publishable_USDsMXkiOfJOa-vNLC6pTw_-uFa6yBl',
  EMAIL: 'se.workshop@puvvnl.in',          // >>> app admin login e-mail
  PASSWORD: 'PUT-YOUR-APP-PASSWORD-HERE',  // >>> app admin login password
  MATERIAL_SHEET_ID: '1RgMpYs9T3Co8erwdngf9m83AgWorIWRwRHGY1i4tqaE',  // >>> weekly material sheet
  OIL_SHEET_ID: '125KiABVCKsrK4uQlQCCIxfgF2C689hY9jCAJwr-noig',        // daily oil sheet
  MATERIAL_TABS: 6,   // latest tabs read on each run (every 15 min)
  OIL_TABS: 6,        // latest daily tabs read on each run; older dates are read when a date range is asked from the app
  SYNC_MONTH: '',
  SYNC_TF_COUNTS: false, // TF repaired / DTC counts are entered in the app (true = take them from the oil sheet)     // for syncMonth(): '2026-11' = read all tabs of that month ('' = current month)
};

var DIVS = ['VARANASI', 'PRAYAGRAJ', 'MIRZAPUR', 'AZAMGARH', 'GORAKHPUR', 'BASTI'];

/* ---------------- entry points ---------------- */
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'syncNow') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('syncNow').timeBased().everyMinutes(15).create();
  fullSync();
}
function syncNow() { run_(false); }
function fullSync() { run_(true); }
// read every tab of one month (CONFIG.SYNC_MONTH, or current month)
function syncMonth() { run_(false, CONFIG.SYNC_MONTH || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM')); }

/* ---------------- main ---------------- */
function run_(all, month) {
  var token = login_();
  var materials = get_(token, 'materials?select=id,name');
  var workshops = get_(token, 'workshops?select=id,name,division_id');
  // date range asked from the app (Masters & settings / Dashboard): read those tabs once
  var range = null;
  if (!all && !month) { try { var q = get_(token, 'settings?key=eq.gs_sync_req&select=value'); if (q.length && q[0].value) { var j = JSON.parse(q[0].value); if (j.from && j.to) range = j; } } catch (e) {} }
  var m = syncKind_(token, 'material', CONFIG.MATERIAL_SHEET_ID, all ? 0 : CONFIG.MATERIAL_TABS, materials, workshops, month, range);
  var o = syncKind_(token, 'oil', CONFIG.OIL_SHEET_ID, all ? 0 : CONFIG.OIL_TABS, materials, workshops, month, range);
  var now = new Date().toISOString();
  if (range) post_(token, 'settings?on_conflict=key', [{ key: 'gs_sync_req', value: '' }, { key: 'gs_sync_done', value: JSON.stringify({ from: range.from, to: range.to, at: now, tabs: m.tabs + o.tabs }) }]);
  post_(token, 'settings?on_conflict=key', [
    { key: 'gs_material_last', value: now }, { key: 'gs_oil_last', value: now },
    { key: 'gs_push_info', value: 'Material ' + m.tabs + ' tabs / ' + m.rows + ' rows · Oil ' + o.tabs + ' tabs / ' + o.rows + ' rows' },
  ]);
  Logger.log('Material: ' + JSON.stringify(m) + '\nOil: ' + JSON.stringify(o));
}

function syncKind_(token, kind, sheetId, n, materials, workshops, month, range) {
  var ss = SpreadsheetApp.openById(sheetId);
  var list = ss.getSheets().filter(function (s) { return !s.isSheetHidden(); })
    .map(function (s) { return { s: s, d: dateFromName_(s.getName()) }; });
  if (month) list = list.filter(function (x) { return x.d && String(x.d).slice(0, 7) === month; });
  else if (range) list = list.filter(function (x) { return x.d && x.d >= range.from && x.d <= range.to; })
    .concat(n ? list.filter(function (x) { return x.d; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, n).filter(function (x) { return x.d < range.from || x.d > range.to; }) : []);
  else if (n) list = list.filter(function (x) { return x.d; }).sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, n);
  var res = { tabs: 0, rows: 0, skipped: [] };
  list.forEach(function (x) {
    var R = kind === 'material' ? 140 : 150, C = kind === 'material' ? 52 : 46;
    var v = x.s.getRange(1, 1, Math.min(x.s.getMaxRows(), R), Math.min(x.s.getMaxColumns(), C)).getValues();
    var rows = kind === 'material' ? parseWeekly_(v, x.s.getName(), materials) : parseOil_(v, x.s.getName(), workshops);
    if (kind === 'oil' && rows.length) {
      var cn = parseCounts_(v, rows[0].date, workshops);
      if (CONFIG.SYNC_TF_COUNTS && cn.tf.length) post_(token, 'tf_repairs?on_conflict=date,division_id,workshop_id,kva', cn.tf);
      if (CONFIG.SYNC_TF_COUNTS && cn.dtc.length) post_(token, 'dtc_counts?on_conflict=date,division_id,workshop_id,kva', cn.dtc);
      if (cn.rec.length) post_(token, 'oil_recovery?on_conflict=src_key', cn.rec);
    }
    if (!rows.length) { res.skipped.push(x.s.getName()); return; }
    var table = kind === 'material' ? 'weekly_stock?on_conflict=week_date,division_id,material_id' : 'oil_daily?on_conflict=date,workshop_id';
    for (var i = 0; i < rows.length; i += 500) post_(token, table, rows.slice(i, i + 500));
    res.tabs++; res.rows += rows.length;
  });
  return res;
}

/* ---------------- parsers (same rules as the app) ---------------- */
function num_(v) { var n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
function blank_(v) { return v === '' || v === null || v === undefined; }
function norm_(s) { return String(s || '').toUpperCase().replace(/[“”"']/g, '').replace(/\s+/g, ' ').trim(); }
function iso_(y, m, d) { return y + '-' + ('0' + m).slice(-2) + '-' + ('0' + d).slice(-2); }
function dateFromName_(t) {
  if (t instanceof Date) return Utilities.formatDate(t, 'Asia/Kolkata', 'yyyy-MM-dd');
  var m = String(t || '').match(/(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(\d{2,4})/);
  if (!m) return null;
  var d = +m[1], mo = +m[2], y = +m[3]; if (y < 100) y += 2000;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return iso_(y, mo, d);
}

function parseWeekly_(v, name, materials) {
  var date = dateFromName_(name) || dateFromName_((v[0] || []).join(' ')) || dateFromName_((v[1] || []).join(' '));
  if (!date) return [];
  var hi = -1;
  for (var i = 0; i < v.length; i++) { if (v[i].some(function (c) { return norm_(c) === 'VARANASI'; })) { hi = i; break; } }
  if (hi < 0) return [];
  var hdr = v[hi].map(norm_);
  var nc = hdr.findIndex(function (h) { return h.indexOf('NAME OF MATERIAL') >= 0; }); if (nc < 0) nc = 1;
  var cols = {}; DIVS.forEach(function (d) { var k = hdr.indexOf(d); if (k >= 0) cols[d] = k; });
  var byName = {}; materials.forEach(function (m) { byName[norm_(m.name)] = m.id; });
  var out = [];
  for (var r = hi + 1; r < v.length; r++) {
    var row = v[r];
    if (typeof row[0] !== 'number' || typeof row[nc] !== 'string' || !row[nc]) continue;
    var mid = byName[norm_(row[nc])]; if (!mid) continue;
    Object.keys(cols).forEach(function (d) {
      var w = row[cols[d]], s = row[cols[d] + 1];
      if (blank_(w) && blank_(s)) return;
      out.push({ week_date: date, division_id: d, material_id: mid, workshop_qty: num_(w), store_qty: num_(s) });
    });
  }
  return out;
}

function parseOil_(v, name, workshops) {
  var nameDate = /\d{1,2}\.\d{1,2}\.\d{2,4}/.test(name) ? dateFromName_(name) : null;
  var cell = ((v[0] || []).join(' ').match(/Date\s*([0-9.\/\-]+)/i) || [])[1];
  var date = nameDate || dateFromName_(cell);
  if (!date) return [];
  var byName = {}; workshops.forEach(function (w) { byName[String(w.name).toLowerCase().trim()] = w.id; });
  var r2 = function (x) { return Math.round(x * 1000) / 1000; };
  var out = [];
  v.forEach(function (r) {
    if (typeof r[0] !== 'number' || typeof r[1] !== 'string' || !r[1]) return;
    var wid = byName[r[1].toLowerCase().trim()]; if (!wid) return;
    var ins = [r[2], r[3], r[4], r[6], r[7], r[8], r[10], r[11], r[12], r[13]];
    if (ins.every(blank_)) return;
    var of = num_(r[2]), orc = num_(r[3]), od = num_(r[4]), rw = num_(r[6]), rt = num_(r[7]), rd = num_(r[8]);
    var uf = num_(r[10]), ur = num_(r[11]), ifr = num_(r[12]), irc = num_(r[13]);
    var hasBal = [r[15], r[16], r[17]].some(function (x) { return typeof x === 'number'; });
    var bf = hasBal ? num_(r[15]) : of - uf - ifr, br = hasBal ? num_(r[16]) : orc + rw + rt - ur - irc, bd = hasBal ? num_(r[17]) : od + rd;
    out.push({ date: date, workshop_id: wid, open_fresh: of, open_reclaim: orc, open_dirty: od,
      recd_fresh: r2(bf - (of - uf - ifr)), recd_reclaim_ws: rw, recd_reclaim_tr: rt, recd_dirty: rd,
      used_fresh: uf, used_reclaim: ur, issue_fresh: ifr, issue_reclaim: irc,
      reclaim_adj: r2(br - (orc + rw + rt - ur - irc)), dirty_to_reclaim: r2(od + rd - bd) });
  });
  return out;
}

// TF repaired / damaged received (DTC) per division & KVA, and oil recovered per damaged transformer
function parseCounts_(v, date, workshops) {
  var KV = [10, 16, 25, 63, 100, 160, 250, 400, 630, 1000];
  var out = { tf: [], dtc: [], rec: [] }; var mode = null;
  var wsBy = {}; workshops.forEach(function (w) { wsBy[String(w.name).toLowerCase().trim()] = w; });
  // column holding "Name of Workshop Division" (moves between sheets)
  var nc = -1;
  for (var i = 0; i < v.length && nc < 0; i++) for (var j = 15; j < Math.min(v[i].length, 34); j++) if (/NAME OF WORKSHOP DIVISION/.test(norm_(v[i][j]))) { nc = j; break; }
  // recovery list header
  var H = null;
  for (var i2 = 0; i2 < v.length && !H; i2++) {
    var row = v[i2].map(norm_); var a = row.indexOf('ACTUAL OIL RECEIVED');
    if (a >= 0) { var f = function (re) { for (var k = 0; k < row.length; k++) if (re.test(row[k])) return k; return -1; };
      H = { row: i2, date: f(/DATE OF DTC/), ws: f(/NAME OF WORKSHOP$/), kva: f(/CAPACITY OF TX/), place: f(/PLACE OF DAM/), ss: f(/SUBSTATION/), div: f(/^DIVISION$/), tank: f(/TANK CAPACITY/), act: a, rem: f(/COMMENT|REASON/) }; }
  }
  v.forEach(function (r, i) {
    if (nc >= 0) {
      var t = norm_(r[nc]) + ' ' + norm_(r[nc + 1]);
      if (/TRANSFORMER REPAIRED/.test(t)) mode = 'tf';
      else if (/NO OF DTC/.test(t)) mode = 'dtc';
      else if (/NAME OF WORKSHOP/.test(norm_(r[nc])) && typeof r[nc + 1] === 'number') mode = null;
      var dv = norm_(r[nc]);
      if (mode && DIVS.indexOf(dv) >= 0) KV.forEach(function (k, j) { var c = r[nc + 1 + j]; if (typeof c === 'number') out[mode].push({ date: date, division_id: dv, workshop_id: 0, kva: k, count: Math.round(c) }); });
    }
    if (H && i > H.row && H.ws >= 0 && typeof r[H.act] === 'number' && String(r[H.ws] || '').trim()) {
      var w = wsBy[String(r[H.ws]).toLowerCase().trim()]; var d = norm_(r[H.div]);
      var dd = r[H.date]; var kd = dd instanceof Date ? iso_(dd.getFullYear(), dd.getMonth() + 1, dd.getDate()) : (dateFromName_(String(dd || '')) || date);
      out.rec.push({ date: kd, division_id: DIVS.indexOf(d) >= 0 ? d : (w ? w.division_id : null), workshop_id: w ? w.id : null, kva: Math.round(num_(r[H.kva])) || null,
        place: String(r[H.place] || ''), substation: String(r[H.ss] || ''), tank_l: num_(r[H.tank]), recd_l: num_(r[H.act]), remarks: H.rem >= 0 ? String(r[H.rem] || '') : '', src_key: date + '|' + (i + 1) });
    }
  });
  return out;
}

/* ---------------- Supabase REST ---------------- */
function login_() {
  var r = UrlFetchApp.fetch(CONFIG.SUPABASE_URL + '/auth/v1/token?grant_type=password', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: CONFIG.SUPABASE_KEY },
    payload: JSON.stringify({ email: CONFIG.EMAIL, password: CONFIG.PASSWORD }),
  });
  if (r.getResponseCode() !== 200) throw new Error('Supabase login failed — check EMAIL / PASSWORD in CONFIG: ' + r.getContentText());
  return JSON.parse(r.getContentText()).access_token;
}
function headers_(token) { return { apikey: CONFIG.SUPABASE_KEY, Authorization: 'Bearer ' + token }; }
function get_(token, path) {
  var r = UrlFetchApp.fetch(CONFIG.SUPABASE_URL + '/rest/v1/' + path, { headers: headers_(token), muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Supabase read failed: ' + r.getContentText());
  return JSON.parse(r.getContentText());
}
function post_(token, path, rows) {
  var h = headers_(token); h.Prefer = 'resolution=merge-duplicates,return=minimal';
  var r = UrlFetchApp.fetch(CONFIG.SUPABASE_URL + '/rest/v1/' + path, {
    method: 'post', contentType: 'application/json', headers: h, payload: JSON.stringify(rows), muteHttpExceptions: true,
  });
  if (r.getResponseCode() >= 300) throw new Error('Supabase write failed (' + path + '): ' + r.getContentText());
}
