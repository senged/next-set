import * as E from './engine.js';
import * as store from './store.js';
import { syncNow } from './sync.js';
import { LIBRARY } from './library.js';

export const VERSION = '2026.12.27-1';
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const st = { plan: store.get('plan'), coach: store.get('coach'), log: store.get('log', []) };
let cfg = store.get('sync'), cur = store.get('current'), tab = 'today', editing = null, peek = null, adding = false, toastT, wake;
const forced = new URLSearchParams(location.search).get('date');
const today = () => forced || E.iso(new Date());
const ex = id => E.exOf(st.plan, id);
const save = () => { store.set('plan', st.plan); store.set('coach', st.coach); store.set('log', st.log); };
const saveCur = () => cur ? store.set('current', cur) : store.del('current');
const put = r => { r.updated = Date.now(); st.log = store.mergeLog(st.log, [r]); save(); store.set('unsaved', true); queueSync(); };
const toast = t => { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 3200); };
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const cap = s => s[0].toUpperCase() + s.slice(1);

// ---- today's check-in
// Travel lasts for days, so it stays on until changed. Everything else starts fresh each morning.
const usualPlace = () => st.log.filter(r => r.type === 'checkin' && !r.deleted && r.date < today()).sort((a, b) => a.date < b.date ? -1 : 1).at(-1)?.place === 'travel' ? 'travel' : 'gym';
const checkin = () => ({ energy: 'ok', time: 60, place: usualPlace(), feel: null, knee: null, ...(st.log.find(r => r.id === today() + '-checkin') || {}) });
const setCheck = (k, v) => { const c = checkin(); put({ ...c, id: today() + '-checkin', type: 'checkin', date: today(), [k]: v }); };
const seg = (k, v, opts) => `<div class="seg" role="group" aria-label="${k}">${opts.map(([o, l]) => `<button data-act="check" data-k="${k}" data-v="${o ?? ''}" aria-pressed="${v === o}" class="${v === o ? 'on' : ''}">${l}</button>`).join('')}</div>`;

const target = (e, i) => e.kind === 'reps' ? `${i.sets} × ${i.aim === i.hi ? i.hi : i.aim + '–' + i.hi}${i.weight ? `, ${i.weight} ${e.unit === 'bw' ? 'lb added' : e.unit}` : ''}` : e.kind === 'hold' ? `${i.sets} × ${i.sec}s` : i.rounds ? `${i.rounds} × 4 min hard` : `${i.min} min`;
const exList = s => `<div>${s.items.map(i => `<div class="ex"><b>${h(ex(i.ex).name)}</b><span class="r num">${h(target(ex(i.ex), i))}</span></div>`).join('')}</div>`;
const hrLine = s => { const z = st.plan.hr; return s.bucket === 'base' ? `Keep it at ${z.z2[0]} to ${z.z2[1]} bpm.` : s.bucket === 'engine' ? `Hard parts at ${z.hard[0]} to ${z.hard[1]} bpm.` : ''; };
const pips = () => `<div class="card"><div class="row sp"><h2>Last 7 days</h2></div><div class="pips">${E.week(st, today()).map(b => `<div class="pip"><span>${h(b.name)}${b.star ? '' : ' <span class="mut sm">bonus</span>'}</span><span class="dots">${Array.from({ length: b.target }, (_, i) => `<i class="${i < b.done ? 'f' : ''}"></i>`).join('')}</span><span class="mut num" style="text-align:right">${b.done} of ${b.target}</span></div>`).join('')}</div></div>`;

