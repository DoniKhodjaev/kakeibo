'use strict';
/* Kakeibo — офлайн PWA. Все данные хранятся в localStorage этого устройства. */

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
const WEEKDAYS = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const CURRENCIES = ['сум','$','€','₽','₸','£'];
const QUESTIONS = [
  ['good', 'Что получилось хорошо в этом месяце?'],
  ['waste', 'Какие траты были лишними?'],
  ['improve', 'Что сделаю иначе в следующем месяце?'],
];

/* ---------- состояние ---------- */
let S = load();
const ui = { tab: 'overview', month: monthKeyOf(todayStr()), filter: 'all', lastCat: 'need' };
try { ui.lastCat = localStorage.getItem('kakeibo.lastCat') || 'need'; } catch (e) {}

function normalize(d) {
  d = d && typeof d === 'object' ? d : {};
  return {
    v: 1,
    currency: typeof d.currency === 'string' ? d.currency : 'сум',
    months: d.months && typeof d.months === 'object' ? d.months : {},
    entries: Array.isArray(d.entries) ? d.entries.filter(e => e && e.date && CAT[e.cat] && isFinite(e.amount)) : [],
  };
}
function load() {
  try { const r = localStorage.getItem(KEY); if (r) return normalize(JSON.parse(r)); } catch (e) {}
  return normalize({});
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Не удалось сохранить данные'); }
}

/* ---------- утилиты ---------- */
const $ = s => document.querySelector(s);
function pad(n) { return String(n).padStart(2, '0'); }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const sum = arr => arr.reduce((a, x) => a + (+x.amount || 0), 0);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function todayStr() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function monthKeyOf(date) { return date.slice(0, 7); }
function shiftMonth(key, n) { let [y, m] = key.split('-').map(Number); m += n; while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; } return `${y}-${pad(m)}`; }
function daysIn(key) { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); }
function fmtNum(n) { const r = Math.round(n * 100) / 100; return r.toLocaleString('ru-RU', { maximumFractionDigits: 2 }); }
function fmt(n) { const c = S.currency; const s = c === 'сум' ? Math.round(Math.abs(n)).toLocaleString('ru-RU') : fmtNum(Math.abs(n)); const sign = n < 0 ? '−' : ''; return c === 'сум' ? `${sign}${s} сум` : `${sign}${c}${s}`; }
function parseAmount(s) { const v = parseFloat(String(s).replace(/[\s\u00a0\u202f]/g, '').replace(',', '.')); return isFinite(v) ? v : 0; }
function dateLabel(ds) {
  const [y, m, d] = ds.split('-').map(Number);
  const t = todayStr();
  const yest = (() => { const x = new Date(); x.setDate(x.getDate() - 1); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; })();
  const wd = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  if (ds === t) return `Сегодня, ${wd}`;
  if (ds === yest) return `Вчера, ${wd}`;
  return `${d} ${MONTHS_GEN[m - 1]}, ${wd}`;
}
function plural(n, a, b, c) { n = Math.abs(n) % 100; const n1 = n % 10; if (n > 10 && n < 20) return c; if (n1 > 1 && n1 < 5) return b; if (n1 === 1) return a; return c; }

function getM(key) { return S.months[key] || { income: [], fixed: [], goal: 0, reflection: {} }; }
function mutM(key) {
  if (!S.months[key]) S.months[key] = { income: [], fixed: [], goal: 0, reflection: {} };
  const m = S.months[key]; m.income ||= []; m.fixed ||= []; m.reflection ||= {}; return m;
}

function calc(key) {
  const m = getM(key);
  const income = sum(m.income), fixed = sum(m.fixed), goal = +m.goal || 0;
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
  const dim = daysIn(key);
  const list = [];
  let cur = null;
  for (let d = 1; d <= dim; d++) {
    const wd = new Date(y, m - 1, d).getDay();
    if (!cur || wd === 1) { cur = { start: d, end: d, by: { need: 0, want: 0, culture: 0, extra: 0 }, total: 0 }; list.push(cur); }
    cur.end = d;
  }
  for (const e of entries) {
    const d = Number(e.date.slice(8));
    const w = list.find(w => d >= w.start && d <= w.end);
    if (w) { w.by[e.cat] += e.amount; w.total += e.amount; }
  }
  return list;
}

