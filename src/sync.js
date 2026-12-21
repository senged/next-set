// Two-way sync with a private GitHub repo of plain JSON files:
//   plan.json, coach.json   written on the computer, read here
//   log/YYYY-MM.json        workouts and check-ins, merged both ways
import { mergeLog, newer } from './store.js';
const enc = o => { const b = new TextEncoder().encode(JSON.stringify(o, null, 1)); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s); };
const dec = t => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0))));

export async function syncNow(st, cfg, fetcher = fetch) {
  const call = async (path, opt = {}) => {
    const r = await fetcher(`https://api.github.com/repos/${cfg.repo}/contents/${path}`, { ...opt, cache: 'no-store', headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json' } });
    if (r.status === 404) return null;
    if (r.status === 409 || r.status === 422) return { conflict: true };
    if (r.status === 401 || r.status === 403) throw new Error('GitHub refused the token. It may have expired.');
    if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
    return r.json();
  };
  const root = await call('');
  if (!Array.isArray(root)) throw new Error('Cannot see that repo. Check its name and the token.');
  const file = async p => { const f = await call(p); return f && f.content != null ? { sha: f.sha, data: dec(f.content) } : null; };
  const out = { plan: st.plan, coach: st.coach, log: st.log, sent: 0, got: 0 };
  for (const k of ['plan', 'coach']) if (root.some(f => f.name === k + '.json')) out[k] = newer(st[k], (await file(k + '.json'))?.data);
  const months = new Set(st.log.map(r => r.date.slice(0, 7)));
  for (const f of (root.some(f => f.name === 'log') && await call('log')) || []) if (/^\d{4}-\d\d\.json$/.test(f.name)) months.add(f.name.slice(0, 7));
  for (const m of [...months].sort()) {
    for (let attempt = 0; ; attempt++) {
      const p = `log/${m}.json`, r = await file(p), mine = out.log.filter(x => x.date.startsWith(m)), merged = mergeLog(r?.data || [], mine);
      out.got += merged.filter(x => !mine.some(y => y.id === x.id && y.updated === x.updated)).length;
      out.log = mergeLog(out.log, merged);
      if (r && JSON.stringify(mergeLog(r.data, [])) === JSON.stringify(merged)) break;
      const res = await call(p, { method: 'PUT', body: JSON.stringify({ message: `log ${m}`, content: enc(merged), ...(r ? { sha: r.sha } : {}) }) });
      if (res && !res.conflict) { out.sent++; break; }
      if (!res) throw new Error('The token can read but not write. Give it Contents: read and write.');
      if (attempt >= 3) throw new Error('Someone else is saving. Try again in a minute.');
    }
  }
  return out;
}
