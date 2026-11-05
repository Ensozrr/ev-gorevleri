import { createStore } from './store.js';

// ---- Ayarlar ----------------------------------------------------------------
// Uygulamanın başlangıç tarihi: bundan önceki günlere gidilemez.
const START = '2026-11-05';

// Günlük görevler. Yeni görev eklemek için bu listeye bir satır ekleyin
// (id değişmemeli; functions/index.js içindeki listeyi de güncelleyin).
// coins: görevi yapan kişinin kazandığı jeton.
const TASKS = [
  { id: 'supurme',  emoji: '🧹', title: 'Evi süpür',                    done: 'evi süpürdü',                    coins: 50 },
  { id: 'kedi-su',  emoji: '💧', title: 'Kedilerin suyunu değiştir',    done: 'kedilerin suyunu değiştirdi',    coins: 10 },
  { id: 'kedi-kap', emoji: '🐱', title: 'Kedilerin kaplarını değiştir', done: 'kedilerin kaplarını değiştirdi', coins: 20 },
  { id: 'mutfak',   emoji: '🍽️', title: 'Mutfağı topla',                done: 'mutfağı topladı',                coins: 30 },
  { id: 'ortalik',  emoji: '🧺', title: 'Ortalığı topla',               done: 'ortalığı topladı',               coins: 30 },
  { id: 'cop',      emoji: '🗑️', title: 'Çöpü dışarı bırak',            done: 'çöpü dışarı bıraktı',            coins: 10 },
  { id: 'ekmek',    emoji: '🥖', title: 'Eve ekmek al',                 done: 'eve ekmek aldı',                 coins: 70 },
];
// Görevler gün içinde birden fazla kez (aynı ya da farklı kişi tarafından) yapılabilir.
// Bir görevi günde tek sefere sınırlamak için o satıra  once: true  ekleyin.
const coin = (n) => `<span class="coin">🪙 ${n} jeton</span>`;
const COLORS = ['#e07a5f', '#3d85c6', '#2a9d6f', '#e09f3e', '#9b5de5', '#d6456b', '#4f6d8f', '#b5651d'];

// ---- Yardımcılar ------------------------------------------------------------
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} },
};

const pad = (n) => String(n).padStart(2, '0');
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = fromKey(k); d.setDate(d.getDate() + n); return toKey(d); };
const weekStart = (k) => { const d = fromKey(k); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return toKey(d); };
const monthStart = (k) => k.slice(0, 8) + '01';
const monthEnd = (k) => { const d = fromKey(k); return toKey(new Date(d.getFullYear(), d.getMonth() + 1, 0)); };
const todayKey = () => toKey(new Date());
const DOW = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const fmt = {
  long: (k) => fromKey(k).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }),
  weekday: (k) => fromKey(k).toLocaleDateString('tr-TR', { weekday: 'long' }),
  short: (k) => fromKey(k).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }),
  month: (k) => fromKey(k).toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' }),
  time: (ms) => new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
};
const cap = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);