/* ---------- рендер ---------- */
function render() {
  const [y, m] = ui.month.split('-').map(Number);
  const isCur = ui.month === monthKeyOf(todayStr());
  $('#monthTitle').innerHTML = `<small>${y}${isCur ? '' : ' · другой месяц'}</small>${MONTHS[m - 1]}`;
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === ui.tab));
  $('.fab').classList.toggle('hidden', !(ui.tab === 'overview' || ui.tab === 'entries'));
  const v = $('#view');
  v.innerHTML = { overview: viewOverview, entries: viewEntries, plan: viewPlan, review: viewReview }[ui.tab]();
}

function catBar(by, total) {
  if (total <= 0) return '<div class="bar"></div>';
  return `<div class="bar">${CATS.map(c => by[c.id] > 0 ? `<i style="width:${(by[c.id] / total) * 100}%;background:var(--c-${c.id})"></i>` : '').join('')}</div>`;
}

function viewOverview() {
  const c = calc(ui.month);
  let html = installHint();
  if (!c.hasPlan) {
    html += `<div class="card notice"><h2>Начните с плана на месяц</h2>
      <p>Kakeibo начинается с четырёх вопросов: сколько денег приходит, сколько уходит на обязательное, сколько хотите отложить и сколько остаётся на жизнь.</p>
      <div class="row-actions"><button class="btn primary" data-action="go" data-tab="plan">Заполнить план</button>
      ${S.months[shiftMonth(ui.month, -1)] && sum(getM(shiftMonth(ui.month, -1)).income) > 0 ? '<button class="btn" data-action="copy-plan">Взять из прошлого месяца</button>' : ''}</div></div>`;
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
  html += `<div class="grid2">${CATS.map(cat => `<button class="cat-card" style="--c:var(--c-${cat.id});text-align:left" data-action="filter-go" data-cat="${cat.id}">
      <div class="n">${cat.name}</div><div class="a num">${fmt(c.by[cat.id])}</div>
      <div class="p">${c.spent > 0 ? Math.round((c.by[cat.id] / c.spent) * 100) : 0}% трат</div></button>`).join('')}</div>`;
  const ws = weeks(ui.month, c.entries);
  const t = todayStr(); const today = monthKeyOf(t) === ui.month ? Number(t.slice(8)) : -1;
  const [, mm] = ui.month.split('-').map(Number);
  const weekBudget = c.hasPlan && c.budget > 0 ? c.budget / c.dim : 0;
  html += `<div class="card"><h2>По неделям</h2>${ws.map((w, i) => {
    const wb = weekBudget * (w.end - w.start + 1);
    return `<div class="week ${today >= w.start && today <= w.end ? 'current' : ''}">
      <div class="week-h"><b>Неделя ${i + 1}</b><span>${w.start}–${w.end} ${MONTHS_SHORT[mm - 1]}</span></div>
      <div class="week-h" style="margin-top:2px"><span class="num" style="color:var(--ink)">${fmt(w.total)}</span>${wb ? `<span class="num">ориентир ${fmt(wb)}</span>` : ''}</div>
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
      ${items.map(e => `<button class="item" data-action="edit" data-id="${e.id}" style="--c:var(--c-${e.cat})"><span class="dot"></span>
        <span class="t"><div>${esc(e.note) || CAT[e.cat].name}</div>${e.note ? `<small>${CAT[e.cat].name}</small>` : ''}</span>
        <span class="num">${fmt(e.amount)}</span></button>`).join('')}
    </div></div>`;
  }
  return html;
}

function viewPlan() {
  const m = getM(ui.month); const c = calc(ui.month);
  const prevKey = shiftMonth(ui.month, -1);
  const prev = S.months[prevKey];
  const canCopy = prev && (prev.income?.length || prev.fixed?.length || prev.goal);
  const rows = (arr, kind) => arr.length ? arr.map(x => `<div class="plan-row"><button class="nm" data-action="plan-edit" data-kind="${kind}" data-id="${x.id}">${esc(x.name)}</button><span class="num">${fmt(x.amount)}</span></div>`).join('')
    : `<p class="hint" style="margin:4px 0 8px">${kind === 'income' ? 'Зарплата, бонусы, подработка…' : 'Ипотека, аренда, кредиты, связь, подписки…'}</p>`;
  return `
  <div class="card"><h2>1. Сколько денег приходит?</h2>
    ${rows(m.income || [], 'income')}
    <div class="sumline"><button class="link" data-action="plan-add" data-kind="income">+ Добавить доход</button><span class="num">${fmt(c.income)}</span></div>
  </div>
  <div class="card"><h2>2. Обязательные платежи</h2>
    ${rows(m.fixed || [], 'fixed')}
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
  ${canCopy ? `<button class="btn block" data-action="copy-plan">Скопировать план из ${MONTHS_GEN[Number(prevKey.slice(5)) - 1]}</button>` : ''}`;
}

function donut(by, total) {
  const r = 42, C = 2 * Math.PI * r; let off = 0;
  const segs = total > 0 ? CATS.map(c => { const len = (by[c.id] / total) * C; const s = `<circle r="${r}" cx="55" cy="55" fill="none" stroke="var(--c-${c.id})" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 55 55)"/>`; off += len; return len > 0 ? s : ''; }).join('') : '';
  return `<svg width="110" height="110" viewBox="0 0 110 110"><circle r="${r}" cx="55" cy="55" fill="none" stroke="var(--line)" stroke-width="16"/>${segs}</svg>`;
}

