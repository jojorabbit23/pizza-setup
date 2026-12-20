// Pizza Setup — shared layer for every page: staff roles, navigation, online/offline status and small helpers.
// Load it as the first thing inside <body>. Pages read PizzaKit.role() and listen for the 'pizza-role' event.
(function () {
  'use strict';
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v } catch { return d } },
    set(k, v) { try { localStorage.setItem(k, v); return true } catch { return false } },
    del(k) { try { localStorage.removeItem(k) } catch { } }
  };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PAGES = [
    ['guide', 'Pizza%20Setup.html', 'Guide'],
    ['checklists', 'Checklists.html', 'Checklists'],
    ['temperatures', 'Temperatures.html', 'Temperatures'],
    ['allergens', 'Allergens.html', 'Allergens'],
    ['records', 'Records.html', 'Records'],
    ['compliance', 'Compliance.html', 'Compliance']
  ];
  const ROLES = {
    chef: {
      name: 'Chef', tag: 'Kitchen',
      desc: 'Dough, toppings and both ovens. Your paperwork: kitchen checklists, the temperature log and dough batches.',
      pages: ['guide', 'checklists', 'temperatures', 'allergens', 'records']
    },
    foh: {
      name: 'Front of house', tag: 'Counter',
      desc: 'Serving, payments and allergen questions. Your paperwork: counter checklists, plates and boxes, and the sales tally.',
      pages: ['guide', 'checklists', 'allergens', 'records']
    },
    manager: {
      name: 'Manager', tag: 'Shift lead',
      desc: 'Runs the shift. Your paperwork: sign-offs, compliance, market records and sending the day to the team sheet.',
      pages: PAGES.map(p => p[0])
    }
  };
  const file = decodeURIComponent(location.pathname.split('/').pop() || '').toLowerCase();
  const page = (PAGES.find(p => decodeURIComponent(p[1]).toLowerCase() === file) || ['guide'])[0];

  let role = ROLES[store.get('pizza-role', '')] ? store.get('pizza-role') : '';
  const showAll = () => role === 'manager' && store.get('pizza-show-all', '') === '1';
  const can = list => !role || showAll() || String(list || '').split(/\s+/).includes(role);

  // Anything marked data-roles="chef foh" is hidden for other roles.
  const roleStyle = document.createElement('style');
  document.head.appendChild(roleStyle);
  function applyRole() {
    document.documentElement.dataset.role = role || 'none';
    roleStyle.textContent = role && !showAll() ? '[data-roles]:not([data-roles~="' + role + '"]){display:none!important}' : '';
  }
  applyRole();

  // Manager PIN: a light lock so staff don't wander into sign-offs by accident. Data stays on this phone either way.
  async function hash(pin) {
    const salt = store.get('pizza-pin-salt', '') || (store.set('pizza-pin-salt', Math.random().toString(36).slice(2)), store.get('pizza-pin-salt', ''));
    const text = salt + ':' + pin;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 2166136261; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return 'f' + (h >>> 0).toString(16);
  }
  const hasPin = () => !!store.get('pizza-manager-pin', '');

  async function setRole(next, pin) {
    if (!ROLES[next]) return false;
    if (next === 'manager' && hasPin() && role !== 'manager') {
      if ((await hash(pin || '')) !== store.get('pizza-manager-pin', '')) return false;
    }
    role = next; store.set('pizza-role', next); applyRole(); paintHeader(); gate();
    dispatchEvent(new CustomEvent('pizza-role', { detail: { role } }));
    return true;
  }

  const SLICE = '<svg class="kslice" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="kg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c2"/><stop offset=".45" stop-color="#f2b648"/><stop offset="1" stop-color="#9c5a16"/></linearGradient></defs><circle cx="32" cy="32" r="29" fill="#0a0a0a" stroke="#ff7b1c" stroke-width="3.5"/><path d="M32 54 13.5 20.5Q32 9 50.5 20.5Z" fill="url(#kg)"/><path d="M13.5 20.5Q32 9 50.5 20.5L48 25Q32 15.5 16 25Z" fill="#b8741f"/><g fill="#a35a17"><circle cx="27" cy="28" r="3.4"/><circle cx="37.5" cy="31" r="3"/><circle cx="31.5" cy="40" r="2.6"/></g><g fill="#ffe7a0" opacity=".7"><circle cx="26" cy="27" r="1"/><circle cx="36.6" cy="30.1" r=".9"/></g></svg>';

  function navHTML() {
    const allowed = role ? ROLES[role].pages : PAGES.map(p => p[0]);
    return PAGES.filter(p => allowed.includes(p[0]) || p[0] === page)
      .map(([id, href, label]) => '<a href="' + href + '"' + (id === page ? ' aria-current="page"' : '') + '>' + label + '</a>').join('');
  }
  function netHTML() {
    const q = window.PizzaOutbox ? PizzaOutbox.pending().length : 0;
    const on = navigator.onLine;
    return '<span class="kdot ' + (on ? 'on' : 'off') + '"></span>' + (on ? 'Online' : 'Offline') + (q ? ' · ' + q + ' to send' : '');
  }
  function paintHeader() {
    const h = document.querySelector('header');
    if (!h || document.body.dataset.kit === 'app') return;
    h.classList.add('kheader');
    h.innerHTML = '<div class="kbar"><a class="kbrand" href="Pizza%20Setup.html" aria-label="Pizza Setup home">' + SLICE + '<span>PIZZA SETUP</span></a>' +
      '<nav class="knav" aria-label="Pages">' + navHTML() + '</nav>' +
      '<span class="knet" id="kNet" role="status">' + netHTML() + '</span>' +
      '<button type="button" class="kchip" id="kRoleBtn" aria-haspopup="dialog">' + (role ? esc(ROLES[role].name) + (showAll() ? ' · all' : '') : 'Choose role') + ' ▾</button></div>' +
      (navigator.onLine ? '' : '<div class="koff">You are offline. Everything still saves on this phone, and end-of-day reports send themselves when signal returns.</div>');
    h.querySelector('#kRoleBtn').onclick = () => openPicker();
  }
  function refreshNet() {
    const n = document.getElementById('kNet'); if (n) n.innerHTML = netHTML();
    const h = document.querySelector('header.kheader'); if (!h) return;
    const bar = h.querySelector('.koff');
    if (navigator.onLine && bar) bar.remove();
    if (!navigator.onLine && !bar) h.insertAdjacentHTML('beforeend', '<div class="koff">You are offline. Everything still saves on this phone, and end-of-day reports send themselves when signal returns.</div>');
  }
  addEventListener('online', refreshNet); addEventListener('offline', refreshNet); addEventListener('pizza-outbox', refreshNet);

  // Pages a role doesn't use are hidden behind a short notice rather than removed, so links still work.
  function gate() {
    const main = document.querySelector('main'); if (!main || document.body.dataset.kit === 'app') return;
    let g = document.getElementById('kGate');
    const blocked = role && !ROLES[role].pages.includes(page);
    document.body.classList.toggle('kgated', !!blocked);
    if (!blocked) { if (g) g.remove(); return }
    const title = (PAGES.find(p => p[0] === page) || [, , 'This page'])[2];
    if (!g) { g = document.createElement('div'); g.id = 'kGate'; g.className = 'kgate'; main.prepend(g) }
    g.innerHTML = '<h2>' + esc(title) + ' is the manager’s page</h2><p>You are in <b>' + esc(ROLES[role].name) + '</b> mode, so this page is tucked away to keep your paperwork short.</p><p><button type="button" class="gold" id="kGateBtn">Switch role</button> <a href="Checklists.html">Back to my checklists</a></p>';
    g.querySelector('#kGateBtn').onclick = () => openPicker();
  }

  let dlg;
  function openPicker(firstRun) {
    if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'kdlg'; document.body.appendChild(dlg) }
    const cards = Object.entries(ROLES).map(([k, r]) =>
      '<button type="button" class="krole' + (k === role ? ' on' : '') + '" data-role="' + k + '"><small>' + esc(r.tag) + '</small><b>' + esc(r.name) + '</b><span>' + esc(r.desc) + '</span></button>').join('');
    dlg.innerHTML = '<form method="dialog" class="kdlg-in"><h2>' + (firstRun ? 'Who are you today?' : 'Switch role') + '</h2>' +
      '<p class="kmuted">Each role only sees its own paperwork for the day. You can switch at any time.</p><div class="kroles">' + cards + '</div>' +
      '<div id="kPinRow" class="kpin" hidden><label>Manager PIN<input id="kPin" type="password" inputmode="numeric" autocomplete="off" maxlength="12"></label><span id="kPinMsg" class="kmuted"></span></div>' +
      (role === 'manager' ? '<details class="kmore"><summary>Manager settings</summary>' +
        '<label class="kcheck"><input type="checkbox" id="kAll" ' + (showAll() ? 'checked' : '') + '> Show every role’s paperwork on this phone</label>' +
        '<label>' + (hasPin() ? 'Change manager PIN' : 'Set a manager PIN (optional)') + '<input id="kNewPin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="12" placeholder="4 to 12 digits"></label>' +
        '<p><button type="button" id="kSavePin">Save PIN</button> ' + (hasPin() ? '<button type="button" id="kClearPin">Remove PIN</button>' : '') + ' <span id="kPinSaved" class="kmuted"></span></p>' +
        '<p class="kmuted">The PIN stops staff switching into manager mode by accident on a shared phone. It is not a password for your data: records stay on each phone and go to the team sheet only with the team key.</p></details>' : '') +
      '<p class="kfoot">' + (firstRun ? '' : '<button value="close" id="kClose">Close</button>') + '</p></form>';
    const pinRow = dlg.querySelector('#kPinRow'), pin = dlg.querySelector('#kPin'), msg = dlg.querySelector('#kPinMsg');
    dlg.querySelectorAll('.krole').forEach(b => b.onclick = async () => {
      const next = b.dataset.role;
      if (next === 'manager' && hasPin() && role !== 'manager' && pinRow.hidden) { pinRow.hidden = false; msg.textContent = 'Enter the manager PIN, then tap Manager again.'; pin.focus(); return }
      if (await setRole(next, pin && pin.value)) dlg.close();
      else { msg.textContent = 'That PIN is not right.'; pin.value = ''; pin.focus() }
    });
    const all = dlg.querySelector('#kAll');
    if (all) all.onchange = () => { store.set('pizza-show-all', all.checked ? '1' : ''); applyRole(); paintHeader(); dispatchEvent(new CustomEvent('pizza-role', { detail: { role } })) };
    const save = dlg.querySelector('#kSavePin');
    if (save) save.onclick = async () => {
      const v = dlg.querySelector('#kNewPin').value.trim(), out = dlg.querySelector('#kPinSaved');
      if (!/^\d{4,12}$/.test(v)) { out.textContent = 'Use 4 to 12 digits.'; return }
      store.set('pizza-manager-pin', await hash(v)); out.textContent = 'PIN saved.'; dlg.querySelector('#kNewPin').value = '';
    };
    const clear = dlg.querySelector('#kClearPin');
    if (clear) clear.onclick = () => { store.del('pizza-manager-pin'); dlg.querySelector('#kPinSaved').textContent = 'PIN removed.' };
    dlg.oncancel = e => { if (!role) e.preventDefault() };
    if (!dlg.open) dlg.showModal();
  }

  window.PizzaKit = {
    roles: ROLES, pages: PAGES, page, esc, can, store,
    role: () => role, showAll, setRole, openPicker, slice: SLICE,
    roleName: r => (ROLES[r || role] || {}).name || ''
  };

  function boot() {
    paintHeader(); gate();
    if (!role && document.body.dataset.kit !== 'app') openPicker(true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