function colorFor(name) {
  let h = 0;
  for (const ch of name.toLocaleLowerCase('tr-TR')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}
const av = (name, size = '') =>
  `<span class="av ${size}" style="--c:${colorFor(name)}" title="${esc(name)}">${esc(name.charAt(0).toLocaleUpperCase('tr-TR'))}</span>`;
const taskById = (id) => TASKS.find((t) => t.id === id) || { id, emoji: '✅', title: id, done: id, coins: 0 };
// Kayıtta saklanan jeton kullanılır; böylece ileride jeton değeri değişse de geçmiş toplamlar bozulmaz.
const coinsOf = (it) => (typeof it.coins === 'number' ? it.coins : taskById(it.task).coins);

// ---- Durum ------------------------------------------------------------------
const state = {
  store: null,
  user: ls.get('eg-user'),
  view: ['daily', 'weekly', 'monthly'].includes(ls.get('eg-view')) ? ls.get('eg-view') : 'daily',
  today: todayKey(),
  date: todayKey(),
  items: new Map(),   // kayıt id -> kayıt
  byDT: new Map(),    // "tarih_görev" -> [kayıtlar, saate göre]
  users: [],
  missed: [],       // "Sen yokken" listesi
  rangeKey: '',
  unsub: null,
};
if (state.date < START) state.date = START;

function viewRange() {
  const d = state.date;
  if (state.view === 'weekly') { const s = weekStart(d); return [s, addDays(s, 6)]; }
  if (state.view === 'monthly') return [monthStart(d), monthEnd(d)];
  return [d, d];
}
const getAll = (date, task) => state.byDT.get(`${date}_${task}`) || [];
function indexItems() {
  state.byDT = new Map();
  for (const it of state.items.values()) {
    const k = `${it.date}_${it.task}`;
    if (!state.byDT.has(k)) state.byDT.set(k, []);
    state.byDT.get(k).push(it);
  }
  for (const arr of state.byDT.values()) arr.sort((a, b) => a.at - b.at);
}

function allUsers() {
  const set = new Set(state.users);
  for (const it of state.items.values()) set.add(it.user);
  if (state.user) set.add(state.user);
  return [...set].sort((a, b) => a.localeCompare(b, 'tr'));
}

// ---- Veri aboneliği ---------------------------------------------------------
function subscribe() {
  const [s, e] = viewRange();
  const key = `${s}|${e}`;
  if (key === state.rangeKey) return;
  state.rangeKey = key;
  state.unsub?.();
  state.unsub = state.store.subscribeRange(s, e, (list) => {
    if (state.rangeKey !== key) return;
    state.items = new Map(list.map((it) => [it.id, it]));
    indexItems();
    render();
  });
}

// ---- Çizim ------------------------------------------------------------------
function render() {
  document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === state.view)));
  const [s, e] = viewRange();
  const label = $('#dateLabel');
  if (state.view === 'daily') {
    label.querySelector('b').textContent = state.date === state.today ? 'Bugün' : cap(fmt.weekday(state.date));
    label.querySelector('small').textContent = fmt.long(state.date);
  } else if (state.view === 'weekly') {
    label.querySelector('b').textContent = s <= state.today && state.today <= e ? 'Bu hafta' : 'Hafta';
    label.querySelector('small').textContent = `${fmt.short(s)} – ${fmt.long(e)}`;
  } else {
    label.querySelector('b').textContent = cap(fmt.month(state.date));
    label.querySelector('small').textContent = s <= state.today && state.today <= e ? 'Bu ay' : '';
  }
  $('#prev').disabled = s <= START;
  $('#next').disabled = e >= state.today;
  if (state.user) $('#me').innerHTML = av(state.user, 'lg');

  const main = $('#main');
  const body = state.view === 'daily' ? renderDaily()
    : state.view === 'weekly' ? renderWeekly(s)
    : renderMonthly(s, e);
  main.innerHTML = missedHtml() + body;
}