function viewReview() {
  const c = calc(ui.month); const m = getM(ui.month);
  const p = calc(shiftMonth(ui.month, -1));
  let verdict = '';
  if (c.hasPlan && c.daysLeft) {
    verdict = `Месяц ещё идёт: в бюджете осталось ${fmt(c.remaining)}. Итог по накоплениям будет в конце месяца.`;
  } else if (c.hasPlan) {
    const diff = c.saved - c.goal;
    verdict = c.goal > 0
      ? (diff >= 0 ? `Цель накоплений выполнена${diff > 0 ? `, сверху ещё ${fmt(diff)}` : ''} 🎉` : `До цели накоплений не хватает ${fmt(-diff)}`)
      : (c.saved >= 0 ? `Остаётся ${fmt(c.saved)}` : `Перерасход ${fmt(-c.saved)}`);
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
  $('#backdrop').classList.add('open'); sh.classList.add('open'); sh.scrollTop = 0;
}
function closeSheet() { $('#backdrop').classList.remove('open'); $('#sheet').classList.remove('open'); document.activeElement?.blur?.(); }

function bindAmountFormat(el) {
  el.addEventListener('input', () => {
    let v = el.value.replace(/[^\d.,]/g, '');
    const i = v.search(/[.,]/);
    let intPart = i >= 0 ? v.slice(0, i) : v;
    let frac = i >= 0 ? ',' + v.slice(i + 1).replace(/[.,]/g, '').slice(0, 2) : '';
    intPart = intPart.replace(/^0+(?=\d)/, '');
    el.value = (intPart ? Number(intPart).toLocaleString('ru-RU') : (frac ? '0' : '')) + frac;
  });
}

function entrySheet(id) {
  const e = id ? S.entries.find(x => x.id === id) : null;
  const notes = [...new Set(S.entries.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0)).map(x => x.note).filter(Boolean))].slice(0, 40);
  const cat = e ? e.cat : ui.lastCat;
  const date = e ? e.date : (ui.month === monthKeyOf(todayStr()) ? todayStr() : `${ui.month}-01`);
  openSheet(`<div class="sheet-h"><h3>${e ? 'Изменить трату' : 'Новая трата'}</h3><button class="icon-btn" data-action="close" aria-label="Закрыть">✕</button></div>
    <input class="amount-input" id="fAmount" inputmode="decimal" placeholder="0" autocomplete="off" value="${e ? fmtNum(e.amount) : ''}">
    <div class="amount-cur">${esc(S.currency)}</div>
    <div class="catpick">${CATS.map(c => `<button data-action="pick-cat" data-cat="${c.id}" class="${c.id === cat ? 'on' : ''}" style="--c:var(--c-${c.id})"><b><span class="dot"></span>${c.name}</b><small>${c.hint}</small></button>`).join('')}</div>
    <div class="field"><input class="input" id="fNote" list="notesList" placeholder="Комментарий (необязательно)" value="${esc(e?.note || '')}" autocomplete="off">
      <datalist id="notesList">${notes.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div>
    <div class="field"><input class="input" id="fDate" type="date" value="${date}"></div>
    <input type="hidden" id="fCat" value="${cat}"><input type="hidden" id="fId" value="${e ? e.id : ''}">
    <button class="btn primary block" data-action="save-entry">Сохранить</button>
    ${e ? '<button class="btn block danger" data-action="delete-entry">Удалить</button>' : ''}`);
  const a = $('#fAmount'); bindAmountFormat(a);
  if (!e) a.focus();
}

