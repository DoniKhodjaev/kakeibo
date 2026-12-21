'use strict';
/* Kakeibo — офлайн PWA с необязательной синхронизацией через Supabase. */

const SB_URL = 'https://dcneuqtjulqyvtfslopa.supabase.co';
const SB_KEY = 'sb_publishable_7C_nW4d5xlLtJTVzL8qg0g_ybUwj8dm';
const KEY = 'kakeibo.v1';

const CATS = [
  { id: 'need',    name: 'Необходимое',    hint: 'Еда, транспорт, коммуналка, лекарства' },
  { id: 'want',    name: 'Желания',        hint: 'Кафе, покупки, развлечения' },
  { id: 'culture', name: 'Культура',       hint: 'Книги, курсы, кино, музеи' },
  { id: 'extra',   name: 'Непредвиденное', hint: 'Ремонт, подарки, штрафы' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_SHORT = ['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'];
const MONTHS_NOM_SHORT = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
const WEEKDAYS = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const CURS = [{ s: 'сум', code: 'UZS' }, { s: '$', code: 'USD' }, { s: '€', code: 'EUR' }, { s: '₽', code: 'RUB' }, { s: '₸', code: 'KZT' }, { s: '£', code: 'GBP' }];
const QUESTIONS = [
  ['good', 'Что получилось хорошо в этом месяце?'],
  ['waste', 'Какие траты были лишними?'],
  ['improve', 'Что сделаю иначе в следующем месяце?'],
];
const KINDS = { entry: 'entries', template: 'templates', recurring: 'recurring', goal: 'goals', bill: 'bills' };
const WD_SHORT = ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'];

/* ---------- утилиты ---------- */
function pad(n) { return String(n).padStart(2, '0'); }
const $ = s => document.querySelector(s);
const now = () => Date.now();
const uid = () => now().toString(36) + Math.random().toString(36).slice(2, 7);
const sum = arr => arr.reduce((a, x) => a + (+x.amount || 0), 0);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
function todayStr() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function monthKeyOf(date) { return date.slice(0, 7); }
function shiftMonth(key, n) { let [y, m] = key.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${pad(m)}`; }
function monthDiff(a, b) { const [y1, m1] = a.split('-').map(Number), [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); }
function daysIn(key) { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); }
function monthName(key, gen) { const [y, m] = key.split('-').map(Number); return `${(gen ? MONTHS_GEN : MONTHS)[m - 1]} ${y}`; }
function fmtNum(n) { const r = Math.round(n * 100) / 100; return r.toLocaleString('ru-RU', { maximumFractionDigits: 2 }); }
function fmtC(n, sym) { const s = sym === 'сум' ? Math.round(Math.abs(n)).toLocaleString('ru-RU') : fmtNum(Math.abs(n)); const sign = n < 0 ? '−' : ''; return sym === 'сум' ? `${sign}${s} сум` : `${sign}${sym}${s}`; }
function fmt(n) { return fmtC(n, S.settings.currency); }
function short(n) { const a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '') + ' млрд'; if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + ' млн'; if (a >= 1e3) return Math.round(n / 1e3) + ' тыс'; return String(Math.round(n)); }
function parseAmount(s) { const v = parseFloat(String(s).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isFinite(v) ? v : 0; }
function roundBase(v) { return S.settings.currency === 'сум' ? Math.round(v) : Math.round(v * 100) / 100; }
function codeOf(sym) { return (CURS.find(c => c.s === sym) || {}).code; }
function dateLabel(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const x = new Date(); x.setDate(x.getDate() - 1);
  const yest = `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`;
  const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  if (ds === todayStr()) return `Сегодня, ${wd}`;
  if (ds === yest) return `Вчера, ${wd}`;
  return `${d} ${MONTHS_GEN[m - 1]}, ${wd}`;
}
function plural(n, a, b, c) { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; }

/* ---------- данные ---------- */
function normalize(d) {
  d = d && typeof d === 'object' ? d : {};
  const arr = x => (Array.isArray(x) ? x.filter(i => i && typeof i === 'object' && i.id) : []);
  const settings = Object.assign({ currency: typeof d.currency === 'string' ? d.currency : 'сум', u: 1 }, d.settings || {});
  settings.limits = Object.assign({ need: 0, want: 0, culture: 0, extra: 0 }, settings.limits || {});
  const months = d.months && typeof d.months === 'object' ? d.months : {};
  for (const k of Object.keys(months)) { const m = months[k]; m.income ||= []; m.fixed ||= []; m.reflection ||= {}; m.paid ||= {}; m.u ||= 1; }
  const entries = arr(d.entries).filter(e => e.date && CAT[e.cat] && isFinite(e.amount));
  entries.forEach(e => { e.u ||= e.ts || 1; });
  const fix = a => { a.forEach(x => { x.u ||= 1; }); return a; };
  const goals = fix(arr(d.goals)); goals.forEach(g => { g.deposits = Array.isArray(g.deposits) ? g.deposits : []; });
  return { v: 2, settings, months, entries, templates: fix(arr(d.templates)), recurring: fix(arr(d.recurring)), goals, bills: fix(arr(d.bills)).map(b => { b.amounts = Array.isArray(b.amounts) ? b.amounts : []; return b; }), tomb: d.tomb && typeof d.tomb === 'object' ? d.tomb : {} };
}
let S = normalize(LS.get(KEY, {}));
const meta = Object.assign({ dirty: {}, cursor: null, last: null }, LS.get('kakeibo.sync', {}));
let session = LS.get('kakeibo.session', null);
const ui = { tab: 'overview', month: monthKeyOf(todayStr()), filter: 'all', lastCat: 'need', reviewMode: 'month' };
try { const lc = localStorage.getItem('kakeibo.lastCat'); if (CAT[lc]) ui.lastCat = lc; } catch (e) {}

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить данные'); } }
function saveMeta() { LS.set('kakeibo.sync', meta); }
function mark(kind, id) { meta.dirty[kind + ':' + id] = now(); saveMeta(); scheduleSync(); }
function touch(kind, obj, id) { obj.u = now(); mark(kind, id ?? obj.id); }
function removeItem(kind, id) {
  if (kind === 'month') delete S.months[id]; else if (KINDS[kind]) S[KINDS[kind]] = S[KINDS[kind]].filter(x => x.id !== id); else return;
  S.tomb[kind + ':' + id] = now(); mark(kind, id);
}
function getItem(kind, id) {
  if (kind === 'month') return S.months[id];
  if (kind === 'settings') return id === 'main' ? S.settings : null;
  const a = S[KINDS[kind]]; return a ? a.find(x => x.id === id) : null;
}
function allKeys() {
  const out = ['settings:main'];
  Object.keys(S.months).forEach(k => out.push('month:' + k));
  for (const [kind, name] of Object.entries(KINDS)) S[name].forEach(x => out.push(kind + ':' + x.id));
  return out.concat(Object.keys(S.tomb));
}

function getM(key) { const m = S.months[key] || { income: [], fixed: [], goal: 0, reflection: {}, paid: {} }; m.paid ||= {}; return m; }
/* ежемесячные платежи */
function billAmount(b, key) { let a = 0; for (const x of b.amounts.slice().sort((p, q) => p.from.localeCompare(q.from))) if (x.from <= key) a = x.amount; return a; }
function billsFor(key) {
  return S.bills.filter(b => b.from <= key && (!b.to || b.to >= key))
    .map(b => ({ id: b.id, name: b.name, amount: billAmount(b, key), day: Math.min(b.day || 1, daysIn(key)), bill: true }))
    .filter(b => b.amount > 0);
}
function paymentsFor(key) {
  const m = getM(key);
  const one = (m.fixed || []).map(x => ({ id: x.id, name: x.name, amount: x.amount, day: x.day ? Math.min(x.day, daysIn(key)) : null, bill: false }));
  return billsFor(key).concat(one).map(p => ({ ...p, paid: m.paid[p.id] || null })).sort((a, b) => (a.day || 99) - (b.day || 99));
}
function payStatus(p, key) {
  if (p.paid) return { cls: 'paid', t: '✓ оплачено' };
  if (!p.day) return { cls: '', t: '' };
  const t = todayStr(), cur = monthKeyOf(t), diff = monthDiff(cur, key);
  if (diff < 0) return { cls: 'over', t: 'не отмечен' };
  if (diff > 0) return { cls: '', t: `${p.day} ${MONTHS_GEN[Number(key.slice(5)) - 1]}` };
  const d = p.day - Number(t.slice(8));
  if (d < 0) return { cls: 'over', t: 'просрочен' };
  if (d === 0) return { cls: 'soon', t: 'сегодня' };
  return { cls: d <= 3 ? 'soon' : '', t: d === 1 ? 'завтра' : `через ${d} ${plural(d, 'день', 'дня', 'дней')}` };
}
function mutM(key) {
  if (!S.months[key]) S.months[key] = { income: [], fixed: [], goal: 0, reflection: {}, u: 0 };
  const m = S.months[key]; m.income ||= []; m.fixed ||= []; m.reflection ||= {}; m.paid ||= {}; return m;
}

/* ---------- регулярные траты ---------- */
function applyRecurring() {
  const t = todayStr(), cur = monthKeyOf(t);
  let added = 0;
  for (const r of S.recurring) {
    if (!r.from || !CAT[r.cat] || !(r.amount > 0)) continue;
    for (let k = r.from; monthDiff(k, cur) >= 0; k = shiftMonth(k, 1)) {
      const day = Math.min(r.day || 1, daysIn(k));
      const date = `${k}-${pad(day)}`;
      if (date > t) break;
      const id = `rec_${r.id}_${k}`;
      if (S.entries.some(e => e.id === id) || S.tomb['entry:' + id]) continue;
      const e = { id, date, cat: r.cat, amount: r.amount, note: r.name, rec: r.id, ts: now(), u: now() };
      S.entries.push(e); mark('entry', id); added++;
    }
  }
  if (added) save();
  return added;
}

/* ---------- расчёты ---------- */
function calc(key) {
  const m = getM(key);
  const income = sum(m.income), fixed = sum(m.fixed) + sum(billsFor(key)), goal = +m.goal || 0;
  const budget = income - fixed - goal;
  const entries = S.entries.filter(e => e.date.startsWith(key));
  const by = { need: 0, want: 0, culture: 0, extra: 0 };
  let spent = 0;
  for (const e of entries) { by[e.cat] += e.amount; spent += e.amount; }
  const dim = daysIn(key);
  const t = todayStr();
  const daysLeft = monthKeyOf(t) === key ? dim - Number(t.slice(8)) + 1 : null;
  return { income, fixed, goal, budget, spent, by, entries, dim, daysLeft, remaining: budget - spent, saved: income - fixed - spent, hasPlan: income > 0 };
}
function weeks(key, entries) {
  const [y, m] = key.split('-').map(Number);
  const list = []; let cur = null;
  for (let d = 1; d <= daysIn(key); d++) {
    const wd = new Date(y, m - 1, d).getDay();
    if (!cur || wd === 1) { cur = { start: d, end: d, by: { need: 0, want: 0, culture: 0, extra: 0 }, total: 0 }; list.push(cur); }
    cur.end = d;
  }
  for (const e of entries) { const d = Number(e.date.slice(8)); const w = list.find(w => d >= w.start && d <= w.end); if (w) { w.by[e.cat] += e.amount; w.total += e.amount; } }
  return list;
}
function limitMsg(cat, key, added) {
  const L = +S.settings.limits[cat] || 0; if (!L) return '';
  const after = calc(key).by[cat], before = after - added;
  const pa = after / L * 100, pb = before / L * 100;
  if (pa >= 100 && pb < 100) return `⚠️ ${CAT[cat].name}: лимит превышен`;
  if (pa >= 80 && pb < 80) return `${CAT[cat].name}: использовано ${Math.round(pa)}% лимита`;
  return '';
}
function goalSaved(g) { return g.deposits.reduce((a, d) => a + (+d.amount || 0), 0); }

/* ---------- рендер ---------- */
function render() {
  const [y, m] = ui.month.split('-').map(Number);
  const isCur = ui.month === monthKeyOf(todayStr());
  const yearMode = ui.tab === 'review' && ui.reviewMode === 'year';
  $('#monthTitle').innerHTML = yearMode ? `<small>статистика</small>${y} год` : `<small>${y}${isCur ? '' : ' · другой месяц'}</small>${MONTHS[m - 1]}`;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  $('.fab').classList.toggle('hidden', !(ui.tab === 'overview' || ui.tab === 'entries'));
  const v = $('#view'); if (v.dataset.view !== ui.tab) { v.dataset.view = ui.tab; v.classList.remove('enter'); void v.offsetWidth; v.classList.add('enter'); }
  v.innerHTML = { overview: viewOverview, entries: viewEntries, plan: viewPlan, goals: viewGoals, review: viewReview }[ui.tab]();
  updSync();
}
let pendingRender = false;
function safeRender() {
  const a = document.activeElement;
  if (a && $('#view').contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingRender) { pendingRender = false; setTimeout(safeRender, 50); } });

function catBar(by, total) {
  if (total <= 0) return '<div class="bar"></div>';
  return `<div class="bar">${CATS.map(c => by[c.id] > 0 ? `<i style="width:${(by[c.id] / total) * 100}%;background:var(--c-${c.id})"></i>` : '').join('')}</div>`;
}
function quickChips(inSheet) {
  if (!S.templates.length) return '';
  return `<div class="quick">${S.templates.map(t => `<button class="qchip" style="--c:var(--c-${t.cat})" data-action="quick" data-id="${esc(t.id)}"><b>${esc(t.name)}</b><span>${fmt(t.amount)}</span></button>`).join('')}
    ${inSheet ? '' : '<button class="qchip add" data-action="templates" aria-label="Настроить быстрые траты">⚙︎</button>'}</div>`;
}

function viewOverview() {
  const c = calc(ui.month);
  let html = installHint();
  if (!c.hasPlan) {
    const prevKey = shiftMonth(ui.month, -1);
    html += `<div class="card notice"><h2>Начните с плана на месяц</h2>
      <p>Kakeibo начинается с четырёх вопросов: сколько денег приходит, сколько уходит на обязательное, сколько хотите отложить и сколько остаётся на жизнь.</p>
      <div class="row-actions"><button class="btn primary" data-action="go" data-tab="plan">Заполнить план</button>
      ${sum(getM(prevKey).income) > 0 ? '<button class="btn" data-action="copy-plan">Взять из прошлого месяца</button>' : ''}</div></div>`;
  }
  const pct = c.budget > 0 ? Math.min(100, (c.spent / c.budget) * 100) : (c.spent > 0 ? 100 : 0);
  html += `<div class="card">
    <div class="label">${c.hasPlan ? 'Осталось на траты' : 'Потрачено за месяц'}</div>
    <div class="big ${c.hasPlan && c.remaining < 0 ? 'neg' : ''}">${fmt(c.hasPlan ? c.remaining : c.spent)}</div>
    ${c.hasPlan ? `<div class="sub">Потрачено <span class="num">${fmt(c.spent)}</span> из <span class="num">${fmt(c.budget)}</span></div>
    <div class="bar"><i style="width:${pct}%;background:${c.remaining < 0 ? 'var(--bad)' : 'var(--ink)'}"></i></div>` : ''}
    ${c.hasPlan && c.daysLeft ? `<div class="perday"><span class="sub">Можно тратить в день · ${c.daysLeft} ${plural(c.daysLeft, 'день', 'дня', 'дней')}</span><b class="num">${fmt(Math.max(0, c.remaining) / c.daysLeft)}</b></div>` : ''}
    ${c.goal > 0 ? `<div class="perday"><span class="sub">Цель накоплений</span><span class="num">${fmt(c.goal)}</span></div>` : ''}
  </div>`;
  if (ui.month === monthKeyOf(todayStr())) {
    const td = Number(todayStr().slice(8));
    const up = paymentsFor(ui.month).filter(p => !p.paid && p.day && p.day <= td + 7);
    if (up.length) html += `<div class="card"><h2>Ближайшие платежи</h2>${up.map(p => { const st = payStatus(p, ui.month); return `<div class="plan-row pay"><button class="paybox" data-action="bill-paid" data-id="${esc(p.id)}" aria-label="Отметить оплату"></button><button class="nm" data-action="go-cal">${esc(p.name)}<small><span class="st ${st.cls}">${st.t}</span> · ${p.day} числа</small></button><span class="num">${fmt(p.amount)}</span></div>`; }).join('')}</div>`;
  }
  if (S.templates.length) html += `<div class="section-l">Быстрые траты — один тап</div>${quickChips(false)}`;
  html += `<div class="grid2">${CATS.map(cat => {
    const L = +S.settings.limits[cat.id] || 0; const v = c.by[cat.id]; const p = L ? v / L * 100 : 0;
    const cls = L ? (p >= 100 ? 'over' : p >= 80 ? 'warn' : '') : '';
    return `<button class="cat-card ${cls}" style="--c:var(--c-${cat.id});text-align:left" data-action="filter-go" data-cat="${cat.id}">
      <div class="n">${cat.name}</div><div class="a num">${fmt(v)}</div>
      <div class="p">${L ? `${Math.round(p)}% лимита ${short(L)}` : `${c.spent > 0 ? Math.round((v / c.spent) * 100) : 0}% трат`}</div>
      ${L ? `<div class="lim"><i style="width:${Math.min(100, p)}%"></i></div>` : ''}</button>`;
  }).join('')}</div>`;
  const ws = weeks(ui.month, c.entries);
  const t = todayStr(); const today = monthKeyOf(t) === ui.month ? Number(t.slice(8)) : -1;
  const mm = Number(ui.month.slice(5));
  const dayBudget = c.hasPlan && c.budget > 0 ? c.budget / c.dim : 0;
  html += `<div class="card"><h2>По неделям</h2>${ws.map((w, i) => {
    const wb = dayBudget * (w.end - w.start + 1);
    return `<div class="week ${today >= w.start && today <= w.end ? 'current' : ''}">
      <div class="week-h"><b>Неделя ${i + 1}</b><span>${w.start}–${w.end} ${MONTHS_SHORT[mm - 1]}</span></div>
      <div class="week-h" style="margin-top:2px"><span class="num" style="color:${wb && w.total > wb ? 'var(--bad)' : 'var(--ink)'}">${fmt(w.total)}</span>${wb ? `<span class="num">ориентир ${fmt(wb)}</span>` : ''}</div>
      ${catBar(w.by, Math.max(w.total, wb))}</div>`;
  }).join('')}</div>`;
  return html;
}

function viewEntries() {
  const c = calc(ui.month);
  const list = c.entries.filter(e => ui.filter === 'all' || e.cat === ui.filter)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.ts || 0) - (a.ts || 0));
  let html = `<div class="filters">
    <button class="chip ${ui.filter === 'all' ? 'on' : ''}" data-action="filter" data-cat="all">Все · ${fmt(c.spent)}</button>
    ${CATS.map(cat => `<button class="chip ${ui.filter === cat.id ? 'on' : ''}" data-action="filter" data-cat="${cat.id}"><span class="dot" style="--c:var(--c-${cat.id})"></span>${cat.name}</button>`).join('')}
  </div>`;
  if (!list.length) return html + `<div class="empty"><div class="k">簿</div><p>${c.entries.length ? 'В этой категории пока нет трат' : 'Записей за этот месяц пока нет.<br>Нажмите «+», чтобы добавить первую трату.'}</p></div>`;
  const groups = {};
  for (const e of list) (groups[e.date] ||= []).push(e);
  for (const d of Object.keys(groups)) {
    const items = groups[d];
    html += `<div class="day"><div class="day-h"><span>${dateLabel(d)}</span><span class="num">${fmt(sum(items))}</span></div><div class="list">
      ${items.map(e => {
        const subs = [e.note ? CAT[e.cat].name : '', e.rec ? '↻ регулярная' : '', e.oc ? `${fmtC(e.oa, e.oc)} по ${fmtNum(e.rate)}` : ''].filter(Boolean).join(' · ');
        return `<button class="item" data-action="edit" data-id="${esc(e.id)}" style="--c:var(--c-${e.cat})"><span class="dot"></span>
        <span class="t"><div>${esc(e.note) || CAT[e.cat].name}</div>${subs ? `<small>${esc(subs)}</small>` : ''}</span>
        <span class="num">${fmt(e.amount)}</span></button>`;
      }).join('')}
    </div></div>`;
  }
  return html;
}

function payRows(key) {
  return paymentsFor(key).map(p => { const st = payStatus(p, key); return `<div class="plan-row pay">
    <button class="paybox ${p.paid ? 'on' : ''}" data-action="bill-paid" data-id="${esc(p.id)}" aria-label="Отметить оплату">${p.paid ? '✓' : ''}</button>
    <button class="nm" data-action="plan-edit" data-kind="${p.bill ? 'bill' : 'fixed'}" data-id="${esc(p.id)}">${esc(p.name)}<small>${p.day ? `${p.day} числа` : 'без даты'}${p.bill ? ' · каждый месяц' : ''}${st.t ? ` · <span class="st ${st.cls}">${st.t}</span>` : ''}</small></button>
    <span class="num">${fmt(p.amount)}</span></div>`; }).join('');
}
function planToggle() { return `<div class="toggle"><button class="${ui.planMode !== 'cal' ? 'on' : ''}" data-action="plan-mode" data-m="budget">Бюджет</button><button class="${ui.planMode === 'cal' ? 'on' : ''}" data-action="plan-mode" data-m="cal">Календарь платежей</button></div>`; }
function viewPlan() {
  if (ui.planMode === 'cal') return planToggle() + viewCalendar();
  const m = getM(ui.month); const c = calc(ui.month);
  const prevKey = shiftMonth(ui.month, -1); const prev = S.months[prevKey];
  const canCopy = prev && (prev.income?.length || prev.fixed?.length || prev.goal);
  const rows = (arr, kind) => arr.length ? arr.map(x => `<div class="plan-row"><button class="nm" data-action="plan-edit" data-kind="${kind}" data-id="${esc(x.id)}">${esc(x.name)}</button><span class="num">${fmt(x.amount)}</span></div>`).join('')
    : `<p class="hint" style="margin:4px 0 8px">${kind === 'income' ? 'Зарплата, бонусы, подработка…' : 'Ипотека, аренда, кредиты, связь…'}</p>`;
  const L = S.settings.limits;
  const limSum = CATS.reduce((a, x) => a + (+L[x.id] || 0), 0);
  return planToggle() + `
  <div class="card"><h2>1. Сколько денег приходит?</h2>
    ${rows(m.income || [], 'income')}
    <div class="sumline"><button class="link" data-action="plan-add" data-kind="income">+ Добавить доход</button><span class="num">${fmt(c.income)}</span></div>
  </div>
  <div class="card"><h2>2. Обязательные платежи</h2>
    ${payRows(ui.month) || '<p class="hint" style="margin:4px 0 8px">Ипотека, аренда, кредиты, связь… Укажите число — платёж появится в календаре и будет повторяться каждый месяц.</p>'}
    <div class="sumline"><button class="link" data-action="plan-add" data-kind="fixed">+ Добавить платёж</button><span class="num">${fmt(c.fixed)}</span></div>
  </div>
  <div class="card"><h2>3. Сколько хочу отложить?</h2>
    <input class="input" id="goalInput" inputmode="decimal" placeholder="0" value="${m.goal ? fmtNum(m.goal) : ''}" autocomplete="off">
    ${c.income > 0 ? `<div class="row-actions" style="margin-top:8px">${[10, 20, 30].map(p => `<button class="btn small" data-action="goal-pct" data-p="${p}">${p}% дохода</button>`).join('')}</div>` : ''}
  </div>
  <div class="card eq"><h2>4. Остаётся на жизнь</h2>
    <div class="plan-row"><span class="nm">Доход</span><span class="num">${fmt(c.income)}</span></div>
    <div class="plan-row"><span class="nm">− Обязательные</span><span class="num">${fmt(c.fixed)}</span></div>
    <div class="plan-row"><span class="nm">− Накопления</span><span class="num">${fmt(c.goal)}</span></div>
    <div class="sumline"><span>Бюджет на траты</span><span class="num total" style="color:${c.budget < 0 ? 'var(--bad)' : 'inherit'}">${fmt(c.budget)}</span></div>
    ${c.budget > 0 ? `<p class="hint" style="margin:8px 0 0">≈ ${fmt(c.budget / c.dim)} в день · ${fmt(c.budget / c.dim * 7)} в неделю</p>` : ''}
  </div>
  ${canCopy ? `<button class="btn block" style="margin-bottom:12px" data-action="copy-plan">Скопировать план из ${MONTHS_GEN[Number(prevKey.slice(5)) - 1]}</button>` : ''}
  <div class="card limits"><h2>Лимиты по категориям</h2>
    <p class="hint">Действуют каждый месяц. Предупрежу при 80% и при превышении. Пусто — без лимита.</p>
    ${CATS.map(cat => `<div class="plan-row"><span class="nm"><span class="dot" style="--c:var(--c-${cat.id});display:inline-block;margin-right:8px"></span>${cat.name}</span>
      <input class="input" data-limit="${cat.id}" inputmode="decimal" placeholder="—" value="${L[cat.id] ? fmtNum(L[cat.id]) : ''}" autocomplete="off"></div>`).join('')}
    ${limSum ? `<div class="sumline"><span>Сумма лимитов</span><span class="num" style="color:${c.hasPlan && limSum > c.budget ? 'var(--bad)' : 'inherit'}">${fmt(limSum)}</span></div>
    ${c.hasPlan && limSum > c.budget ? '<p class="hint" style="margin:6px 0 0;color:var(--bad)">Лимиты больше бюджета на траты этого месяца</p>' : ''}` : ''}
  </div>
  <div class="card"><h2>Регулярные траты</h2>
    <p class="hint">Подписки, связь, спортзал — записываются в траты сами в нужный день месяца.</p>
    ${S.recurring.map(r => `<div class="plan-row"><span class="dot" style="--c:var(--c-${r.cat})"></span><button class="nm" data-action="rec-edit" data-id="${esc(r.id)}">${esc(r.name)} <span class="rec-day">· ${r.day} числа</span></button><span class="num">${fmt(r.amount)}</span></div>`).join('')}
    <div class="sumline"><button class="link" data-action="rec-add">+ Добавить регулярную трату</button><span class="num">${S.recurring.length ? fmt(sum(S.recurring)) : ''}</span></div>
  </div>`;
}

function viewCalendar() {
  const key = ui.month; const [y, mo] = key.split('-').map(Number); const dim = daysIn(key);
  const t = todayStr(); const today = monthKeyOf(t) === key ? Number(t.slice(8)) : (monthDiff(monthKeyOf(t), key) < 0 ? 99 : 0);
  const pays = paymentsFor(key);
  const recs = S.recurring.filter(r => r.from && r.from <= key).map(r => ({ name: r.name, day: Math.min(r.day || 1, dim) }));
  const spent = {}; S.entries.forEach(e => { if (e.date.startsWith(key)) { const d = Number(e.date.slice(8)); spent[d] = (spent[d] || 0) + e.amount; } });
  const lead = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  let cells = WD_SHORT.map(w => `<div class="cal-h">${w}</div>`).join('');
  for (let i = 0; i < lead; i++) cells += '<div></div>';
  for (let d = 1; d <= dim; d++) {
    const dp = pays.filter(p => p.day === d), dr = recs.filter(r => r.day === d);
    const dots = dp.map(p => `<i class="${p.paid ? 'paid' : d < today ? 'over' : ''}"></i>`).join('') + dr.map(() => '<i class="rec"></i>').join('');
    cells += `<button class="cal-d ${d === today ? 'today' : ''} ${d < today ? 'past' : ''}" data-action="cal-day" data-day="${d}"><b>${d}</b><span class="cal-dots">${dots}</span>${spent[d] ? `<small>${short(spent[d]).replace(' тыс', 'к').replace(' млн', 'м')}</small>` : ''}</button>`;
  }
  const total = sum(pays), paid = sum(pays.filter(p => p.paid));
  return `<div class="card"><div class="cal">${cells}</div>
    <div class="cal-legend"><span><i></i>платёж</span><span><i class="paid"></i>оплачен</span><span><i class="over"></i>просрочен</span><span><i class="rec"></i>регулярная трата</span></div></div>
    <div class="card"><h2>Платежи за ${MONTHS[mo - 1].toLowerCase()}</h2>
    ${pays.length ? payRows(key) : '<p class="hint">Пока нет. Нажмите на день в календаре, чтобы добавить ежемесячный платёж на это число.</p>'}
    <div class="sumline"><button class="link" data-action="plan-add" data-kind="fixed">+ Добавить платёж</button><span class="num">${pays.length ? `${fmt(paid)} из ${fmt(total)}` : ''}</span></div></div>`;
}
function daySheet(d) {
  const key = ui.month; const date = `${key}-${pad(d)}`;
  const pays = paymentsFor(key).filter(p => p.day === d);
  const recs = S.recurring.filter(r => r.from && r.from <= key && Math.min(r.day || 1, daysIn(key)) === d);
  const ents = S.entries.filter(e => e.date === date);
  openSheet(`${sheetHead(dateLabel(date))}
    ${pays.length ? `<div class="section-l">Платежи</div><div class="card" style="padding:4px 14px">${pays.map(p => { const st = payStatus(p, key); return `<div class="plan-row pay"><button class="paybox ${p.paid ? 'on' : ''}" data-action="bill-paid" data-id="${esc(p.id)}" data-reopen="${d}">${p.paid ? '✓' : ''}</button><button class="nm" data-action="plan-edit" data-kind="${p.bill ? 'bill' : 'fixed'}" data-id="${esc(p.id)}">${esc(p.name)}<small>${p.bill ? 'каждый месяц' : 'только в этом месяце'}${st.t ? ` · <span class="st ${st.cls}">${st.t}</span>` : ''}</small></button><span class="num">${fmt(p.amount)}</span></div>`; }).join('')}</div>` : ''}
    ${recs.length ? `<div class="section-l">Регулярные траты</div><div class="card" style="padding:4px 14px">${recs.map(r => `<div class="plan-row"><span class="dot" style="--c:var(--c-${r.cat})"></span><span class="nm">${esc(r.name)}</span><span class="num">${fmt(r.amount)}</span></div>`).join('')}</div>` : ''}
    ${ents.length ? `<div class="section-l">Траты за день · ${fmt(sum(ents))}</div><div class="list" style="margin-bottom:12px">${ents.map(e => `<button class="item" data-action="edit" data-id="${esc(e.id)}" style="--c:var(--c-${e.cat})"><span class="dot"></span><span class="t"><div>${esc(e.note) || CAT[e.cat].name}</div></span><span class="num">${fmt(e.amount)}</span></button>`).join('')}</div>` : ''}
    ${!pays.length && !recs.length && !ents.length ? '<p class="hint">В этот день ничего нет.</p>' : ''}
    <button class="btn primary block" data-action="plan-add" data-kind="fixed" data-day="${d}">+ Ежемесячный платёж на ${d} число</button>
    <button class="btn block" data-action="add-on-day" data-date="${date}">+ Трата за этот день</button>`);
}

function viewGoals() {
  const c = calc(ui.month);
  const cur = monthKeyOf(todayStr());
  const putThisMonth = S.goals.reduce((a, g) => a + g.deposits.filter(d => !d.init && d.date.startsWith(ui.month)).reduce((s, d) => s + d.amount, 0), 0);
  let html = '';
  if (S.goals.length && c.goal > 0) {
    const p = Math.max(0, Math.min(100, putThisMonth / c.goal * 100));
    html += `<div class="card"><div class="label">Отложено в копилки за ${MONTHS[Number(ui.month.slice(5)) - 1].toLowerCase()}</div>
      <div class="big" style="font-size:30px">${fmt(putThisMonth)}</div><div class="sub">из плана накоплений ${fmt(c.goal)}</div>
      <div class="bar"><i style="width:${p}%;background:var(--good)"></i></div></div>`;
  }
  if (!S.goals.length) html += `<div class="empty"><div class="k">⛁</div><p>Копилки помогают копить на конкретную цель:<br>квартира, отпуск, подушка безопасности.</p></div>`;
  for (const g of S.goals) {
    const saved = goalSaved(g); const p = g.target > 0 ? saved / g.target * 100 : 0; const left = Math.max(0, g.target - saved);
    const real = g.deposits.filter(d => !d.init);
    const months = real.map(d => monthKeyOf(d.date)).sort();
    const span = months.length ? Math.max(1, monthDiff(months[0], cur) + 1) : 0;
    const avg = span ? real.reduce((a, d) => a + d.amount, 0) / span : 0;
    let lines = [];
    if (g.deadline) {
      const ml = monthDiff(cur, g.deadline) + 1;
      lines.push(ml > 0 ? `До ${monthName(g.deadline, true)} нужно откладывать <b>${fmt(left / ml)}</b> в месяц` : `Срок (${monthName(g.deadline).toLowerCase()}) уже прошёл`);
    }
    if (left > 0 && avg > 0) { const mNeed = Math.ceil(left / avg); lines.push(`При текущем темпе (${fmt(avg)} в месяц) — к <b>${monthName(shiftMonth(cur, mNeed)).toLowerCase()}</b>`); }
    if (left <= 0 && g.target > 0) lines = ['Цель достигнута 🎉'];
    html += `<div class="card goal ${left <= 0 && g.target > 0 ? 'done' : ''}">
      <div class="goal-h"><h2>${esc(g.name)}</h2><span class="pct">${Math.round(p)}%</span></div>
      <div class="bar"><i style="width:${Math.max(0, Math.min(100, p))}%"></i></div>
      <div class="goal-h" style="margin-bottom:6px"><b class="num">${fmt(saved)}</b><span class="sub num">из ${fmt(g.target)}</span></div>
      <div class="meta">${lines.join('<br>') || 'Пополните копилку, чтобы увидеть прогноз'}</div>
      <div class="row-actions"><button class="btn primary small" data-action="deposit" data-id="${esc(g.id)}" data-sign="1">+ Пополнить</button>
        <button class="btn small" data-action="deposit" data-id="${esc(g.id)}" data-sign="-1">− Снять</button>
        <button class="btn small" data-action="goal-edit" data-id="${esc(g.id)}" style="margin-left:auto">Изменить</button></div>
    </div>`;
  }
  return html + `<button class="btn block" data-action="goal-add">+ Новая копилка</button>`;
}

function donut(by, total) {
  const r = 42, C = 2 * Math.PI * r; let off = 0;
  const segs = total > 0 ? CATS.map(c => { const len = (by[c.id] / total) * C; const s = `<circle r="${r}" cx="55" cy="55" fill="none" stroke="var(--c-${c.id})" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 55 55)"/>`; off += len; return len > 0 ? s : ''; }).join('') : '';
  return `<svg width="110" height="110" viewBox="0 0 110 110"><circle r="${r}" cx="55" cy="55" fill="none" stroke="var(--line)" stroke-width="16"/>${segs}</svg>`;
}
function viewReview() {
  const tg = `<div class="toggle"><button class="${ui.reviewMode === 'month' ? 'on' : ''}" data-action="review-mode" data-m="month">Месяц</button><button class="${ui.reviewMode === 'year' ? 'on' : ''}" data-action="review-mode" data-m="year">Год</button></div>`;
  return tg + (ui.reviewMode === 'year' ? viewYear() : viewMonthReview());
}
function viewMonthReview() {
  const c = calc(ui.month); const m = getM(ui.month); const p = calc(shiftMonth(ui.month, -1));
  let verdict = '';
  if (c.hasPlan && c.daysLeft) verdict = `Месяц ещё идёт: в бюджете осталось ${fmt(c.remaining)}. Итог по накоплениям будет в конце месяца.`;
  else if (c.hasPlan) {
    const diff = c.saved - c.goal;
    verdict = c.goal > 0 ? (diff >= 0 ? `Цель накоплений выполнена${diff > 0 ? `, сверху ещё ${fmt(diff)}` : ''} 🎉` : `До цели накоплений не хватило ${fmt(-diff)}`)
      : (c.saved >= 0 ? `Осталось ${fmt(c.saved)}` : `Перерасход ${fmt(-c.saved)}`);
  }
  return `
  <div class="card"><h2>Траты за месяц</h2>
    <div class="donut-wrap">${donut(c.by, c.spent)}
      <div class="legend">${CATS.map(cat => {
        const d = c.by[cat.id] - p.by[cat.id];
        return `<div><span class="dot" style="--c:var(--c-${cat.id})"></span>${cat.name}<span class="num">${fmt(c.by[cat.id])}</span></div>
        ${p.spent > 0 && d !== 0 ? `<div style="margin:-6px 0 0 18px;font-size:12px" class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))} к прошлому месяцу</div>` : ''}`;
      }).join('')}</div>
    </div>
  </div>
  <div class="card"><h2>Баланс</h2>
    <div class="kv"><span>Доход</span><span class="num">${fmt(c.income)}</span></div>
    <div class="kv"><span>Обязательные платежи</span><span class="num">${fmt(c.fixed)}</span></div>
    <div class="kv"><span>Траты</span><span class="num">${fmt(c.spent)}</span></div>
    <div class="kv" style="border-top:1px solid var(--line);margin-top:4px;padding-top:10px"><span>${c.daysLeft ? 'Свободно сейчас' : 'Отложено фактически'}</span><b class="num" style="color:${c.saved < 0 ? 'var(--bad)' : 'var(--good)'}">${fmt(c.saved)}</b></div>
    ${c.goal > 0 ? `<div class="kv"><span>Цель</span><span class="num">${fmt(c.goal)}</span></div>` : ''}
    ${verdict ? `<p class="verdict">${verdict}</p>` : '<p class="hint" style="margin:8px 0 0">Заполните план месяца, чтобы видеть результат накоплений.</p>'}
  </div>
  <div class="card"><h2>Размышления</h2>
    <p class="hint">В конце месяца ответьте себе честно — это главная часть Kakeibo.</p>
    ${QUESTIONS.map(([k, q]) => `<div class="field"><div class="q">${q}</div><textarea class="input" data-refl="${k}" placeholder="Пара предложений…">${esc(m.reflection?.[k] || '')}</textarea></div>`).join('')}
  </div>`;
}
function viewYear() {
  const y = ui.month.slice(0, 4); const cur = monthKeyOf(todayStr());
  const rows = []; let tSpent = 0, tIncome = 0, tSaved = 0, nSpent = 0; const tBy = { need: 0, want: 0, culture: 0, extra: 0 };
  for (let i = 1; i <= 12; i++) {
    const k = `${y}-${pad(i)}`; const c = calc(k);
    rows.push({ k, i, c, done: monthDiff(k, cur) > 0 });
    tSpent += c.spent; tIncome += c.income; if (c.spent > 0) nSpent++;
    CATS.forEach(x => { tBy[x.id] += c.by[x.id]; });
    if (c.hasPlan && monthDiff(k, cur) >= 0) tSaved += c.saved;
  }
  const max = Math.max(1, ...rows.map(r => r.c.spent));
  const W = 340, H = 150, bw = 18, gap = (W - 12 * bw) / 12;
  let bars = '';
  rows.forEach((r, idx) => {
    const x = gap / 2 + idx * (bw + gap); let yy = H - 18;
    CATS.forEach(cat => { const h = r.c.by[cat.id] / max * (H - 30); if (h > 0) { yy -= h; bars += `<rect x="${x.toFixed(1)}" y="${yy.toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" fill="var(--c-${cat.id})"/>`; } });
    if (r.c.spent > 0) bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${(yy - 3).toFixed(1)}" text-anchor="middle">${short(r.c.spent).replace(' млн', 'м').replace(' тыс', 'к').replace(' млрд', 'B')}</text>`;
    bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" ${r.k === cur ? 'style="fill:var(--accent);font-weight:700"' : ''}>${MONTHS_NOM_SHORT[idx]}</text>`;
  });
  const topCat = CATS.slice().sort((a, b) => tBy[b.id] - tBy[a.id])[0];
  const goalsSaved = S.goals.reduce((a, g) => a + g.deposits.filter(d => !d.init && d.date.startsWith(y)).reduce((s, d) => s + d.amount, 0), 0);
  const data = rows.filter(r => r.c.spent > 0 || r.c.hasPlan);
  return `
  <div class="card"><h2>Траты по месяцам</h2>
    <svg class="ychart" viewBox="0 0 ${W} ${H}">${bars}</svg>
    <div class="legend" style="flex-direction:row;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:12px">${CATS.map(c => `<div><span class="dot" style="--c:var(--c-${c.id})"></span>${c.name}</div>`).join('')}</div>
  </div>
  <div class="card"><h2>${y} год</h2>
    <div class="kv"><span>Доход</span><span class="num">${fmt(tIncome)}</span></div>
    <div class="kv"><span>Траты</span><span class="num">${fmt(tSpent)}</span></div>
    <div class="kv"><span>В среднем в месяц</span><span class="num">${fmt(nSpent ? tSpent / nSpent : 0)}</span></div>
    ${tSpent ? `<div class="kv"><span>Больше всего на</span><span>${topCat.name} · ${Math.round(tBy[topCat.id] / tSpent * 100)}%</span></div>` : ''}
    <div class="kv" style="border-top:1px solid var(--line);margin-top:4px;padding-top:10px"><span>Отложено за год</span><b class="num ${tSaved < 0 ? 'negc' : 'pos'}">${fmt(tSaved)}</b></div>
    ${S.goals.length ? `<div class="kv"><span>Положено в копилки</span><span class="num">${fmt(goalsSaved)}</span></div>` : ''}
  </div>
  ${data.length ? `<div class="card"><h2>По месяцам</h2><table class="ytable"><tr><th>Месяц</th><th>Траты</th><th>Отложено</th></tr>
    ${data.map(r => `<tr><td>${MONTHS[r.i - 1]}</td><td>${short(r.c.spent)}</td><td class="${r.c.hasPlan ? (r.c.saved < 0 ? 'negc' : 'pos') : ''}">${r.c.hasPlan ? short(r.c.saved) + (r.done ? '' : '*') : '—'}</td></tr>`).join('')}
  </table><p class="hint" style="margin:8px 0 0">Отложено = доход − обязательные − траты. * месяц ещё идёт, «—» — нет плана.</p></div>` : ''}`;
}

/* ---------- установка ---------- */
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; if (ui.tab === 'overview') render(); });
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
function installHint() {
  let dismissed = false; try { dismissed = localStorage.getItem('kakeibo.hideInstall') === '1'; } catch (e) {}
  if (isStandalone() || dismissed) return '';
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const text = deferredPrompt ? 'Установите Kakeibo на главный экран — будет открываться как обычное приложение и работать без интернета.'
    : ios ? 'Чтобы установить: в Safari нажмите «Поделиться» (квадрат со стрелкой ↑) → «На экран „Домой“».'
    : 'Чтобы установить: меню браузера ⋮ → «Добавить на главный экран».';
  return `<div class="card notice"><p>${text}</p><div class="row-actions">
    ${deferredPrompt ? '<button class="btn primary small" data-action="install">Установить</button>' : ''}
    <button class="btn small" data-action="hide-install">Скрыть</button></div></div>`;
}