function renderDaily() {
  const d = state.date;
  const done = TASKS.filter((t) => getAll(d, t.id).length).length;
  const items = TASKS.map((t) => {
    const all = getAll(d, t.id);
    const meta = all.length
      ? all.map((it) => `<span class="who-time">${av(it.user, 'sm')}<span><b>${esc(it.user)}</b> ${fmt.time(it.at)}</span></span>`).join('')
      : `<span>Henüz yapılmadı</span>`;
    const check = all.length > 1 ? `×${all.length}` : '✓';
    const again = all.length && !t.once ? `<span class="again">↻ Tekrar yaptım</span>` : '';
    return `<button class="task ${all.length ? 'done' : ''}" data-task="${t.id}">
      <span class="emoji">${t.emoji}</span>
      <span><div class="title-row"><span class="title">${esc(t.title)}</span>${coin(t.coins)}</div><div class="meta">${meta}</div>${again}</span>
      <span class="check">${check}</span>
    </button>`;
  }).join('');

  const feed = [...state.items.values()].filter((it) => it.date === d).sort((a, b) => b.at - a.at);
  const feedHtml = feed.length
    ? `<ul class="feed">${feed.map((it) => `<li>${av(it.user)}<span><b>${esc(it.user)}</b> ${esc(taskById(it.task).done)} ${taskById(it.task).emoji} <span class="plus">+${coinsOf(it)}</span></span><time>${fmt.time(it.at)}</time>${it.user === state.user ? `<button class="link undo" data-undo="${esc(it.id)}">Geri al</button>` : ''}</li>`).join('')}</ul>`
    : `<p class="empty">Bugün henüz kimse bir görev işaretlemedi.</p>`;

  const earned = feed.reduce((n, it) => n + coinsOf(it), 0);
  return `
    <div class="card">
      <div class="progress-head"><span>Tamamlanan görevler</span><b>${done} / ${TASKS.length}</b></div>
      <div class="bar"><i style="width:${(done / TASKS.length) * 100}%"></i></div>
      <div class="progress-sub">🪙 ${d === state.today ? 'Bugün' : 'O gün'} toplam ${earned} jeton kazanıldı</div>
    </div>
    <div class="tasks">${items}</div>
    <div class="card"><h2>🪙 ${d === state.today ? 'Bugün' : 'O gün'} kim kaç jeton kazandı?</h2>${rankHtml(feed, d, d)}</div>
    <div class="card"><h2>Kim ne yaptı?</h2>${feedHtml}</div>`;
}

// Kişi bazında jeton sıralaması (en çok jeton kazanan üstte).
function rankHtml(list, from, to) {
  const stats = new Map(allUsers().map((u) => [u, { coins: 0, tasks: 0 }]));
  for (const it of list) {
    if (it.date < from || it.date > to) continue;
    const st = stats.get(it.user) || { coins: 0, tasks: 0 };
    st.coins += coinsOf(it);
    st.tasks += 1;
    stats.set(it.user, st);
  }
  const rows = [...stats.entries()].sort((a, b) => b[1].coins - a[1].coins || a[0].localeCompare(b[0], 'tr'));
  const max = Math.max(1, ...rows.map((r) => r[1].coins));
  if (!rows.length) return `<p class="empty">Henüz kayıt yok.</p>`;
  const medal = ['🥇', '🥈', '🥉'];
  return `<div class="rank">${rows.map(([u, st], i) => `
    <div class="rank-row" style="--c:${colorFor(u)}">${av(u)}
      <span>${esc(u)} ${st.coins && medal[i] ? medal[i] : ''}<small class="muted"> · ${st.tasks} görev</small>
        <div class="bar"><i style="width:${(st.coins / max) * 100}%"></i></div></span>
      <b class="coins">🪙 ${st.coins}</b>
    </div>`).join('')}</div>`;
}

function renderWeekly(s) {
  const days = [...Array(7)].map((_, i) => addDays(s, i));
  const list = [...state.items.values()];
  let grid = `<span></span>` + days.map((d, i) => {
    const off = d > state.today || d < START;
    return `<button class="h ${d === state.today ? 'today' : ''}" ${off ? 'disabled' : `data-goto="${d}"`}>${DOW[i]}<b>${fromKey(d).getDate()}</b></button>`;
  }).join('');
  for (const t of TASKS) {
    grid += `<span class="rl" title="${esc(t.title)}">${t.emoji}</span>`;
    grid += days.map((d) => {
      const all = getAll(d, t.id);
      const cls = [d === state.today && 'today', (d > state.today || d < START) && 'future'].filter(Boolean).join(' ');
      const tip = all.map((it) => `${it.user} ${fmt.time(it.at)}`).join(', ');
      const inner = all.length
        ? av(all[all.length - 1].user, 'sm') + (all.length > 1 ? `<span class="cnt">${all.length}</span>` : '')
        : '<span class="dot"></span>';
      return `<span class="c ${cls}" title="${esc(tip)}">${inner}</span>`;
    }).join('');
  }
  const total = new Set(list.map((it) => `${it.date}_${it.task}`)).size;
  const possible = days.filter((d) => d <= state.today && d >= START).length * TASKS.length;
  return `
    <div class="card">
      <div class="week">${grid}</div>
      <div class="legend">${TASKS.map((t) => `<span>${t.emoji} ${esc(t.title)} · ${t.coins}</span>`).join('')}</div>
    </div>
    <div class="card">
      <div class="progress-head"><span>Haftalık tamamlanma</span><b>${total} / ${possible}</b></div>
      <div class="bar"><i style="width:${possible ? (total / possible) * 100 : 0}%"></i></div>
      <div class="progress-sub">🪙 Bu hafta toplam ${list.reduce((n, it) => n + coinsOf(it), 0)} jeton kazanıldı</div>
    </div>
    <div class="card"><h2>🪙 Haftalık jetonlar</h2>${rankHtml(list, s, addDays(s, 6))}</div>`;
}