function saveEntry() {
  const amount = parseAmount($('#fAmount').value);
  if (amount <= 0) { toast('Введите сумму'); $('#fAmount').focus(); return; }
  const date = $('#fDate').value || todayStr();
  const cat = $('#fCat').value; const note = $('#fNote').value.trim().slice(0, 120); const id = $('#fId').value;
  if (id) { const e = S.entries.find(x => x.id === id); Object.assign(e, { amount, date, cat, note }); }
  else S.entries.push({ id: uid(), date, cat, amount, note, ts: Date.now() });
  ui.lastCat = cat; try { localStorage.setItem('kakeibo.lastCat', cat); } catch (e) {}
  save(); closeSheet();
  if (monthKeyOf(date) !== ui.month) { ui.month = monthKeyOf(date); }
  render(); toast(id ? 'Изменено' : `Записано: ${fmt(amount)}`);
}

function planSheet(kind, id) {
  const m = getM(ui.month); const item = id ? (m[kind] || []).find(x => x.id === id) : null;
  const title = kind === 'income' ? (item ? 'Доход' : 'Новый доход') : (item ? 'Платёж' : 'Обязательный платёж');
  openSheet(`<div class="sheet-h"><h3>${title}</h3><button class="icon-btn" data-action="close" aria-label="Закрыть">✕</button></div>
    <div class="field"><label>Название</label><input class="input" id="pName" placeholder="${kind === 'income' ? 'Зарплата' : 'Ипотека'}" value="${esc(item?.name || '')}"></div>
    <div class="field"><label>Сумма в месяц, ${esc(S.currency)}</label><input class="input" id="pAmount" inputmode="decimal" placeholder="0" value="${item ? fmtNum(item.amount) : ''}" autocomplete="off"></div>
    <input type="hidden" id="pKind" value="${kind}"><input type="hidden" id="pId" value="${id || ''}">
    <button class="btn primary block" data-action="save-plan">Сохранить</button>
    ${item ? '<button class="btn block danger" data-action="delete-plan">Удалить</button>' : ''}`);
  bindAmountFormat($('#pAmount'));
  if (!item) $('#pName').focus();
}