/* ---------- шторки ---------- */
function openSheet(html) {
  const sh = $('#sheet'); sh.innerHTML = html;
  $('#backdrop').classList.add('open'); sh.classList.add('open'); sh.scrollTop = 0; document.body.classList.add('sheet-open');
  sh.querySelectorAll('[data-amount]').forEach(bindAmountFormat);
}
function closeSheet() { $('#backdrop').classList.remove('open'); $('#sheet').classList.remove('open'); document.body.classList.remove('sheet-open'); document.activeElement?.blur?.(); }
function sheetHead(title) { return `<div class="sheet-h"><h3>${title}</h3><button class="icon-btn" data-action="close" aria-label="Закрыть">✕</button></div>`; }
function catPicker(sel) {
  return `<div class="catpick">${CATS.map(c => `<button data-action="pick-cat" data-cat="${c.id}" class="${c.id === sel ? 'on' : ''}" style="--c:var(--c-${c.id})"><b><span class="dot"></span>${c.name}</b><small>${c.hint}</small></button>`).join('')}</div><input type="hidden" id="fCat" value="${sel}">`;
}
function bindAmountFormat(el) {
  if (el.dataset.bound) return; el.dataset.bound = '1';
  el.addEventListener('input', () => {
    let v = el.value.replace(/[^\d.,]/g, '');
    const i = v.search(/[.,]/);
    let intPart = i >= 0 ? v.slice(0, i) : v;
    const frac = i >= 0 ? ',' + v.slice(i + 1).replace(/[.,]/g, '').slice(0, 4) : '';
    intPart = intPart.replace(/^0+(?=\d)/, '');
    el.value = (intPart ? Number(intPart).toLocaleString('ru-RU') : (frac ? '0' : '')) + frac;
  });
}