function renderMonthly(s, e) {
  const list = [...state.items.values()];
  const perDay = new Map();
  for (const it of list) {
    if (!perDay.has(it.date)) perDay.set(it.date, new Set());
    perDay.get(it.date).add(it.task);
  }
  const lead = (fromKey(s).getDay() + 6) % 7;
  let cal = DOW.map((d) => `<span class="dow">${d}</span>`).join('') + '<span></span>'.repeat(lead);
  for (let d = s; d <= e; d = addDays(d, 1)) {
    const off = d > state.today || d < START;
    const n = perDay.get(d)?.size || 0;
    const lvl = off || !n ? '' : `l${Math.min(4, Math.ceil((n / TASKS.length) * 4))}`;
    cal += `<button class="day ${lvl} ${off ? 'off' : ''} ${d === state.today ? 'today' : ''}" ${off ? 'disabled' : `data-goto="${d}"`}>
      ${fromKey(d).getDate()}${off ? '' : `<small>${n}/${TASKS.length}</small>`}</button>`;
  }
  const activeDays = [];
  for (let d = s; d <= e; d = addDays(d, 1)) if (d <= state.today && d >= START) activeDays.push(d);
  const taskStats = TASKS.map((t) => {
    const done = list.filter((it) => it.task === t.id);
    const by = new Map();
    for (const it of done) by.set(it.user, (by.get(it.user) || 0) + 1);
    const who = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([u, n]) => `${av(u, 'sm')}<small class="muted">${n}</small>`).join(' ');
    return `<div class="task-stat"><span class="emoji">${t.emoji}</span>
      <span>${esc(t.title)} <small class="muted">· ${t.coins} jeton</small><div class="who">${who || '<small class="muted">—</small>'}</div></span>
      <b>${new Set(done.map((it) => it.date)).size}/${activeDays.length} gün${done.length ? ` · ${done.length} kez` : ''}<small class="coins coins-sub">🪙 ${done.reduce((n, it) => n + coinsOf(it), 0)}</small></b></div>`;
  }).join('');
  return `
    <div class="card"><div class="cal">${cal}</div></div>
    <div class="card"><h2>🪙 Aylık jetonlar</h2>${rankHtml(list, s, e)}
      <div class="progress-sub">Bu ay toplam ${list.reduce((n, it) => n + coinsOf(it), 0)} jeton kazanıldı</div></div>
    <div class="card"><h2>Görevlere göre</h2><div class="task-stats">${taskStats}</div></div>`;
}

// ---- Eylemler ---------------------------------------------------------------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}

// Uygulama içi onay penceresi (tarayıcının confirm() kutusu bazı cihazlarda çalışmıyor).
function ask(text, yes = 'Evet') {
  return new Promise((resolve) => {
    $('#askText').textContent = text;
    $('#askYes').textContent = yes;
    $('#ask').hidden = false;
    const done = (v) => { $('#ask').hidden = true; $('#askYes').onclick = $('#askNo').onclick = $('#ask').onclick = null; resolve(v); };
    $('#askYes').onclick = () => done(true);
    $('#askNo').onclick = () => done(false);
    $('#ask').onclick = (e) => { if (e.target.id === 'ask') done(false); };
  });
}