function settingsSheet() {
  const months = Object.keys(S.months).length;
  openSheet(`<div class="sheet-h"><h3>Настройки</h3><button class="icon-btn" data-action="close" aria-label="Закрыть">✕</button></div>
    <div class="settings-group"><div class="field"><label>Валюта</label>
      <select class="input" id="curSel">${CURRENCIES.map(c => `<option ${c === S.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
    <div class="settings-group"><div class="label" style="margin-bottom:8px">Резервная копия</div>
      <p class="hint">Данные хранятся только на этом телефоне. Раз в месяц сохраняйте копию — например, в Файлы или Telegram.</p>
      <button class="btn" data-action="export-json">⬇︎ Сохранить копию (JSON)</button>
      <button class="btn" data-action="export-csv">⬇︎ Выгрузить траты в CSV (Excel)</button>
      <button class="btn" data-action="import">⬆︎ Восстановить из копии</button>
      <p class="hint" style="margin-top:4px">Записей: ${S.entries.length} · месяцев с планом: ${months}</p></div>
    <div class="settings-group about"><div class="label" style="margin-bottom:8px">О методе</div>
      <b>Kakeibo (家計簿)</b> — японская «книга домашних расходов», придуманная Хани Мотоко в 1904 году. В начале месяца вы планируете доход, обязательные платежи и сумму накоплений. Каждую трату записываете вручную в одну из четырёх категорий. В конце месяца — честно отвечаете себе, что получилось и что улучшить.</div>
    <div class="settings-group"><button class="btn danger" data-action="wipe">Удалить все данные</button></div>`);
}

/* ---------- экспорт/импорт ---------- */
function download(name, text, type) {
  const blob = new Blob([text], { type });
  try {
    const file = new File([blob], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && /iphone|ipad|android/i.test(navigator.userAgent)) {
      navigator.share({ files: [file], title: name }).catch(() => {}); return;
    }
  } catch (e) {}
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function exportJSON() { download(`kakeibo-${todayStr()}.json`, JSON.stringify(S, null, 2), 'application/json'); }
function exportCSV() {
  const rows = [['Дата', 'Категория', 'Сумма', 'Комментарий']];
  S.entries.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => rows.push([e.date, CAT[e.cat].name, String(e.amount).replace('.', ','), e.note || '']));
  const csv = '\ufeff' + rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n');
  download(`kakeibo-${todayStr()}.csv`, csv, 'text/csv');
}
$('#importFile').addEventListener('change', async ev => {
  const f = ev.target.files[0]; ev.target.value = '';
  if (!f) return;
  try {
    const data = normalize(JSON.parse(await f.text()));
    if (!data.entries.length && !Object.keys(data.months).length) { toast('В файле нет данных Kakeibo'); return; }
    if (!confirm(`Заменить текущие данные копией? В ней ${data.entries.length} записей.`)) return;
    S = data; save(); closeSheet(); render(); toast('Данные восстановлены');
  } catch (e) { toast('Не удалось прочитать файл'); }
});

/* ---------- события ---------- */
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2000); }

document.addEventListener('click', ev => {
  const tabBtn = ev.target.closest('[data-tab]');
  const el = ev.target.closest('[data-action]');
  if (!el && tabBtn) { ui.tab = tabBtn.dataset.tab; render(); window.scrollTo(0, 0); return; }
  if (!el) return;
  const a = el.dataset.action;
  switch (a) {
    case 'prev-month': ui.month = shiftMonth(ui.month, -1); render(); break;
    case 'next-month': ui.month = shiftMonth(ui.month, 1); render(); break;
    case 'settings': settingsSheet(); break;
    case 'add': entrySheet(); break;
    case 'edit': entrySheet(el.dataset.id); break;
    case 'close': closeSheet(); break;
    case 'go': ui.tab = el.dataset.tab; render(); window.scrollTo(0, 0); break;
    case 'filter': ui.filter = el.dataset.cat; render(); break;
    case 'filter-go': ui.filter = el.dataset.cat; ui.tab = 'entries'; render(); window.scrollTo(0, 0); break;
    case 'pick-cat':
      document.querySelectorAll('.catpick button').forEach(b => b.classList.toggle('on', b === el));
      $('#fCat').value = el.dataset.cat; break;
    case 'save-entry': saveEntry(); break;
    case 'delete-entry': {
      const id = $('#fId').value;
      if (confirm('Удалить эту трату?')) { S.entries = S.entries.filter(x => x.id !== id); save(); closeSheet(); render(); toast('Удалено'); }
      break;
    }
    case 'plan-add': planSheet(el.dataset.kind); break;
    case 'plan-edit': planSheet(el.dataset.kind, el.dataset.id); break;
    case 'save-plan': {
      const name = $('#pName').value.trim(); const amount = parseAmount($('#pAmount').value);
      if (!name) { toast('Введите название'); return; }
      if (amount <= 0) { toast('Введите сумму'); return; }
      const m = mutM(ui.month); const kind = $('#pKind').value; const id = $('#pId').value;
      if (id) Object.assign(m[kind].find(x => x.id === id), { name, amount });
      else m[kind].push({ id: uid(), name, amount });
      save(); closeSheet(); render(); break;
    }
    case 'delete-plan': {
      const m = mutM(ui.month); const kind = $('#pKind').value; const id = $('#pId').value;
      m[kind] = m[kind].filter(x => x.id !== id); save(); closeSheet(); render(); break;
    }
    case 'goal-pct': {
      const m = mutM(ui.month); m.goal = Math.round(calc(ui.month).income * Number(el.dataset.p) / 100); save(); render(); break;
    }
    case 'copy-plan': {
      const prev = getM(shiftMonth(ui.month, -1)); const m = mutM(ui.month);
      const hasCur = m.income.length || m.fixed.length || m.goal;
      if (hasCur && !confirm('Заменить план этого месяца планом прошлого?')) break;
      m.income = (prev.income || []).map(x => ({ ...x, id: uid() }));
      m.fixed = (prev.fixed || []).map(x => ({ ...x, id: uid() }));
      m.goal = prev.goal || 0; save(); render(); toast('План скопирован'); break;
    }
    case 'install': if (deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.finally(() => { deferredPrompt = null; render(); }); } break;
    case 'hide-install': try { localStorage.setItem('kakeibo.hideInstall', '1'); } catch (e) {} render(); break;
    case 'export-json': exportJSON(); break;
    case 'export-csv': exportCSV(); break;
    case 'import': $('#importFile').click(); break;
    case 'wipe':
      if (confirm('Удалить ВСЕ записи и планы? Это нельзя отменить. Советуем сначала сохранить копию.')) {
        S = normalize({}); save(); closeSheet(); render(); toast('Данные удалены');
      }
      break;
  }
});
$('#backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape') closeSheet();
  if (ev.key === 'Enter' && $('#sheet').classList.contains('open') && ev.target.tagName === 'INPUT') {
    const btn = $('#sheet [data-action^="save"]'); if (btn) { ev.preventDefault(); btn.click(); }
  }
});
document.addEventListener('change', ev => {
  if (ev.target.id === 'goalInput') { const m = mutM(ui.month); m.goal = parseAmount(ev.target.value); save(); render(); }
  if (ev.target.id === 'curSel') { S.currency = ev.target.value; save(); render(); }
});
let reflTimer;
document.addEventListener('input', ev => {
  if (ev.target.id === 'goalInput') return;
  const k = ev.target.dataset?.refl;
  if (k) { const m = mutM(ui.month); m.reflection[k] = ev.target.value; clearTimeout(reflTimer); reflTimer = setTimeout(save, 400); }
});
document.addEventListener('focusin', ev => { if (ev.target.id === 'goalInput') bindOnce(ev.target); });
function bindOnce(el) { if (!el.dataset.bound) { el.dataset.bound = '1'; bindAmountFormat(el); } }
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); });

/* ---------- старт ---------- */
render();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