/* --- трата --- */
let rates = LS.get('kakeibo.rates', null);
const sheetState = { cur: null };
async function loadRates() {
  const base = codeOf(S.settings.currency); if (!base) return;
  if (rates && rates.base === base && rates.date === todayStr()) return;
  let r = null;
  if (base === 'UZS') {
    try { const j = await (await fetch('https://cbu.uz/ru/arkhiv-kursov-valyut/json/', { cache: 'no-store' })).json(); r = { _src: 'курс ЦБ РУз' }; j.forEach(x => { r[x.Ccy] = parseFloat(x.Rate) / (parseFloat(x.Nominal) || 1); }); if (!r.USD) r = null; } catch (e) { r = null; }
  }
  if (!r) {
    try { const j = await (await fetch('https://open.er-api.com/v6/latest/' + base)).json(); if (j.result === 'success') { r = { _src: 'рыночный курс' }; for (const [k, v] of Object.entries(j.rates)) if (v) r[k] = 1 / v; } } catch (e) {}
  }
  if (r) { rates = { base, date: todayStr(), r }; LS.set('kakeibo.rates', rates); }
}
function rateFor(sym) {
  const code = codeOf(sym);
  if (rates && rates.base === codeOf(S.settings.currency) && rates.r[code]) return { v: Math.round(rates.r[code] * 100) / 100, src: rates.r._src + (rates.date === todayStr() ? '' : ' от ' + rates.date) };
  const manual = LS.get('kakeibo.manualRates', {})[sym];
  if (manual) return { v: manual, src: 'ваш прошлый курс' };
  return { v: 0, src: '' };
}
function foreignList() { return ['$', '€', '₽'].filter(s => s !== S.settings.currency); }