async function onTask(taskId) {
  const d = state.date;
  const all = getAll(d, taskId);
  const t = taskById(taskId);
  try {
    if (all.length) {
      const last = all[all.length - 1];
      if (t.once) { toast(`Bu görevi ${last.user} ${fmt.time(last.at)}'de yaptı`); return; }
      const who = last.user === state.user ? 'Sen' : last.user;
      const ok = await ask(`"${t.title}" en son ${who} tarafından ${fmt.time(last.at)}'de yapıldı. Sen tekrar yaptın mı? (+${t.coins} jeton)`, 'Evet, yaptım');
      if (!ok) return;
    }
    await state.store.mark(d, taskId, state.user, t.coins);
    toast(`${t.emoji} +${t.coins} jeton kazandın`);
    if (navigator.vibrate) navigator.vibrate(15);
  } catch (err) {
    console.error(err);
    toast('Kaydedilemedi. İnternet bağlantını kontrol et.');
  }
}

async function onUndo(id) {
  const it = state.items.get(id);
  if (!it || it.user !== state.user) return;
  const t = taskById(it.task);
  if (!(await ask(`"${t.title}" (${fmt.time(it.at)}) işaretini geri almak istiyor musun? ${coinsOf(it)} jeton düşülecek.`, 'Geri al'))) return;
  try { await state.store.unmark(id); } catch (err) { console.error(err); toast('Geri alınamadı.'); }
}

function shift(dir) {
  let d = state.date;
  if (state.view === 'daily') d = addDays(d, dir);
  else if (state.view === 'weekly') d = addDays(d, 7 * dir);
  else { const x = fromKey(d); x.setDate(1); x.setMonth(x.getMonth() + dir); d = toKey(x); }
  if (d > state.today) d = state.today;
  if (d < START) d = START;
  go(d);
}
function go(date, view) {
  state.date = date;
  if (view) { state.view = view; ls.set('eg-view', view); }
  subscribe();
  render();
  window.scrollTo({ top: 0 });
}

// ---- "Sen yokken" özeti -----------------------------------------------------
// Uygulamaya girildiğinde, son girişten beri diğerlerinin yaptıkları gösterilir.
// Uygulama açıkken biri görev işaretlerse ekranın altında kısa bir mesaj çıkar.
const seenKey = () => `eg-seen-${state.user}`;
let unsubNew = null;

function markSeen() {
  if (state.user) ls.set(seenKey(), String(Date.now()));
}

function watchOthers() {
  unsubNew?.();
  state.missed = [];
  if (!state.user) return;
  const sessionStart = Date.now();
  const since = Number(ls.get(seenKey())) || sessionStart; // ilk girişte geçmiş gösterilmez
  markSeen();
  const me = state.user;
  unsubNew = state.store.subscribeNew(since, (it) => {
    if (it.user === me) return;
    if (it.at <= sessionStart) {
      if (!state.missed.some((m) => m.id === it.id)) { state.missed.push(it); render(); }
    } else {
      const t = taskById(it.task);
      toast(`${it.user} ${t.done} ${t.emoji} +${coinsOf(it)} jeton`);
    }
  });
}

function missedHtml() {
  const [s, e] = viewRange();
  // Sonradan geri alınmış işaretleri gösterme.
  const live = state.missed.filter((m) => !(m.date >= s && m.date <= e) || state.items.has(m.id));
  if (!live.length) return '';
  const rows = [...live].sort((a, b) => b.at - a.at).map((it) => {
    const t = taskById(it.task);
    const when = it.date === state.today ? fmt.time(it.at)
      : it.date === addDays(state.today, -1) ? `Dün ${fmt.time(it.at)}`
      : `${fmt.short(it.date)} ${fmt.time(it.at)}`;
    return `<li>${av(it.user)}<span><b>${esc(it.user)}</b> ${esc(t.done)} ${t.emoji} <span class="plus">+${coinsOf(it)}</span></span><time>${when}</time></li>`;
  }).join('');
  return `<div class="card missed">
    <div class="missed-head"><h2>👋 Sen yokken</h2><button class="link" data-action="dismiss">Tamam</button></div>
    <ul class="feed">${rows}</ul></div>`;
}

