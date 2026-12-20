// Pizza Setup — end-of-day send queue, shared by every page.
// Reports wait in this phone's storage until they reach the Google Sheet, then they are removed.
(function () {
  const SKEY = 'pizza-sheet-settings', QKEY = 'pizza-outbox';
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v } catch { return d } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } };
  // A setup link looks like Checklists.html#sheet=URL&key=KEY&device=NAME. Saved once, then removed from the address bar.
  // Only Google Apps Script web apps over https are accepted, so a doctored link can't send reports elsewhere.
  const okUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'script.google.com' || x.hostname.endsWith('.googleusercontent.com')) } catch { return false } };
  if (location.hash.includes('sheet=')) {
    const p = new URLSearchParams(location.hash.slice(1)), s = get(SKEY, {});
    if (p.get('sheet') && !okUrl(p.get('sheet'))) p.delete('sheet');
    for (const [from, to] of [['sheet', 'url'], ['key', 'key'], ['device', 'device']]) if (p.get(from)) s[to] = p.get(from).slice(0, 300);
    set(SKEY, s);
    history.replaceState(null, '', location.pathname + location.search);
    window.__pizzaSetupLinked = true;
  }
  let busy = null;
  async function post(r) {
    const s = get(SKEY, {});
    if (!s.url) throw Error('No sheet connected yet');
    if (!okUrl(s.url)) throw Error('The sheet address must be a Google Apps Script web app (https://script.google.com/...)');
    let res; try { res = await fetch(s.url, { method: 'POST', body: JSON.stringify(Object.assign({}, r, { key: s.key || '', device: s.device || r.device })) }) } catch { throw Error('Could not reach the sheet. It will retry when there is signal.') }
    let j; try { j = await res.json() } catch { throw Error('The sheet did not answer properly. Check the web app URL.') }
    if (!j.ok) throw Error(j.error || 'The sheet refused the report');
    return j;
  }
  function flush() {
    if (busy) return busy;
    busy = (async () => {
      let sent = 0, error = null;
      for (const r of get(QKEY, [])) {
        try { await post(r); set(QKEY, get(QKEY, []).filter(x => x.id !== r.id)); sent++ }
        catch (e) { error = e.message; break }
      }
      busy = null;
      const result = { sent, left: get(QKEY, []).length, error };
      dispatchEvent(new CustomEvent('pizza-outbox', { detail: result }));
      return result;
    })();
    return busy;
  }
  function queue(r) { set(QKEY, get(QKEY, []).filter(x => x.id !== r.id).concat([r])); return navigator.onLine ? flush() : Promise.resolve({ sent: 0, left: get(QKEY, []).length, error: null }) }
  window.PizzaOutbox = { settings: () => get(SKEY, {}), save: s => set(SKEY, s), validUrl: okUrl, queue, flush, pending: () => get(QKEY, []), test: async () => { const s = get(SKEY, {}); if (!okUrl(s.url)) throw Error('bad url'); const r = await fetch(s.url); return r.json() } };
  const ready = () => get(QKEY, []).length && get(SKEY, {}).url;
  addEventListener('online', () => { if (ready()) flush() });
  if (navigator.onLine && ready()) setTimeout(flush, 1500);
})();