function todayView() {
  const c = checkin(), r = E.recommend(st, { ...c, knee: c.knee ?? 0 }, today()), did = r.trainedToday;
  let o = `<div class="row sp"><h1>${new Date(today() + 'T12:00').toLocaleDateString('en-US', { weekday: 'long' })}</h1><button data-act="tab" data-v="help">Help</button></div>`;
  if (st.coach?.note && E.daysBetween(st.coach.note.date, today()) < 7) o += `<div class="note"><b>Coach:</b> ${h(st.coach.note.text)}</div>`;
  if (did.length && peek !== 'more') {
    const got = new Set(did.flatMap(w => [...E.creditFor(st.plan, w).buckets])), tm = E.addDays(today(), 1);
    const n = E.recommend(st, { energy: 'ok', time: 60, place: c.place === 'travel' ? 'travel' : 'gym', knee: 0, feel: null }, tm, today());
    o += `<div class="card"><h1>Done for today</h1><p>${did.map(w => h(w.name)).join(', ')}${got.size ? ` counted toward ${st.plan.buckets.filter(b => got.has(b.id)).map(b => h(b.name)).join(', ')}.` : ' is logged.'}</p>
      ${n.pick ? `<div class="alt"><div><b>Tomorrow: ${h(n.pick.name)}</b><p class="mut sm">${n.pick.mins} min. ${h(n.pick.why.slice(0, 2).join(' '))}</p></div></div><details><summary>See tomorrow's workout</summary>${exList(n.pick)}<p class="mut sm">It can still change with your knee, energy, time and mood in the morning.</p></details>` : ''}
      ${n.no.filter(x => /Too close/.test(x.no[0])).map(x => `<p class="mut sm"><b>Not tomorrow: ${h(x.name)}.</b> ${h(x.no[0])}</p>`).join('')}
      <button data-act="peek" data-v="more">Train more today</button></div>`;
    return o + pips();
  }
  if (st.plan.knee) o += `<div class="card"><h2>${h(st.plan.knee.label)} right now</h2><div class="knee">${Array.from({ length: 11 }, (_, i) => `<button data-act="check" data-k="knee" data-v="${i}" aria-pressed="${c.knee === i}" class="${c.knee === i ? 'on' : ''}">${i}</button>`).join('')}</div>${c.knee == null ? '<p class="mut sm">0 is no pain. Tap one so the plan can adjust.</p>' : c.knee > st.plan.knee.maxPain ? '<p class="sm" style="color:var(--bad)">Above your limit, so knee work is cut back today.</p>' : ''}</div>`;
  const p = r.pick;
  if (p) o += `<div class="card"><div><p class="mut">Do this today, about ${p.mins} min</p><h1>${h(p.name)}</h1></div>
    <ul class="why">${p.why.slice(0, 3).map(w => `<li>${h(w)}</li>`).join('')}</ul>${exList(p)}${hrLine(p) ? `<p class="sm mut">${hrLine(p)}</p>` : ''}
    <button class="pri big" data-act="start" data-v="${p.id}">Start</button></div>`;
  if (r.avoid.length) o += `<div class="warnb"><b>Skip today:</b> ${r.avoid.map(h).join(' ')}</div>`;
  o += `<div class="card"><h2>Not feeling it? Change this</h2>
    <div class="lab"><span class="mut">Energy</span>${seg('energy', c.energy, [['low', 'Low'], ['ok', 'OK'], ['high', 'High']])}</div>
    <div class="lab"><span class="mut">Time</span>${seg('time', c.time, [[20, '20 min'], [40, '40'], [60, '60'], [90, '90']])}</div>
    <div class="lab"><span class="mut">Where</span>${seg('place', c.place, [['gym', 'Gym'], ['home', 'Home'], ['travel', 'Travel, no gym']])}</div>
    <div class="lab"><span class="mut">Mood</span>${seg('feel', c.feel, [[null, 'Any'], ['lift', 'Lift'], ['cardio', 'Cardio'], ['easy', 'Easy']])}</div></div>`;
  o += `<div class="card">${r.others.length ? `<h2>Also good today</h2>${r.others.map(s => `<div class="alt"><div class="grow"><b>${h(s.name)}</b> <span class="mut sm">${s.mins} min</span><p class="mut sm">${h(s.why[0] || '')}</p></div><button data-act="start" data-v="${s.id}">Start</button></div>`).join('')}` : ''}
    <div class="alt"><div class="grow"><b>Freestyle</b><p class="mut sm">Wander, but log it. It still counts.</p></div><button data-act="start" data-v="free">Start</button></div></div>`;
  if (r.no.length) o += `<div class="card"><h2>Not today</h2>${r.no.map(s => `<div class="alt"><div class="grow"><b>${h(s.name)}</b><p class="mut sm">${s.no.map(h).join(' ')}</p></div>${s.items.length && s.def.place.includes(c.place) ? `<button class="plain sm" data-act="start" data-v="${s.id}">Do anyway</button>` : ''}</div>`).join('')}</div>`;
  return o + pips();
}

// ---- a workout in progress
function beginPast() {
  if (cur) return toast('Finish the open workout first.');
  cur = { id: store.newId(), session: 'free', name: 'Past workout', date: E.addDays(today(), -1), past: true, open: -1, items: [] };
  adding = true; tab = 'today'; saveCur(); scrollTo(0, 0);
}
function begin(id) {
  const c = checkin(), ctx = { ...c, knee: c.knee ?? 0 }, def = st.plan.sessions.find(s => s.id === id);
  const s = def ? E.buildSession(st, def, ctx, today()) : { name: 'Freestyle', items: [] };
  cur = { id: store.newId(), session: id, name: s.name, mode: s.mode || undefined, date: today(), start: Date.now(), open: 0, items: s.items.map(i => ({ ex: i.ex, opts: i.opts, t: i, sets: [] })) };
  adding = !s.items.length; saveCur(); scrollTo(0, 0);
  navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {});
}
const draft = it => it.d || (it.d = ex(it.ex).kind === 'reps' ? { reps: it.sets.at(-1)?.reps ?? it.t.aim, weight: it.sets.at(-1)?.weight ?? it.t.weight ?? 0 } : ex(it.ex).kind === 'hold' ? { sec: it.t.sec } : { min: it.t.min, hr: '', temp: '' });
const setLabel = it => { const e = ex(it.ex), d = draft(it), w = parseFloat(d.weight) || 0; return `Log set ${it.sets.length + 1}: ${d.reps} reps` + (w ? ` at ${w} lb` : e.unit === 'bw' ? '' : ', no weight'); };
const stepper = (k, v, by, label, min = 0) => `<div class="step"><button data-act="bump" data-k="${k}" data-by="${-by}" data-min="${min}" aria-label="Less ${label}">−</button><div><input inputmode="decimal" data-in="${k}" value="${h(v)}" aria-label="${label}"><small>${label}</small></div><button data-act="bump" data-k="${k}" data-by="${by}" data-min="${min}" aria-label="More ${label}">+</button></div>`;
const planned = it => ex(it.ex).kind === 'reps' || ex(it.ex).kind === 'hold' ? it.t.sets : 1;

function exCard(it, i) {
  const e = ex(it.ex), t = it.t, full = it.sets.length >= planned(it);
  if (i !== cur.open) return `<button class="card" style="border:none;text-align:left" data-act="open" data-v="${i}"><span class="row sp" style="width:100%;flex-wrap:nowrap"><span class="grow">${full ? '✓ ' : ''}${h(e.name)}</span><span class="mut sm num">${h(it.sets.length ? E.summary(st.plan, it) : target(e, t))}</span></span></button>`;
  const d = draft(it); let b = '';
  if (e.kind === 'reps') b = `${stepper('reps', d.reps, 1, 'reps', 1)}${stepper('weight', d.weight, 5, e.unit === 'bw' ? 'lb added' : e.unit)}<button class="pri big" data-act="logset">${h(setLabel(it))}</button>`;
  else if (e.kind === 'hold') b = it.run ? `<div class="clock" data-hold="${it.run}">0:00</div><button class="big" data-act="holdstop">Stop early</button>` : `${stepper('sec', d.sec, 5, 'seconds', 5)}<button class="pri big" data-act="holdgo">Start hold ${it.sets.length + 1} of ${t.sets}</button><button class="plain" data-act="logset">I already did it, just log it</button>`;
  else b = `${it.run ? `<div class="clock" data-up="${it.run}">0:00</div>${t.rounds ? `<p class="sm" style="text-align:center" data-phase="${it.run}"></p>` : ''}` : ''}${it.run ? '<button class="big" data-act="cstop">Stop the clock</button>' : `<button data-act="cgo">Start a clock (optional)</button>`}${stepper('min', d.min, 5, 'minutes', 1)}<div class="row" style="flex-wrap:nowrap">${e.kind === 'cardio' ? `<input inputmode="numeric" data-in="hr" value="${h(d.hr)}" placeholder="Average heart rate (optional)" aria-label="Average heart rate">` : e.kind === 'heat' ? `<input inputmode="numeric" data-in="temp" value="${h(d.temp)}" placeholder="Temperature °F (optional)" aria-label="Temperature">` : ''}</div><button class="pri big" data-act="logset">Log ${h(d.min)} min</button>`;
  return `<div class="card"><div><h1 style="font-size:23px">${h(e.name)}</h1><p class="mut num">Goal ${h(target(e, t))}${t.last ? `. Last: ${h(E.summary(st.plan, { ex: it.ex, sets: t.last.sets }))}, ${E.dayName(t.last.date, today()).toLowerCase()}` : ''}</p></div>
    <p class="sm">${h([t.why, e.cue].filter(Boolean).join(' '))}</p>
    ${it.sets.length ? `<div><div class="chips">${it.sets.map((s, n) => `<button data-act="unset" data-v="${n}" aria-label="Remove set ${n + 1}">${h(E.summary(st.plan, { ex: it.ex, sets: [s] }).replace('1 × ', ''))} ✕</button>`).join('')}</div></div>` : ''}
    ${b}<div class="row sp">${(it.opts || []).length > 1 && !it.sets.length ? `<select data-swap aria-label="Swap exercise" style="width:auto;flex:1"><option value="">Swap for…</option>${it.opts.filter(o => o !== it.ex).map(o => `<option value="${o}">${h(ex(o).name)}</option>`).join('')}</select>` : '<span></span>'}<button class="plain" data-act="next">${it.sets.length ? 'Next exercise' : 'Skip'}</button></div></div>`;
}
function addPicker() {
  const c = checkin(), live = !!cur.start, kc = live ? E.kneeCap(st, { ...c, knee: c.knee ?? 0 }) : 4, groups = { 'Cardio and heat': ['easy', 'hard', 'heat', 'mob'], Push: ['push'], Pull: ['pull', 'arms'], Core: ['core'], 'Hips and legs': ['hinge', 'hips', 'legs', 'calf'], 'Knee and spring': ['tendon', 'spring'] };
  return `<div class="card"><h2>Add an exercise</h2>${Object.entries(groups).map(([g, ps]) => { const ids = Object.keys({ ...LIBRARY, ...st.plan.exercises }).filter(id => ps.includes(ex(id).pat) && (!live || ex(id).place.includes(c.place))); return ids.length ? `<p class="mut sm">${g}</p><div class="row">${ids.map(id => `<button class="sm" data-act="add" data-v="${id}">${h(ex(id).name)}${ex(id).knee > kc ? ' ⚠︎' : ''}</button>`).join('')}</div>` : ''; }).join('')}${live ? '<p class="mut sm">⚠︎ is more than your knee stage allows today.</p>' : ''}${cur.items.length ? '<button data-act="addclose">Cancel</button>' : ''}</div>`;
}
function workoutView() {
  if (cur.finishing) return `<h1>How was it?</h1><div class="card"><div class="seg">${[['easy', 'Easy'], ['right', 'About right'], ['hard', 'Hard']].map(([v, l]) => `<button data-act="feelset" data-v="${v}" class="${cur.feel === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <textarea data-note rows="3" placeholder="Anything worth remembering? Liked it, hated it, something hurt.">${h(cur.note)}</textarea>
    <button class="pri big" data-act="finish">Save workout</button><button class="plain" data-act="unfinish">Back to the workout</button></div>`;
  const n = cur.items.filter(i => i.sets.length).length;
  return `<div class="row sp"><h1>${h(cur.name)}</h1><button class="plain danger" data-act="discard">Discard</button></div>
    ${cur.start ? '' : `<div class="card"><label for="wdate"><b>What day was it?</b></label><input id="wdate" type="date" data-date value="${h(cur.date)}" max="${today()}"></div>`}
    ${cur.items.map(exCard).join('')}${adding ? addPicker() : `<button data-act="addopen">Add an exercise</button>`}
    ${n ? `<button class="big ${cur.items.every(i => i.sets.length >= planned(i)) ? 'pri' : ''}" data-act="finishing">Finish workout</button>` : ''}`;
}

// ---- history
function logView() {
  const ws = E.history(st).filter(x => x.src === 'app' || x.a.sport !== 'walk');
  return `<div class="row sp"><h1>Log</h1><button data-act="past">Add past workout</button></div>${ws.length ? ws.slice(0, 80).map(x => {
    const dt = new Date(x.date + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), b = st.plan.buckets.filter(b => x.buckets.has(b.id)).map(b => b.name).join(', ');
    if (x.src === 'garmin') return `<div class="card" style="padding:12px 16px;gap:2px"><div class="row sp"><b>${h(x.name)}</b><span class="mut sm">${dt}</span></div><p class="mut sm num">Garmin: ${x.a.min} min${x.a.avg_hr ? `, ${x.a.avg_hr} bpm average` : ''}${b ? `. Counts as ${h(b)}` : ''}${x.impact ? '. Loads the knee' : ''}</p></div>`;
    return `<div class="card"><div class="row sp"><b>${h(x.name)}</b><span class="mut sm">${dt}</span></div><div>${x.w.items.filter(i => i.sets.length).map(i => `<div class="ex sm"><b>${h(ex(i.ex).name)}</b><span class="r num">${h(E.summary(st.plan, i))}</span></div>`).join('')}</div>${b ? `<p class="sm mut">Counts as ${h(b)}${x.w.feel ? `. Felt ${h(x.w.feel)}` : ''}</p>` : ''}${x.w.note ? `<p class="sm">${h(x.w.note)}</p>` : ''}
      <div class="row"><button class="plain sm" data-act="edit" data-v="${h(x.w.id)}">Edit</button><button class="plain sm danger" data-act="rm" data-v="${h(x.w.id)}">${editing === x.w.id ? 'Tap again to delete' : 'Delete'}</button></div></div>`;
  }).join('') : '<p class="mut">Nothing yet.</p>'}`;
}

// ---- plan and data
const day = s => new Date(s + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
function whyCard() {
  const s = st.plan.strategy; if (!s) return '';
  return `<div class="card"><h2>Why</h2>${s.goal ? `<p>${h(s.goal)}</p>` : ''}${(s.principles || []).map(p => `<div class="alt"><div class="grow"><b>${h(p.title)}</b><p class="mut sm">${h(p.text)}</p></div></div>`).join('')}
    ${s.change ? `<p class="sm"><b>Latest change, ${day(s.change.date)}:</b> ${h(s.change.text)}</p>` : ''}
    ${s.reviewed ? `<p class="mut sm">Last reviewed ${day(s.reviewed)}.${E.strategyStale(st.plan) ? ' The plan has changed since, so this may be out of date.' : ''}</p>` : ''}</div>`;
}
function nowCard() {
  const o = E.outlook(st, today()), part = (t, a) => a.length ? `<div><h2>${t}</h2><ul class="why" style="padding-top:6px">${a.map(x => `<li>${h(x)}</li>`).join('')}</ul></div>` : '';
  return o.now.length || o.next.length ? `<div class="card">${part('Now', o.now)}${part('Next', o.next)}</div>` : '';
}
const menuCard = () => `<div class="card"><h2>What is in the plan</h2>${E.menu(st).map(s => `<div class="alt"><details class="grow"><summary style="color:var(--fg)">${h(s.name)}${s.bucket ? ` <span class="mut sm">${h(s.bucket)}</span>` : ''}</summary>${s.why ? `<p class="sm" style="padding:4px 0 6px">${h(s.why)}</p>` : ''}<div>${s.blocks.map(b => `<div class="ex sm"><div>${b.open.length ? `<b>${b.open.map(h).join(' or ')}</b>` : ''}${b.later.map(l => `<div class="mut">${h(l.name)}: opens at knee stage ${l.stage}</div>`).join('')}</div>${b.extra ? '<span class="r">if time</span>' : ''}</div>`).join('')}</div></details></div>`).join('')}</div>`;
function planView() {
  const k = st.plan.knee, s = E.stage(st), rd = E.stageReady(st, today());
  return `<div class="row sp"><h1>Plan</h1><button data-act="tab" data-v="help">Help</button></div><p class="mut">${h(st.plan.title)}</p>${whyCard()}${nowCard()}${pips()}${menuCard()}
    ${k ? `<div class="card"><h2>${h(k.label)}: the road back to jumping</h2>${k.stages.map((x, i) => `<div class="alt"><div class="grow"><b>${i + 1}. ${h(x.name)}</b>${i + 1 === s.n ? ' <span class="sm" style="color:var(--pri)">You are here</span>' : ''}<p class="mut sm">${h(x.text)}</p></div></div>`).join('')}
      ${rd ? (rd.ok ? `<div class="okb">Your knee has been calm for two weeks. Ready to move up.</div><button class="pri" data-act="stage" data-v="${s.n + 1}">Move to stage ${s.n + 1}</button>` : `<p class="sm mut">To move up: ${rd.min} days here (${Math.max(0, rd.inStage)} so far), 5 knee check-ins at 2 or less in two weeks (${rd.calm} of ${rd.checks} calm), 5 workouts with knee work (${rd.holds}).</p>`) : ''}
      ${s.n > 1 ? `<button data-act="stage" data-v="${s.n - 1}">Drop back to stage ${s.n - 1}</button>` : ''}</div>` : ''}
    <div class="card"><h2>Your data</h2><p class="sm mut">${h(syncText())}</p>
      ${cfg ? '<button data-act="syncnow">Sync now</button>' : ''}<button class="${cfg ? '' : 'pri'}" data-act="backup">${cfg ? 'Save an extra copy (optional)' : 'Save a copy to Files'}</button><label class="btn" style="text-align:center">Load a file<input type="file" accept=".json,application/json" data-file hidden></label>
      <details><summary>Automatic sync</summary><div style="display:flex;flex-direction:column;gap:10px;padding-top:10px"><p class="sm mut">Uses a private GitHub repo that only you can see. The token stays on this phone.</p>
        <input data-cfg="repo" placeholder="owner/repo" value="${h(cfg?.repo)}" autocapitalize="off" autocorrect="off" aria-label="Repo"><input data-cfg="token" type="password" placeholder="${cfg?.token ? 'Token saved' : 'Access token'}" aria-label="Access token">
        <div class="row"><button class="pri" data-act="cfgsave">Save and sync</button>${cfg ? '<button class="danger" data-act="cfgdel">Turn off</button>' : ''}</div></div></details>
      <p class="sm mut">Version ${VERSION}</p></div>`;
}
const syncText = () => { const l = store.get('lastSync'), e = store.get('syncErr'); if (!cfg) return store.get('unsaved') ? 'Everything is on this phone. There are changes you have not saved a copy of.' : 'Everything is on this phone.'; return e ? `Last sync failed: ${e} Your log is safe on this phone.` : store.get('unsaved') ? 'Changes are waiting to sync. That happens by itself when you are online.' : l ? `Automatic. Last synced ${new Date(l).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.` : 'Not synced yet.'; };
let syncT, syncing = false, again = false;
function queueSync() { if (!cfg) return; clearTimeout(syncT); syncT = setTimeout(() => doSync(), 2500); }
async function doSync(loud) {
  if (!cfg) return; if (syncing) { again = true; return; } if (!navigator.onLine) { if (loud) toast('You are offline. It will sync later.'); return; }
  syncing = true;
  try {
    const r = await syncNow(st, cfg);
    st.plan = r.plan; st.coach = r.coach; st.log = store.mergeLog(st.log, r.log); save();
    store.set('lastSync', Date.now()); store.set('syncErr', null); if (!again) store.set('unsaved', false); if (loud) toast('Synced.');
  } catch (e) { store.set('syncErr', e.message); if (loud) toast(e.message); }
  syncing = false; if (again) { again = false; queueSync(); }
  if (!document.activeElement?.matches('input,textarea')) render();
}

const welcome = () => `<h1>Next Set</h1><div class="card"><p>Load your start file to begin. It holds your plan, your recent Garmin activity and your log.</p><label class="btn pri big" style="text-align:center">Load start file<input type="file" accept=".json,application/json" data-file hidden></label>
  <details><summary>Or connect sync</summary><div style="display:flex;flex-direction:column;gap:10px;padding-top:10px"><input data-cfg="repo" placeholder="owner/repo" autocapitalize="off" autocorrect="off" aria-label="Repo"><input data-cfg="token" type="password" placeholder="Access token" aria-label="Access token"><button class="pri" data-act="cfgsave">Save and sync</button></div></details></div>`;

const HELP = [
  ['A normal day', ['Open the app. Tap your knee score, 0 to 10.', 'Read the big card. That is today\'s workout and why.', 'Tap Start.', 'Do a set, fix the numbers if needed, tap Log set. It moves on by itself.', 'Tap Finish workout, say how it felt, Save.']],
  ['When a new day starts', ['At midnight everything resets and a new pick appears when you open the app.', 'After a workout you see "Done for today". Open "See tomorrow\'s workout" to look ahead.', 'Missed days do not matter. It looks at the last 7 days, not a calendar.']],
  ['Not feeling it', ['Change energy, time, place or mood. The pick changes with you.', 'Traveling without a gym? Set Where to "Travel, no gym". It stays on until you change it.', 'Or start anything under "Also good today".', 'Freestyle lets you wander and still get credit.', '"Not today" tells you what to leave alone, and why.']],
  ['During a workout', ['Wrong number? Tap the green set to remove it, then log it again.', 'Machine taken? Use Swap before the first set, or Skip.', 'Doing something extra? Add an exercise.', 'You can close the app. Your workout will still be there.']],
  ['Fix or add a workout', ['Log tab: Edit or Delete any workout you logged.', 'Forgot to log one? Tap "Add past workout" and pick the day.', 'Garmin activities arrive on their own. No need to add those.']],
  ['What counts', ['Strength: 6 or more lifting sets. Zone 2: 20 minutes or more.', 'Tendon + spring: 4 or more holds, calf raises or jumps. Sauna: 8 minutes.', 'From Garmin, heart rate decides. Walks do not count. Soccer, runs and long hikes count as knee load.']],
  ['Your data', ['Syncing is automatic when you are online. No signal at the gym is fine.', 'You do not need "Save an extra copy". It is a spare, for example before changing phones.', 'Every morning your Mac sends new Garmin data here and saves your log to iCloud Drive, in the Next Set folder.', 'If Plan says the token was refused, it has expired. Make a new one on GitHub and paste it under Automatic sync.']],
  ['Change the plan', ['The Plan tab shows the big picture: why, now, next, your week, and every session in the plan.', 'Tell Claude on your Mac what you like, hate, or what hurts. Plan changes show up here after a sync.']],
];
const helpView = () => `<div class="row sp"><h1>How to use this</h1><button data-act="tab" data-v="today">Done</button></div>${HELP.map(([t, a], i) => `<div class="card"><details ${i ? '' : 'open'}><summary style="color:var(--fg);font-size:17px">${t}</summary><ul class="why" style="gap:10px;padding-top:8px">${a.map(x => `<li>${h(x)}</li>`).join('')}</ul></details></div>`).join('')}`;

export function render() {
  if (!st.plan) { $('#app').innerHTML = welcome(); $('#nav').innerHTML = ''; return; }
  $('#app').innerHTML = tab === 'log' ? logView() : tab === 'plan' ? planView() : tab === 'help' ? helpView() : cur ? workoutView() : todayView();
  $('#nav').innerHTML = [['today', cur ? 'Workout' : 'Today'], ['log', 'Log'], ['plan', 'Plan']].map(([k, l]) => `<button data-act="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('');
  tick();
}
const it = () => cur.items[cur.open];
const nextOpen = () => { const a = cur.items; let i = a.findIndex((x, n) => n > cur.open && x.sets.length < planned(x)); if (i < 0) i = a.findIndex((x, n) => n !== cur.open && !x.sets.length && !x.skip); cur.open = i; };
function logSet(s) {
  const x = it(), e = ex(x.ex); x.sets.push(s); delete x.run;
  if (x.sets.length >= planned(x)) nextOpen();
  cur.rest = cur.start && e.rest && cur.open >= 0 ? { from: Date.now(), sec: E.exOf(st.plan, x.ex, cur.mode).rest } : null; saveCur();
}
const A = {
  tab: v => { tab = v; editing = null; scrollTo(0, 0); },
  check: (v, d) => setCheck(d.k, ['time', 'knee'].includes(d.k) ? +v : v || null),
  peek: v => { peek = v; },
  start: v => begin(v), past: () => beginPast(),
  open: v => { cur.open = +v; saveCur(); },
  bump: (v, d) => { const x = draft(it()), n = (parseFloat(x[d.k]) || 0) + +d.by; x[d.k] = Math.max(+d.min, n); saveCur(); },
  logset: () => {
    const x = it(), d = draft(x), k = ex(x.ex).kind, num = v => Math.max(0, parseFloat(v) || 0);
    const s = k === 'reps' ? { reps: Math.round(num(d.reps)), weight: num(d.weight) } : k === 'hold' ? { sec: num(d.sec) } : { min: num(d.min), ...(num(d.hr) ? { hr: num(d.hr) } : {}), ...(num(d.temp) ? { temp: num(d.temp) } : {}) };
    if (!(s.reps || s.sec || s.min)) return toast('Enter a number above zero.');
    logSet(s);
  },
  unset: v => { it().sets.splice(+v, 1); saveCur(); },
  holdgo: () => { it().run = Date.now() + 3000; cur.rest = null; saveCur(); },
  holdstop: () => { const x = it(), sec = Math.floor((Date.now() - x.run) / 1000); if (sec >= 5) logSet({ sec: Math.min(sec, draft(x).sec) }); else { delete x.run; saveCur(); } },
  cgo: () => { it().run = Date.now(); saveCur(); },
  cstop: () => { const x = it(); draft(x).min = Math.max(1, Math.round((Date.now() - x.run) / 60000)); delete x.run; saveCur(); },
  next: () => { it().skip = !it().sets.length; nextOpen(); saveCur(); },
  addopen: () => { adding = true; }, addclose: () => { adding = false; },
  add: v => { const t = E.prescribe(st, v, {}, cur.date, cur.mode); cur.items.push({ ex: v, opts: [v], t, sets: [] }); cur.open = cur.items.length - 1; adding = false; saveCur(); },
  finishing: () => { cur.finishing = true; cur.rest = null; saveCur(); scrollTo(0, 0); }, unfinish: () => { cur.finishing = false; saveCur(); },
  feelset: v => { cur.feel = v; saveCur(); },
  finish: () => {
    put({ id: cur.id, type: 'workout', date: cur.date, session: cur.session, name: cur.name, ...(cur.mode ? { mode: cur.mode } : {}), feel: cur.feel || null, note: cur.note || '', mins: cur.start ? Math.round((Date.now() - cur.start) / 60000) : cur.mins ?? null, items: cur.items.filter(i => i.sets.length).map(i => ({ ex: i.ex, sets: i.sets })) });
    if (!cur.start) tab = 'log';
    cur = null; peek = null; adding = false; saveCur(); wake?.release().catch(() => {}); toast('Saved.'); scrollTo(0, 0);
  },
  discard: () => { if (!cur.items.some(i => i.sets.length) || confirm(cur.start ? 'Throw away this workout?' : 'Throw away these edits?')) { cur = null; saveCur(); wake?.release().catch(() => {}); } },
  edit: v => {
    if (cur) return toast('Finish the open workout first.');
    const w = st.log.find(r => r.id === v); cur = { id: w.id, session: w.session, name: w.name, mode: w.mode, date: w.date, mins: w.mins, feel: w.feel, note: w.note, open: -1, items: w.items.map(i => ({ ex: i.ex, opts: [i.ex], sets: i.sets.map(s => ({ ...s })), t: { ...E.prescribe({ ...st, log: [] }, i.ex, {}, w.date, w.mode), sets: i.sets.length } })) };
    saveCur(); tab = 'today'; scrollTo(0, 0);
  },
  rm: v => { if (editing !== v) { editing = v; return; } put({ ...st.log.find(r => r.id === v), deleted: true }); editing = null; toast('Deleted.'); },
  stage: v => { put({ id: store.newId(), type: 'stage', date: today(), stage: +v }); toast(`Now on stage ${v}.`); },
  restoff: () => { cur.rest = null; saveCur(); },
  syncnow: () => { doSync(true); },
  backup: async () => {
    const f = new File([JSON.stringify(store.makeBackup(st), null, 1)], `next-set-${today()}.json`, { type: 'application/json' });
    try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); } store.set('unsaved', false); } catch (e) { if (e.name !== 'AbortError') toast('Could not save the file.'); }
  },
  cfgsave: () => { const repo = $('[data-cfg=repo]').value.trim(), token = $('[data-cfg=token]').value.trim() || cfg?.token; if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return toast('Needs owner/repo and a token.'); cfg = { repo, token }; store.set('sync', cfg); doSync(true); },
  cfgdel: () => { cfg = null; store.del('sync'); toast('Sync is off. Your log stays on this phone.'); },
};
document.addEventListener('click', async e => { const b = e.target.closest('[data-act]'); if (!b) return; await A[b.dataset.act](b.dataset.v, b.dataset); render(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.in) { draft(it())[t.dataset.in] = t.value; saveCur(); const b = $('[data-act=logset].pri'), k = ex(it().ex).kind; if (b && k === 'reps') b.textContent = setLabel(it()); if (b && t.dataset.in === 'min' && k !== 'reps') b.textContent = `Log ${t.value} min`; }
  if ('date' in t.dataset && /^\d{4}-\d\d-\d\d$/.test(t.value) && t.value <= today()) { cur.date = t.value; saveCur(); }
  if ('note' in t.dataset) { cur.note = t.value; saveCur(); }
});
document.addEventListener('focusin', e => { if (e.target.dataset.in) setTimeout(() => e.target.select(), 0); });
document.addEventListener('change', async e => {
  const t = e.target;
  if ('swap' in t.dataset && t.value) { const x = it(), { sets } = x.t; x.t = { ...E.prescribe(st, t.value, {}, today(), cur.mode), }; if (x.t.sets) x.t.sets = Math.min(x.t.sets, sets || 9); x.ex = t.value; delete x.d; saveCur(); render(); }
  if ('file' in t.dataset && t.files[0]) {
    try { const b = store.parseBackup(await t.files[0].text()); const n = st.log.length; st.plan = store.newer(st.plan, b.plan); st.coach = store.newer(st.coach, b.coach); st.log = store.mergeLog(st.log, b.log); if (!st.plan) throw new Error('That file has no plan in it.'); save(); toast(`Loaded. ${st.log.length - n} new in your log.`); render(); }
    catch (err) { toast(err instanceof SyntaxError ? 'That file is not readable.' : err.message); t.value = ''; }
  }
});
function tick() {
  const now = Date.now(), r = $('#rest'), rest = tab === 'today' && cur?.rest;
  if (rest) { const left = Math.ceil(rest.sec - (now - rest.from) / 1000); r.hidden = left < -120; const t = left > 0 ? `Rest ${mmss(left)}` : 'Go when ready'; if (r.dataset.t !== t) { r.dataset.t = t; r.innerHTML = `<span class="num">${t}</span><button data-act="restoff">Hide</button>`; } } else r.hidden = true;
  const hold = $('[data-hold]');
  if (hold) { const el = (now - +hold.dataset.hold) / 1000, sec = draft(it()).sec; if (el < 0) hold.textContent = `Ready… ${Math.ceil(-el)}`; else if (el >= sec) { navigator.vibrate?.(200); logSet({ sec: +sec }); render(); return; } else hold.textContent = mmss(Math.ceil(sec - el)); }
  const up = $('[data-up]'); if (up) up.textContent = mmss((now - +up.dataset.up) / 1000);
  const ph = $('[data-phase]');
  if (ph) { const s = (now - +ph.dataset.phase) / 1000, R = it().t.rounds, k = s - 600; const n = Math.floor(k / 420), inR = k - n * 420; ph.textContent = k < 0 ? `Warm up easy. ${mmss(-k)} to go.` : n >= R ? 'Cool down, easy.' : inR < 240 ? `Round ${n + 1} of ${R}: hard. ${mmss(240 - inR)} left.` : `Easy recovery. ${mmss(420 - inR)} left.`; }
}
setInterval(tick, 250);
let shown = today();
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (shown !== today()) { shown = today(); peek = null; render(); } if (cur) navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); doSync(); });
navigator.storage?.persist?.();
render(); doSync();
if ('serviceWorker' in navigator && !location.search.includes('nosw')) navigator.serviceWorker.register('sw.js').catch(() => {});
