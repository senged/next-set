// Phone storage (localStorage) and the merge rules shared by import and sync.
const K = 'ns.';
export const get = (k, d = null) => { try { return JSON.parse(localStorage.getItem(K + k)) ?? d; } catch { return d; } };
export const set = (k, v) => localStorage.setItem(K + k, JSON.stringify(v));
export const del = k => localStorage.removeItem(K + k);
export const newId = (d = new Date()) => d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);

// Newest edit of each record wins. Deletes are kept as markers so they sync too.
export function mergeLog(a, b) {
  const m = new Map();
  for (const r of [...a, ...b]) { const x = m.get(r.id); if (!x || (r.updated || 0) > (x.updated || 0)) m.set(r.id, r); }
  return [...m.values()].sort((x, y) => x.date < y.date ? -1 : x.date > y.date ? 1 : x.id < y.id ? -1 : 1);
}
export const newer = (a, b) => !a ? b : !b ? a : (b.updated || '') > (a.updated || '') ? b : a;
export const makeBackup = st => ({ app: 'next-set', v: 1, exported: new Date().toISOString(), plan: st.plan, coach: st.coach, log: st.log });
export function parseBackup(text) {
  const d = JSON.parse(text);
  if (d.app !== 'next-set') throw new Error('That is not a Next Set file.');
  if (d.plan && !(Array.isArray(d.plan.sessions) && Array.isArray(d.plan.buckets) && d.plan.hr)) throw new Error('The plan in that file is incomplete.');
  return { plan: d.plan || null, coach: d.coach || null, log: Array.isArray(d.log) ? d.log : [] };
}