// ---- Giriş ------------------------------------------------------------------
function showLogin() {
  $('#login').hidden = false;
  const users = allUsers();
  $('#known').innerHTML = users.map((u) => `<button class="chip" data-name="${esc(u)}">${av(u)}${esc(u)}</button>`).join('');
  setTimeout(() => $('#nameInput').focus(), 50);
}
async function login(name) {
  name = name.trim().replace(/\s+/g, ' ');
  if (!name) return;
  name = cap(name);
  markSeen(); // önceki kullanıcı için
  state.user = name;
  ls.set('eg-user', name);
  $('#login').hidden = true;
  watchOthers();
  render();
  try { await state.store.addUser(name); } catch (e) { console.error(e); }
}

// ---- Tema (karanlık / aydınlık) ---------------------------------------------
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const currentTheme = () => document.documentElement.dataset.theme || (darkMQ.matches ? 'dark' : 'light');
function applyTheme(theme) {
  if (theme) document.documentElement.dataset.theme = theme;
  const dark = currentTheme() === 'dark';
  $('#theme').textContent = dark ? '☀️' : '🌙';
  $('#theme').setAttribute('aria-label', dark ? 'Aydınlık temaya geç' : 'Karanlık temaya geç');
  document.querySelector('meta[name="theme-color"]').content = dark ? '#141311' : '#2f7d5b';
}

// ---- Başlat -----------------------------------------------------------------
function bind() {
  applyTheme();
  darkMQ.addEventListener?.('change', () => applyTheme());
  $('#theme').addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    ls.set('eg-theme', next);
    applyTheme(next);
    toast(next === 'dark' ? '🌙 Karanlık tema' : '☀️ Aydınlık tema');
  });
  document.querySelectorAll('.seg button').forEach((b) => b.addEventListener('click', () => go(state.date, b.dataset.view)));
  $('#prev').addEventListener('click', () => shift(-1));
  $('#next').addEventListener('click', () => shift(1));
  $('#dateLabel').addEventListener('click', () => go(state.today));
  $('#me').addEventListener('click', async () => {
    if (await ask(`${state.user} olarak giriş yaptın. Kullanıcı değiştirmek ister misin?`, 'Değiştir')) showLogin();
  });
  $('#main').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="dismiss"]')) { state.missed = []; markSeen(); return render(); }
    const undo = e.target.closest('[data-undo]');
    if (undo) return onUndo(undo.dataset.undo);
    const task = e.target.closest('[data-task]');
    if (task) return onTask(task.dataset.task);
    const g = e.target.closest('[data-goto]');
    if (g) go(g.dataset.goto, 'daily');
  });
  $('#known').addEventListener('click', (e) => {
    const c = e.target.closest('[data-name]');
    if (c) login(c.dataset.name);
  });
  $('#loginForm').addEventListener('submit', (e) => { e.preventDefault(); login($('#nameInput').value); });

  // Gün değişimini takip et: gece yarısı "Bugün" yeni güne geçer.
  const tick = () => {
    const t = todayKey();
    if (t !== state.today) {
      const wasToday = state.date === state.today;
      state.today = t;
      if (wasToday) state.date = t;
      state.rangeKey = '';
      subscribe();
      render();
    }
  };
  setInterval(tick, 30000);
  // Uygulamadan çıkınca "son görülme" kaydedilir; uzun süre sonra dönünce özet yenilenir.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); markSeen(); return; }
    tick();
    if (hiddenAt && Date.now() - hiddenAt > 60000) { watchOthers(); render(); }
  });
  addEventListener('pagehide', markSeen);
}

async function main() {
  bind();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  try {
    state.store = await createStore();
  } catch (err) {
    console.error(err);
    $('#main').innerHTML = `<div class="card"><h2>Bağlantı kurulamadı</h2><p class="empty">${esc(err.message)}</p></div>`;
    return;
  }
  $('#demo').hidden = state.store.mode !== 'demo';
  state.store.subscribeUsers((names) => { state.users = names; if (!$('#login').hidden) showLogin(); });
  subscribe();
  if (state.user) watchOthers();
  render();
  if (!state.user) showLogin();
}

main();