function entrySheet(id, presetDate) {
  const e = id ? S.entries.find(x => x.id === id) : null;
  if (id && !e) return;
  const notes = [...new Set(S.entries.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(x => x.note).filter(Boolean))].slice(0, 40);
  const cat = e ? e.cat : ui.lastCat;
  const date = e ? e.date : presetDate || (ui.month === monthKeyOf(todayStr()) ? todayStr() : `${ui.month}-01`);
  const base = S.settings.currency;
  sheetState.cur = e?.oc || base;
  openSheet(`${sheetHead(e ? 'Изменить трату' : 'Новая трата')}
    ${!e && S.templates.length ? `<div class="section-l">Быстро — один тап</div>${quickChips(true)}` : ''}
    <div class="seg" id="curSeg">${[base, ...foreignList()].map(s => `<button data-action="pick-cur" data-cur="${esc(s)}" class="${s === sheetState.cur ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>
    <input class="amount-input" id="fAmount" data-amount inputmode="decimal" placeholder="0" autocomplete="off" value="${e ? fmtNum(e.oc ? e.oa : e.amount) : ''}">
    <div class="conv" id="conv" data-rate="${e?.oc ? e.rate : ''}"></div>
    ${catPicker(cat)}
    <div class="field"><input class="input" id="fNote" list="notesList" placeholder="Комментарий (необязательно)" value="${esc(e?.note || '')}" autocomplete="off">
      <datalist id="notesList">${notes.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
    <div class="field"><input class="input" id="fDate" type="date" value="${date}"></div>
    ${!e ? '<label class="check"><input type="checkbox" id="fTpl"> Сделать быстрой кнопкой</label>' : ''}
    <input type="hidden" id="fId" value="${e ? esc(e.id) : ''}">
    <button class="btn primary block" data-action="save-entry">Сохранить</button>
    ${e ? '<button class="btn block danger" data-action="delete-entry">Удалить</button>' : ''}`);
  updConv();
  $('#fAmount').addEventListener('input', updConv);
  if (!e) $('#fAmount').focus();
  loadRates().then(() => { const box = $('#conv'); if (box && box.dataset.auto === '1' && !box.dataset.rate) { box.innerHTML = ''; box.dataset.auto = ''; updConv(); } });
}
function updConv() {
  const box = $('#conv'); if (!box) return;
  const base = S.settings.currency;
  if (sheetState.cur === base) { box.innerHTML = `<span>${esc(base)}</span>`; return; }
  if (!box.querySelector('#fRate')) {
    let src = box.dataset.rate ? 'курс этой траты' : '';
    if (!box.dataset.rate) { const r = rateFor(sheetState.cur); if (r.v) { box.dataset.rate = r.v; src = r.src; } else box.dataset.auto = '1'; }
    box.innerHTML = `<span>1 ${esc(sheetState.cur)} =</span><input class="input" id="fRate" data-amount inputmode="decimal" value="${box.dataset.rate ? fmtNum(+box.dataset.rate) : ''}" placeholder="курс"><span>${esc(base)}</span>
      <div style="width:100%;text-align:center"><span id="convRes"></span> <small id="convSrc" style="opacity:.75">${src ? '· ' + esc(src) : ''}</small></div>`;
    const ri = $('#fRate'); bindAmountFormat(ri);
    ri.addEventListener('input', () => { box.dataset.rate = parseAmount(ri.value) || ''; box.dataset.auto = ''; $('#convSrc').textContent = '· ваш курс'; updRes(); });
  }
  updRes();
  function updRes() { const a = parseAmount($('#fAmount').value); $('#convRes').innerHTML = `= <b>${fmt(roundBase(a * (+box.dataset.rate || 0)))}</b>`; }
}
function saveEntry() {
  const raw = parseAmount($('#fAmount').value);
  if (raw <= 0) { toast('Введите сумму'); $('#fAmount').focus(); return; }
  const base = S.settings.currency; const foreign = sheetState.cur !== base;
  const rate = foreign ? +$('#conv').dataset.rate : 0;
  if (foreign && !(rate > 0)) { toast('Укажите курс'); $('#fRate')?.focus(); return; }
  const amount = foreign ? roundBase(raw * rate) : raw;
  const date = $('#fDate').value || todayStr();
  const cat = $('#fCat').value; const note = $('#fNote').value.trim().slice(0, 120); const id = $('#fId').value;
  let e, added;
  if (id) { e = S.entries.find(x => x.id === id); added = e.cat === cat ? amount - e.amount : amount; Object.assign(e, { amount, date, cat, note }); }
  else { e = { id: uid(), date, cat, amount, note, ts: now() }; S.entries.push(e); added = amount; }
  if (foreign) { e.oc = sheetState.cur; e.oa = raw; e.rate = rate; const mr = LS.get('kakeibo.manualRates', {}); mr[sheetState.cur] = rate; LS.set('kakeibo.manualRates', mr); }
  else { delete e.oc; delete e.oa; delete e.rate; }
  touch('entry', e);
  if (!id && $('#fTpl')?.checked) { const t = { id: uid(), name: note || CAT[cat].name, amount, cat }; S.templates.push(t); touch('template', t); }
  ui.lastCat = cat; try { localStorage.setItem('kakeibo.lastCat', cat); } catch (er) {}
  save(); closeSheet();
  ui.month = monthKeyOf(date);
  render();
  const lm = limitMsg(cat, monthKeyOf(date), added);
  toast(lm || (id ? 'Изменено' : `Записано: ${fmt(amount)}`), null, null, lm ? 3500 : 2000);
}
function quickAdd(tid) {
  const t = S.templates.find(x => x.id === tid); if (!t) return;
  const date = todayStr();
  const e = { id: uid(), date, cat: t.cat, amount: t.amount, note: t.name, ts: now() };
  S.entries.push(e); touch('entry', e); save(); closeSheet();
  ui.month = monthKeyOf(date); render();
  const lm = limitMsg(t.cat, ui.month, t.amount);
  toast(`${lm ? lm + ' · ' : '✓ '}${t.name} · ${fmt(t.amount)}`, 'Отменить', () => { removeItem('entry', e.id); save(); render(); toast('Отменено'); }, 4000);
}

/* --- шаблоны --- */
function templatesSheet() {
  openSheet(`${sheetHead('Быстрые траты')}
    <p class="hint">Кнопки на главном экране и в окне новой траты: один тап — и трата записана на сегодня.</p>
    ${S.templates.length ? `<div class="list" style="margin-bottom:12px">${S.templates.map(t => `<button class="item" data-action="tpl-edit" data-id="${esc(t.id)}" style="--c:var(--c-${t.cat})"><span class="dot"></span><span class="t"><div>${esc(t.name)}</div><small>${CAT[t.cat].name}</small></span><span class="num">${fmt(t.amount)}</span></button>`).join('')}</div>` : ''}
    <button class="btn primary block" data-action="tpl-add">+ Добавить кнопку</button>`);
}
function templateSheet(id) {
  const t = id ? S.templates.find(x => x.id === id) : null;
  openSheet(`${sheetHead(t ? 'Быстрая трата' : 'Новая быстрая трата')}
    <div class="field"><label>Название</label><input class="input" id="tName" placeholder="Кофе" value="${esc(t?.name || '')}"></div>
    <div class="field"><label>Сумма, ${esc(S.settings.currency)}</label><input class="input" id="tAmount" data-amount inputmode="decimal" placeholder="0" value="${t ? fmtNum(t.amount) : ''}" autocomplete="off"></div>
    ${catPicker(t?.cat || ui.lastCat)}
    <input type="hidden" id="tId" value="${t ? esc(t.id) : ''}">
    <button class="btn primary block" data-action="tpl-save">Сохранить</button>
    ${t ? '<button class="btn block danger" data-action="tpl-del">Удалить</button>' : ''}
    <button class="btn block" data-action="templates">← Все быстрые траты</button>`);
  if (!t) $('#tName').focus();
}

/* --- план --- */
function planSheet(kind, id, presetDay) {
  const m = getM(ui.month);
  const bill = kind === 'bill' ? S.bills.find(x => x.id === id) : null;
  const item = bill ? { name: bill.name, amount: billAmount(bill, ui.month), day: bill.day } : id ? (m[kind] || []).find(x => x.id === id) : null;
  const pay = kind !== 'income';
  const title = kind === 'income' ? (item ? 'Доход' : 'Новый доход') : (item ? 'Обязательный платёж' : 'Новый обязательный платёж');
  const day = item?.day || presetDay || Number(todayStr().slice(8));
  openSheet(`${sheetHead(title)}
    <div class="field"><label>Название</label><input class="input" id="pName" placeholder="${kind === 'income' ? 'Зарплата' : 'Ипотека'}" value="${esc(item?.name || '')}"></div>
    ${pay ? `<div class="two"><div class="field"><label>Сумма, ${esc(S.settings.currency)}</label><input class="input" id="pAmount" data-amount inputmode="decimal" placeholder="0" value="${item ? fmtNum(item.amount) : ''}" autocomplete="off"></div>
      <div class="field"><label>Число оплаты</label><input class="input" id="pDay" type="number" inputmode="numeric" min="1" max="31" value="${day}"></div></div>
      ${!item ? `<label class="check"><input type="checkbox" id="pRepeat" checked> Каждый месяц (с ${MONTHS_GEN[Number(ui.month.slice(5)) - 1]})</label>` : bill ? `<p class="hint">Ежемесячный платёж с ${monthName(bill.from, true)}. Новая сумма будет действовать с ${monthName(ui.month, true)}, прошлые месяцы не изменятся.</p>` : '<p class="hint">Разовый платёж только в этом месяце.</p>'}`
    : `<div class="field"><label>Сумма в месяц, ${esc(S.settings.currency)}</label><input class="input" id="pAmount" data-amount inputmode="decimal" placeholder="0" value="${item ? fmtNum(item.amount) : ''}" autocomplete="off"></div>`}
    <input type="hidden" id="pKind" value="${kind}"><input type="hidden" id="pId" value="${id ? esc(id) : ''}">
    <button class="btn primary block" data-action="save-plan">Сохранить</button>
    ${item ? `<button class="btn block danger" data-action="delete-plan">${bill ? 'Больше не платить (с этого месяца)' : 'Удалить'}</button>` : ''}`);
  if (!item) $('#pName').focus();
}

/* --- регулярные --- */
function recSheet(id) {
  const r = id ? S.recurring.find(x => x.id === id) : null;
  const today = Number(todayStr().slice(8));
  openSheet(`${sheetHead(r ? 'Регулярная трата' : 'Новая регулярная трата')}
    <div class="field"><label>Название</label><input class="input" id="rName" placeholder="Мобильная связь, подписка…" value="${esc(r?.name || '')}"></div>
    <div class="two"><div class="field"><label>Сумма, ${esc(S.settings.currency)}</label><input class="input" id="rAmount" data-amount inputmode="decimal" placeholder="0" value="${r ? fmtNum(r.amount) : ''}" autocomplete="off"></div>
      <div class="field"><label>Число месяца</label><input class="input" id="rDay" type="number" inputmode="numeric" min="1" max="31" value="${r?.day || today}"></div></div>
    ${catPicker(r?.cat || 'need')}
    ${!r ? '<label class="check"><input type="checkbox" id="rNow"> Уже списалось в этом месяце — записать и за этот месяц</label>' : '<p class="hint">Изменения действуют для следующих списаний. Уже записанные траты можно поправить во вкладке «Записи».</p>'}
    <input type="hidden" id="rId" value="${r ? esc(r.id) : ''}">
    <button class="btn primary block" data-action="rec-save">Сохранить</button>
    ${r ? '<button class="btn block danger" data-action="rec-del">Удалить</button>' : ''}`);
  if (!r) $('#rName').focus();
}

/* --- копилки --- */
function goalSheet(id) {
  const g = id ? S.goals.find(x => x.id === id) : null;
  openSheet(`${sheetHead(g ? 'Копилка' : 'Новая копилка')}
    <div class="field"><label>Название</label><input class="input" id="gName" placeholder="Подушка безопасности" value="${esc(g?.name || '')}"></div>
    <div class="field"><label>Сколько нужно накопить, ${esc(S.settings.currency)}</label><input class="input" id="gTarget" data-amount inputmode="decimal" placeholder="0" value="${g ? fmtNum(g.target) : ''}" autocomplete="off"></div>
    <div class="field"><label>К какому месяцу (необязательно)</label><input class="input" id="gDeadline" type="month" value="${g?.deadline || ''}"></div>
    ${!g ? `<div class="field"><label>Уже накоплено (необязательно)</label><input class="input" id="gStart" data-amount inputmode="decimal" placeholder="0" autocomplete="off"></div>` : ''}
    ${g && g.deposits.length ? `<div class="section-l" style="margin-top:6px">История</div><div class="list" style="margin-bottom:12px">${g.deposits.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30).map(d => `<button class="item" data-action="dep-del" data-goal="${esc(g.id)}" data-id="${esc(d.id)}"><span class="t"><div>${d.init ? 'Начальная сумма' : dateLabel(d.date)}</div><small>нажмите, чтобы удалить</small></span><span class="num ${d.amount < 0 ? 'negc' : 'pos'}">${d.amount > 0 ? '+' : ''}${fmt(d.amount)}</span></button>`).join('')}</div>` : ''}
    <input type="hidden" id="gId" value="${g ? esc(g.id) : ''}">
    <button class="btn primary block" data-action="goal-save">Сохранить</button>
    ${g ? '<button class="btn block danger" data-action="goal-del">Удалить копилку</button>' : ''}`);
  if (!g) $('#gName').focus();
}
function depositSheet(id, sign) {
  const g = S.goals.find(x => x.id === id); if (!g) return;
  openSheet(`${sheetHead(sign > 0 ? `Пополнить «${esc(g.name)}»` : `Снять из «${esc(g.name)}»`)}
    <input class="amount-input" id="dAmount" data-amount inputmode="decimal" placeholder="0" autocomplete="off">
    <div class="amount-cur">${esc(S.settings.currency)}</div>
    <div class="field"><input class="input" id="dDate" type="date" value="${todayStr()}"></div>
    <input type="hidden" id="dGoal" value="${esc(id)}"><input type="hidden" id="dSign" value="${sign}">
    <button class="btn primary block" data-action="dep-save">${sign > 0 ? 'Пополнить' : 'Снять'}</button>`);
  $('#dAmount').focus();
}

/* --- настройки --- */
function settingsSheet() {
  const pin = LS.get('kakeibo.pin', null);
  openSheet(`${sheetHead('Настройки')}
    <div class="settings-group"><div class="label" style="margin-bottom:8px">Синхронизация</div><div id="syncBox">${syncBoxHtml()}</div></div>
    <div class="settings-group"><div class="label" style="margin-bottom:8px">Быстрые траты</div>
      <button class="btn" data-action="templates">⚡︎ Кнопки быстрых трат · ${S.templates.length}</button></div>
    <div class="settings-group"><div class="label" style="margin-bottom:8px">Код-пароль</div>
      <p class="hint">Код спрашивается при открытии приложения на этом телефоне.</p>
      ${pin ? '<button class="btn" data-action="pin-change">🔒 Сменить код</button><button class="btn danger" data-action="pin-off">Отключить код</button>' : '<button class="btn" data-action="pin-set">🔒 Включить код из 4 цифр</button>'}</div>
    <div class="settings-group"><div class="field"><label>Основная валюта</label>
      <select class="input" id="curSel">${CURS.map(c => `<option ${c.s === S.settings.currency ? 'selected' : ''}>${c.s}</option>`).join('')}</select></div></div>
    <div class="settings-group"><div class="label" style="margin-bottom:8px">Резервная копия</div>
      <button class="btn" data-action="export-json">⬇︎ Сохранить копию (JSON)</button>
      <button class="btn" data-action="export-csv">⬇︎ Выгрузить траты в CSV (Excel)</button>
      <button class="btn" data-action="import">⬆︎ Восстановить из копии</button>
      <p class="hint" style="margin-top:4px">Записей: ${S.entries.length} · месяцев с планом: ${Object.keys(S.months).length}</p></div>
    <div class="settings-group about"><div class="label" style="margin-bottom:8px">О методе</div>
      <b>Kakeibo (家計簿)</b> — японская «книга домашних расходов», придуманная Хани Мотоко в 1904 году. В начале месяца вы планируете доход, обязательные платежи и сумму накоплений. Каждую трату записываете вручную в одну из четырёх категорий. В конце месяца — честно отвечаете себе, что получилось и что улучшить.</div>
    <div class="settings-group"><button class="btn danger" data-action="wipe">Удалить все данные</button></div>`);
}
function syncBoxHtml() {
  if (!session) return `<p class="hint">Войдите, чтобы данные хранились в облаке и были одинаковыми на нескольких телефонах. Для общего бюджета с женой — войдите под одним аккаунтом на обоих телефонах.</p>
    <div class="field"><input class="input" id="sEmail" type="email" autocomplete="username" placeholder="Почта" value="${esc(LS.get('kakeibo.lastEmail', ''))}"></div>
    <div class="field"><input class="input" id="sPass" type="password" autocomplete="current-password" placeholder="Пароль (не меньше 6 символов)"></div>
    <div class="two"><button class="btn primary" data-action="sync-login">Войти</button><button class="btn" data-action="sync-signup">Создать аккаунт</button></div>
    <p class="hint" id="syncMsg" style="margin-top:8px">${syncState === 'auth' ? 'Сессия истекла — войдите заново.' : ''}</p>`;
  const st = { ok: 'Синхронизировано', sync: 'Синхронизация…', error: 'Ошибка — повторю позже', offline: 'Нет интернета — синхронизирую позже', idle: 'Готово' }[syncState] || '';
  const last = meta.last ? new Date(meta.last).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const pending = Object.keys(meta.dirty).length;
  return `<p style="margin:0 0 4px;font-size:15px">☁︎ <b>${esc(session.email || '')}</b></p>
    <p class="hint">${st} · последняя: ${last}${pending ? ` · ждут отправки: ${pending}` : ''}</p>
    <div class="two"><button class="btn" data-action="sync-now">↻ Синхронизировать</button><button class="btn danger" data-action="sync-logout">Выйти</button></div>`;
}

/* ---------- синхронизация ---------- */
let syncState = 'idle', syncing = false, syncTimer = null, refreshing = null;
function updSync() {
  const d = $('#syncDot'); if (d) d.className = 'sync-dot ' + (session || syncState === 'auth' ? syncState : '');
  const b = $('#syncBox'); if (b && !b.querySelector('#sEmail')) b.innerHTML = syncBoxHtml();
}
function authErr(j, status) {
  const code = j.error_code || j.error || ''; const msg = j.msg || j.error_description || j.message || '';
  const map = { invalid_credentials: 'Неверная почта или пароль', invalid_grant: 'Неверная почта или пароль', email_not_confirmed: 'Подтвердите почту по ссылке из письма, затем нажмите «Войти»', user_already_exists: 'Такой аккаунт уже есть — нажмите «Войти»', weak_password: 'Пароль слишком простой — минимум 6 символов', over_email_send_rate_limit: 'Слишком много писем — попробуйте через минуту', validation_failed: 'Проверьте почту и пароль', signup_disabled: 'Регистрация отключена в настройках Supabase' };
  const e = new Error(map[code] || msg || 'Ошибка входа'); e.status = status; e.code = code; return e;
}
async function authCall(grant, body) {
  const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=${grant}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw authErr(j, r.status);
  return j;
}
function setSession(j) {
  session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(now() / 1000) + (j.expires_in || 3600), email: j.user?.email || session?.email, user_id: j.user?.id || session?.user_id };
  LS.set('kakeibo.session', session);
}
async function refreshSession() {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try { setSession(await authCall('refresh_token', { refresh_token: session.refresh_token })); }
    catch (e) { if (e.status && e.status < 500) { session = null; LS.del('kakeibo.session'); syncState = 'auth'; } throw e; }
    finally { refreshing = null; }
  })();
  return refreshing;
}
async function api(path, opts = {}, retry = true) {
  if (!session) throw new Error('nosession');
  if (session.expires_at - 60 < now() / 1000) await refreshSession();
  const r = await fetch(SB_URL + path, { ...opts, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (r.status === 401 && retry) { await refreshSession(); return api(path, opts, false); }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r;
}
function applyRemote(row) {
  const key = row.kind + ':' + row.id;
  const loc = getItem(row.kind, row.id);
  const lu = Math.max(loc?.u || 0, S.tomb[key] || 0);
  if (!(row.u > lu)) return false;
  if (row.deleted) {
    if (row.kind === 'month') delete S.months[row.id];
    else if (KINDS[row.kind]) S[KINDS[row.kind]] = S[KINDS[row.kind]].filter(x => x.id !== row.id);
    else return false;
    S.tomb[key] = row.u;
  } else {
    const d = row.data; if (!d || typeof d !== 'object') return false;
    d.u = row.u;
    if (row.kind === 'settings') { if (row.id !== 'main') return false; S.settings = normalize({ settings: d }).settings; S.settings.u = row.u; }
    else if (row.kind === 'month') { d.income ||= []; d.fixed ||= []; d.reflection ||= {}; d.paid ||= {}; S.months[row.id] = d; }
    else if (KINDS[row.kind]) {
      if (row.kind === 'entry' && !(d.date && CAT[d.cat] && isFinite(d.amount))) return false;
      if (row.kind === 'goal') d.deposits = Array.isArray(d.deposits) ? d.deposits : []; if (row.kind === 'bill') d.amounts = Array.isArray(d.amounts) ? d.amounts : [];
      d.id = row.id; const a = S[KINDS[row.kind]]; const i = a.findIndex(x => x.id === row.id); if (i >= 0) a[i] = d; else a.push(d);
    } else return false;
    delete S.tomb[key];
  }
  delete meta.dirty[key];
  return true;
}
function scheduleSync(delay = 2500) { if (!session) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, delay); }
async function syncNow() {
  if (!session || syncing) return;
  if (!navigator.onLine) { syncState = 'offline'; updSync(); return; }
  syncing = true; syncState = 'sync'; updSync();
  try {
    let changed = false, cursor = meta.cursor, first = true;
    for (;;) {
      const since = !cursor ? '1970-01-01T00:00:00Z' : first ? new Date(new Date(cursor).getTime() - 10000).toISOString() : cursor;
      first = false;
      const rows = await (await api(`/rest/v1/kakeibo_items?select=kind,id,data,u,deleted,synced_at&synced_at=gt.${encodeURIComponent(since)}&order=synced_at.asc&limit=1000`)).json();
      for (const row of rows) { if (applyRemote(row)) changed = true; if (!cursor || new Date(row.synced_at) > new Date(cursor)) cursor = row.synced_at; }
      if (rows.length < 1000) break;
    }
    meta.cursor = cursor;
    if (changed) { applyRecurring(); save(); }
    saveMeta();
    const keys = Object.keys(meta.dirty);
    for (let i = 0; i < keys.length; i += 400) {
      const chunk = keys.slice(i, i + 400).map(k => [k, meta.dirty[k]]);
      const items = chunk.map(([k]) => {
        const p = k.indexOf(':'); const kind = k.slice(0, p), id = k.slice(p + 1); const it = getItem(kind, id);
        return it ? { kind, id, data: it, u: it.u || now(), deleted: false } : { kind, id, data: null, u: S.tomb[k] || now(), deleted: true };
      });
      await api('/rest/v1/rpc/kakeibo_push', { method: 'POST', body: JSON.stringify({ items }) });
      chunk.forEach(([k, v]) => { if (meta.dirty[k] === v) delete meta.dirty[k]; });
      saveMeta();
    }
    meta.last = now(); saveMeta();
    syncState = 'ok';
    if (changed) safeRender();
  } catch (e) {
    syncState = session ? (navigator.onLine ? 'error' : 'offline') : 'auth';
    console.warn('sync', e);
  } finally { syncing = false; updSync(); }
}
function afterLogin(email) {
  LS.set('kakeibo.lastEmail', email);
  meta.cursor = null; allKeys().forEach(k => { meta.dirty[k] = now(); }); saveMeta();
  syncState = 'idle';
  const b = $('#syncBox'); if (b) b.innerHTML = syncBoxHtml();
  syncNow().then(() => { toast(syncState === 'ok' ? 'Синхронизация включена' : 'Вход выполнен, синхронизирую позже'); render(); });
}
async function doAuth(kind) {
  const email = $('#sEmail').value.trim(), pass = $('#sPass').value;
  const msg = $('#syncMsg');
  if (!/^\S+@\S+\.\S+$/.test(email)) { msg.textContent = 'Введите почту'; return; }
  if (pass.length < 6) { msg.textContent = 'Пароль — минимум 6 символов'; return; }
  msg.textContent = kind === 'login' ? 'Вхожу…' : 'Создаю аккаунт…';
  try {
    if (kind === 'login') { setSession(await authCall('password', { email, password: pass })); afterLogin(email); }
    else {
      const r = await fetch(`${SB_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(location.origin + location.pathname)}`, { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pass }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw authErr(j, r.status);
      if (j.access_token) { setSession(j); afterLogin(email); }
      else { LS.set('kakeibo.lastEmail', email); msg.innerHTML = '📩 Письмо отправлено на <b>' + esc(email) + '</b>. Откройте ссылку из письма, затем вернитесь сюда и нажмите «Войти».'; }
    }
  } catch (e) { msg.textContent = navigator.onLine ? e.message : 'Нет интернета'; }
}

/* ---------- PIN ---------- */
const lock = { mode: null, buf: '', first: '', onDone: null };
async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function showLock(mode, onDone) {
  lock.mode = mode; lock.buf = ''; lock.first = ''; lock.onDone = onDone || null;
  $('#lockTitle').textContent = { unlock: 'Введите код', set: 'Придумайте код из 4 цифр', verify: 'Введите текущий код' }[mode];
  $('#lockCancel').style.visibility = mode === 'unlock' ? 'hidden' : 'visible';
  $('#lockForgot').hidden = mode === 'set';
  $('#lock').hidden = false; drawDots();
}
function hideLock() { $('#lock').hidden = true; lock.mode = null; }
function drawDots() { document.querySelectorAll('#pinDots i').forEach((d, i) => d.classList.toggle('f', i < lock.buf.length)); }
function shake() { const d = $('#pinDots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); if (navigator.vibrate) navigator.vibrate(80); }
let lockBusy = false;
async function lockDigit(k) {
  if (lockBusy) return;
  if (k === 'back') { lock.buf = lock.buf.slice(0, -1); drawDots(); return; }
  if (k === 'cancel') { if (lock.mode !== 'unlock') hideLock(); return; }
  if (lock.buf.length >= 4) return;
  lock.buf += k; drawDots();
  if (lock.buf.length < 4) return;
  lockBusy = true;
  try {
    const code = lock.buf;
    if (lock.mode === 'set') {
      if (!lock.first) { lock.first = code; lock.buf = ''; $('#lockTitle').textContent = 'Повторите код'; drawDots(); return; }
      if (lock.first !== code) { lock.first = ''; lock.buf = ''; shake(); $('#lockTitle').textContent = 'Коды не совпали. Придумайте код'; drawDots(); return; }
      const salt = uid(); LS.set('kakeibo.pin', { salt, hash: await sha(salt + code) }); hideLock(); toast('Код включён'); return;
    }
    const p = LS.get('kakeibo.pin', null);
    if (p && await sha(p.salt + code) === p.hash) { const fn = lock.onDone; hideLock(); fn && fn(); }
    else { lock.buf = ''; shake(); drawDots(); }
  } finally { lockBusy = false; }
}
$('#keypad').addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (b) lockDigit(b.dataset.k); });
$('#lockForgot').addEventListener('click', async () => {
  if (await ask(session ? 'Сбросить код? Данные на этом телефоне будут стёрты. Потом войдите в синхронизацию — всё загрузится из облака.' : 'Сбросить код? Все данные на этом телефоне будут удалены без возможности восстановления (если нет резервной копии).')) {
    ['kakeibo.pin', KEY, 'kakeibo.sync', 'kakeibo.session'].forEach(k => LS.del(k)); location.reload();
  }
});
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { hiddenAt = now(); save(); return; }
  if (LS.get('kakeibo.pin', null) && hiddenAt && now() - hiddenAt > 60000 && lock.mode !== 'unlock') showLock('unlock');
  applyRecurring(); safeRender(); syncNow();
});

/* ---------- экспорт/импорт ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) { navigator.share({ files: [file], title: name }).catch(() => {}); return; }
  } catch (e) {}
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function exportCSV() {
  const rows = [['Дата', 'Категория', 'Сумма', 'Комментарий', 'Валюта покупки', 'Сумма в валюте', 'Курс']];
  const n = v => (v || v === 0 ? String(v).replace('.', ',') : '');
  S.entries.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => rows.push([e.date, CAT[e.cat].name, n(e.amount), e.note || '', e.oc || '', n(e.oa), n(e.rate)]));
  download(`kakeibo-${todayStr()}.csv`, '\ufeff' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n'), 'text/csv');
}
function hasKey(data, k) {
  const p = k.indexOf(':'); const kind = k.slice(0, p), id = k.slice(p + 1);
  if (kind === 'settings') return true; if (kind === 'month') return !!data.months[id];
  return KINDS[kind] ? data[KINDS[kind]].some(x => x.id === id) : true;
}
$('#importFile').addEventListener('change', async ev => {
  const f = ev.target.files[0]; ev.target.value = '';
  if (!f) return;
  try {
    const data = normalize(JSON.parse(await f.text()));
    if (!data.entries.length && !Object.keys(data.months).length) { toast('В файле нет данных Kakeibo'); return; }
    if (!await ask(`Заменить текущие данные копией? В ней ${data.entries.length} записей.`)) return;
    const t = now();
    allKeys().forEach(k => { if (!hasKey(data, k)) data.tomb[k] = t; });
    [data.settings, ...Object.values(data.months), ...data.entries, ...data.templates, ...data.recurring, ...data.goals].forEach(x => { x.u = t; });
    S = data;
    allKeys().forEach(k => { meta.dirty[k] = t; }); saveMeta();
    save(); closeSheet(); render(); scheduleSync(500); toast('Данные восстановлены');
  } catch (e) { toast('Не удалось прочитать файл'); }
});

/* ---------- тост ---------- */
let toastTimer;
function toast(msg, btnLabel, fn, ms = 2000) {
  const t = $('#toast'), b = $('#toastBtn');
  $('#toastMsg').textContent = msg;
  if (btnLabel) { b.hidden = false; b.textContent = btnLabel; b.onclick = () => { t.classList.remove('show'); fn && fn(); }; t.classList.add('has-btn'); }
  else { b.hidden = true; b.onclick = null; t.classList.remove('has-btn'); }
  t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

/* ---------- события ---------- */
document.addEventListener('click', async ev => {
  if (ev.target.closest('#lock') || ev.target.closest('#toast') || ev.target.closest('#dlg')) return;
  const tabBtn = ev.target.closest('.tabs [data-tab]');
  const el = ev.target.closest('[data-action]');
  if (!el && tabBtn) { ui.tab = tabBtn.dataset.tab; render(); window.scrollTo(0, 0); return; }
  if (!el) return;
  const a = el.dataset.action;
  const M = () => mutM(ui.month);
  const yearStep = ui.tab === 'review' && ui.reviewMode === 'year' ? 12 : 1;
  switch (a) {
    case 'prev-month': ui.month = shiftMonth(ui.month, -yearStep); render(); break;
    case 'next-month': ui.month = shiftMonth(ui.month, yearStep); render(); break;
    case 'settings': settingsSheet(); break;
    case 'add': entrySheet(); break;
    case 'edit': entrySheet(el.dataset.id); break;
    case 'close': closeSheet(); break;
    case 'go': ui.tab = el.dataset.tab; render(); window.scrollTo(0, 0); break;
    case 'go-cal': ui.tab = 'plan'; ui.planMode = 'cal'; render(); window.scrollTo(0, 0); break;
    case 'filter': ui.filter = el.dataset.cat; render(); break;
    case 'filter-go': ui.filter = el.dataset.cat; ui.tab = 'entries'; render(); window.scrollTo(0, 0); break;
    case 'review-mode': ui.reviewMode = el.dataset.m; render(); break;
    case 'pick-cat':
      el.closest('.catpick').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === el));
      $('#fCat').value = el.dataset.cat; break;
    case 'pick-cur': {
      sheetState.cur = el.dataset.cur; document.querySelectorAll('#curSeg button').forEach(b => b.classList.toggle('on', b === el));
      const box = $('#conv'); box.dataset.rate = ''; box.dataset.auto = ''; box.innerHTML = ''; updConv(); break;
    }
    case 'save-entry': saveEntry(); break;
    case 'delete-entry': {
      const id = $('#fId').value;
      if (await ask('Удалить эту трату?')) { removeItem('entry', id); save(); closeSheet(); render(); toast('Удалено'); }
      break;
    }
    case 'quick': quickAdd(el.dataset.id); break;
    case 'templates': templatesSheet(); break;
    case 'tpl-add': templateSheet(); break;
    case 'tpl-edit': templateSheet(el.dataset.id); break;
    case 'tpl-save': {
      const name = $('#tName').value.trim(), amount = parseAmount($('#tAmount').value), cat = $('#fCat').value, id = $('#tId').value;
      if (!name) { toast('Введите название'); return; } if (amount <= 0) { toast('Введите сумму'); return; }
      let t = id && S.templates.find(x => x.id === id);
      if (t) Object.assign(t, { name, amount, cat }); else { t = { id: uid(), name, amount, cat }; S.templates.push(t); }
      touch('template', t); save(); render(); templatesSheet(); break;
    }
    case 'tpl-del': removeItem('template', $('#tId').value); save(); render(); templatesSheet(); break;
    case 'plan-add': planSheet(el.dataset.kind, null, el.dataset.day ? Number(el.dataset.day) : null); break;
    case 'plan-mode': ui.planMode = el.dataset.m; render(); break;
    case 'cal-day': daySheet(Number(el.dataset.day)); break;
    case 'add-on-day': entrySheet(null, el.dataset.date); break;
    case 'bill-paid': {
      const m = M(); const id = el.dataset.id;
      if (m.paid[id]) delete m.paid[id]; else m.paid[id] = todayStr();
      touch('month', m, ui.month); save(); render();
      if (el.dataset.reopen) daySheet(Number(el.dataset.reopen));
      if (m.paid[id]) toast('Отмечено как оплачено');
      break;
    }
    case 'plan-edit': planSheet(el.dataset.kind, el.dataset.id); break;
    case 'save-plan': {
      const name = $('#pName').value.trim(); const amount = parseAmount($('#pAmount').value);
      if (!name) { toast('Введите название'); return; }
      if (amount <= 0) { toast('Введите сумму'); return; }
      const kind = $('#pKind').value; const id = $('#pId').value;
      const day = $('#pDay') ? Math.min(31, Math.max(1, parseInt($('#pDay').value, 10) || 1)) : null;
      if (kind === 'bill') {
        const b = S.bills.find(x => x.id === id); b.name = name; b.day = day;
        if (billAmount(b, ui.month) !== amount) b.amounts = b.amounts.filter(x => x.from < ui.month).concat({ from: ui.month, amount });
        touch('bill', b);
      } else if (kind === 'fixed' && !id && $('#pRepeat')?.checked) {
        const b = { id: uid(), name, day, from: ui.month, to: null, amounts: [{ from: ui.month, amount }] }; S.bills.push(b); touch('bill', b);
      } else {
        const m = M();
        if (id) Object.assign(m[kind].find(x => x.id === id), kind === 'fixed' ? { name, amount, day } : { name, amount });
        else m[kind].push(kind === 'fixed' ? { id: uid(), name, amount, day } : { id: uid(), name, amount });
        touch('month', m, ui.month);
      }
      save(); closeSheet(); render(); break;
    }
    case 'delete-plan': {
      const kind = $('#pKind').value; const id = $('#pId').value;
      if (kind === 'bill') {
        const b = S.bills.find(x => x.id === id);
        if (!await ask(`Убрать «${b.name}» из обязательных платежей с ${monthName(ui.month, true)}? Прошлые месяцы останутся как были.`)) break;
        if (b.from >= ui.month) removeItem('bill', id); else { b.to = shiftMonth(ui.month, -1); touch('bill', b); }
      } else { const m = M(); m[kind] = m[kind].filter(x => x.id !== id); touch('month', m, ui.month); }
      save(); closeSheet(); render(); break;
    }
    case 'goal-pct': { const m = M(); m.goal = Math.round(calc(ui.month).income * Number(el.dataset.p) / 100); touch('month', m, ui.month); save(); render(); break; }
    case 'copy-plan': {
      const prev = getM(shiftMonth(ui.month, -1)); const m = M();
      if ((m.income.length || m.fixed.length || m.goal) && !await ask('Заменить план этого месяца планом прошлого?')) break;
      m.income = (prev.income || []).map(x => ({ ...x, id: uid() })); m.fixed = (prev.fixed || []).map(x => ({ ...x, id: uid() })); m.goal = prev.goal || 0;
      touch('month', m, ui.month); save(); render(); toast('План скопирован'); break;
    }
    case 'rec-add': recSheet(); break;
    case 'rec-edit': recSheet(el.dataset.id); break;
    case 'rec-save': {
      const name = $('#rName').value.trim(), amount = parseAmount($('#rAmount').value), day = Math.min(31, Math.max(1, parseInt($('#rDay').value, 10) || 1)), cat = $('#fCat').value, id = $('#rId').value;
      if (!name) { toast('Введите название'); return; } if (amount <= 0) { toast('Введите сумму'); return; }
      let r = id && S.recurring.find(x => x.id === id);
      if (r) Object.assign(r, { name, amount, day, cat });
      else {
        const cur = monthKeyOf(todayStr()); const today = Number(todayStr().slice(8));
        const from = day > today || $('#rNow').checked ? cur : shiftMonth(cur, 1);
        r = { id: uid(), name, amount, day, cat, from }; S.recurring.push(r);
      }
      touch('recurring', r); const n = applyRecurring(); save(); closeSheet(); render();
      toast(n ? 'Сохранено и записано за этот месяц' : `Сохранено · списание ${day} числа`); break;
    }
    case 'rec-del': if (await ask('Удалить регулярную трату? Уже записанные траты останутся.')) { removeItem('recurring', $('#rId').value); save(); closeSheet(); render(); } break;
    case 'goal-add': goalSheet(); break;
    case 'goal-edit': goalSheet(el.dataset.id); break;
    case 'goal-save': {
      const name = $('#gName').value.trim(), target = parseAmount($('#gTarget').value), deadline = $('#gDeadline').value || null, id = $('#gId').value;
      if (!name) { toast('Введите название'); return; } if (target <= 0) { toast('Введите сумму цели'); return; }
      let g = id && S.goals.find(x => x.id === id);
      if (g) Object.assign(g, { name, target, deadline });
      else { g = { id: uid(), name, target, deadline, deposits: [] }; const st = parseAmount($('#gStart').value); if (st > 0) g.deposits.push({ id: uid(), date: todayStr(), amount: st, init: true }); S.goals.push(g); }
      touch('goal', g); save(); closeSheet(); render(); break;
    }
    case 'goal-del': if (await ask('Удалить копилку вместе с историей пополнений?')) { removeItem('goal', $('#gId').value); save(); closeSheet(); render(); } break;
    case 'deposit': depositSheet(el.dataset.id, Number(el.dataset.sign)); break;
    case 'dep-save': {
      const g = S.goals.find(x => x.id === $('#dGoal').value); const v = parseAmount($('#dAmount').value) * Number($('#dSign').value);
      if (!g) return; if (!v) { toast('Введите сумму'); return; }
      g.deposits.push({ id: uid(), date: $('#dDate').value || todayStr(), amount: v }); touch('goal', g); save(); closeSheet(); render();
      toast(v > 0 ? `+${fmt(v)} в «${g.name}»` : `${fmt(v)} из «${g.name}»`); break;
    }
    case 'dep-del': {
      const g = S.goals.find(x => x.id === el.dataset.goal);
      if (g && await ask('Удалить эту операцию?')) { g.deposits = g.deposits.filter(d => d.id !== el.dataset.id); touch('goal', g); save(); render(); goalSheet(g.id); }
      break;
    }
    case 'install': if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(() => { deferredPrompt = null; render(); }); } break;
    case 'hide-install': try { localStorage.setItem('kakeibo.hideInstall', '1'); } catch (e) {} render(); break;
    case 'export-json': download(`kakeibo-${todayStr()}.json`, JSON.stringify(S, null, 2), 'application/json'); break;
    case 'export-csv': exportCSV(); break;
    case 'import': $('#importFile').click(); break;
    case 'pin-set': closeSheet(); showLock('set'); break;
    case 'pin-change': closeSheet(); showLock('verify', () => showLock('set')); break;
    case 'pin-off': closeSheet(); showLock('verify', () => { LS.del('kakeibo.pin'); toast('Код отключён'); }); break;
    case 'sync-login': doAuth('login'); break;
    case 'sync-signup': doAuth('signup'); break;
    case 'sync-now': syncNow(); break;
    case 'sync-logout':
      if (await ask('Выйти из синхронизации? Данные останутся на этом телефоне.')) { session = null; LS.del('kakeibo.session'); meta.cursor = null; meta.dirty = {}; saveMeta(); syncState = 'idle'; settingsSheet(); updSync(); }
      break;
    case 'wipe':
      if (await ask(session ? 'Удалить ВСЕ записи и планы — на всех устройствах этого аккаунта? Это нельзя отменить.' : 'Удалить ВСЕ записи и планы? Это нельзя отменить. Советуем сначала сохранить копию.')) {
        allKeys().filter(k => k !== 'settings:main' && !S.tomb[k]).forEach(k => { const p = k.indexOf(':'); removeItem(k.slice(0, p), k.slice(p + 1)); });
        save(); closeSheet(); render(); toast('Данные удалены');
      }
      break;
  }
});
$('#backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', ev => {
  if (!$('#lock').hidden) { if (/^\d$/.test(ev.key)) lockDigit(ev.key); else if (ev.key === 'Backspace') lockDigit('back'); return; }
  if (ev.key === 'Escape') closeSheet();
  if (ev.key === 'Enter' && $('#sheet').classList.contains('open') && ev.target.tagName === 'INPUT') {
    const btn = $('#sheet [data-action$="-save"], #sheet [data-action^="save-"], #sheet [data-action="sync-login"]'); if (btn) { ev.preventDefault(); btn.click(); }
  }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'goalInput') { const m = mutM(ui.month); m.goal = parseAmount(t.value); touch('month', m, ui.month); save(); setTimeout(safeRender, 350); }
  if (t.id === 'curSel') { S.settings.currency = t.value; touch('settings', S.settings, 'main'); save(); render(); }
  if (t.dataset?.limit) { S.settings.limits[t.dataset.limit] = parseAmount(t.value); touch('settings', S.settings, 'main'); save(); setTimeout(safeRender, 350); }
});
let reflTimer;
document.addEventListener('input', ev => {
  const k = ev.target.dataset?.refl;
  if (k) { const m = mutM(ui.month); m.reflection[k] = ev.target.value; clearTimeout(reflTimer); reflTimer = setTimeout(() => { touch('month', m, ui.month); save(); }, 500); }
});
document.addEventListener('focusin', ev => { const t = ev.target; if (t.id === 'goalInput' || t.dataset?.limit) bindAmountFormat(t); });
window.addEventListener('pagehide', save);
window.addEventListener('online', () => syncNow());
setInterval(() => { if (document.visibilityState === 'visible') syncNow(); }, 60000);


/* ---------- диалог вместо системного confirm ---------- */
function ask(msg) {
  return new Promise(res => {
    const d = $('#dlg'), ok = $('#dlgOk'), cancel = $('#dlgCancel');
    const danger = /удал|сброс|стёр|выйти/i.test(msg);
    $('#dlgMsg').textContent = msg;
    ok.textContent = /^удалить/i.test(msg) ? 'Удалить' : /^выйти/i.test(msg) ? 'Выйти' : /^сбросить/i.test(msg) ? 'Сбросить' : /^заменить/i.test(msg) ? 'Заменить' : 'Да';
    ok.classList.toggle('danger', danger);
    d.hidden = false; requestAnimationFrame(() => d.classList.add('open'));
    const done = v => { d.classList.remove('open'); setTimeout(() => { d.hidden = true; }, 200); ok.onclick = cancel.onclick = null; res(v); };
    ok.onclick = () => done(true); cancel.onclick = () => done(false);
  });
}

/* ---------- ощущение нативного приложения ---------- */
// запрет масштабирования (pinch и двойной тап)
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
// клавиатура: поднимаем шторку над клавиатурой
if (window.visualViewport) {
  const vv = window.visualViewport;
  const onVV = () => {
    const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty('--kb', kb + 'px');
    document.documentElement.style.setProperty('--vvh', vv.height + 'px');
    document.body.classList.toggle('kb-open', kb > 80);
  };
  vv.addEventListener('resize', onVV); vv.addEventListener('scroll', onVV); onVV();
}
// смахнуть шторку вниз, чтобы закрыть
(() => {
  const sh = $('#sheet'); let y0 = null, dy = 0, t0 = 0;
  sh.addEventListener('touchstart', e => {
    const top = sh.getBoundingClientRect().top;
    if (e.touches.length !== 1 || e.touches[0].clientY - top > 70 || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { y0 = null; return; }
    y0 = e.touches[0].clientY; dy = 0; t0 = now();
  }, { passive: true });
  sh.addEventListener('touchmove', e => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 8 && sh.scrollTop <= 0) { e.preventDefault(); sh.style.transition = 'none'; sh.style.transform = `translateY(${dy}px)`; $('#backdrop').style.opacity = String(Math.max(0, 1 - dy / 400)); }
  }, { passive: false });
  sh.addEventListener('touchend', () => {
    if (y0 == null) return;
    const fast = dy > 40 && now() - t0 < 250;
    sh.style.transition = ''; $('#backdrop').style.opacity = '';
    if (dy > 110 || fast) { sh.style.transform = ''; closeSheet(); } else sh.style.transform = '';
    y0 = null; dy = 0;
  });
})();

/* ---------- старт ---------- */
if (LS.get('kakeibo.pin', null)) showLock('unlock');
applyRecurring();
render();
syncNow();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
