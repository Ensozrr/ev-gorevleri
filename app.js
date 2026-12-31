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

// Oturum: isim hem localStorage'da hem çerezde tutulur. Biri silinirse diğerinden geri gelir;
// böylece kullanıcı "Çıkış yap" demedikçe uygulama tekrar isim sormaz.
const COOKIE_PATH = location.pathname.replace(/[^/]*$/, '');
const session = {
  load() {
    let name = ls.get('eg-user');
    if (!name) {
      const m = document.cookie.match(/(?:^|; )eg-user=([^;]*)/);
      try { name = m ? decodeURIComponent(m[1]) : null; } catch { name = null; }
    }
    if (name) this.save(name); // süreyi her açılışta uzat
    return name || null;
  },
  save(name) {
    ls.set('eg-user', name);
    document.cookie = `eg-user=${encodeURIComponent(name)}; path=${COOKIE_PATH}; max-age=34560000; samesite=lax`;
  },
  clear() {
    ls.set('eg-user', null);
    document.cookie = `eg-user=; path=${COOKIE_PATH}; max-age=0; samesite=lax`;
  },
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
// Kişiye özel görevlerin kaydında başlık da saklanır; görev sonradan silinse bile geçmişte adı görünür.
const isPersonal = (it) => Boolean(it.title);
const taskOf = (it) => (isPersonal(it)
  ? { id: it.task, emoji: it.emoji || '📌', title: it.title, done: `“${it.title}” görevini yaptı`, coins: it.coins }
  : taskById(it.task));
const nameKey = (n) => String(n || '').toLocaleLowerCase('tr-TR');
const same = (a, b) => nameKey(a) === nameKey(b);
// Kayıtta saklanan jeton kullanılır; böylece ileride jeton değeri değişse de geçmiş toplamlar bozulmaz.
const coinsOf = (it) => (typeof it.coins === 'number' ? it.coins : taskById(it.task).coins);

// ---- Durum ------------------------------------------------------------------
const state = {
  store: null,
  user: session.load(),
  view: ['daily', 'weekly', 'monthly'].includes(ls.get('eg-view')) ? ls.get('eg-view') : 'daily',
  today: todayKey(),
  date: todayKey(),
  items: new Map(),   // kayıt id -> kayıt
  byDT: new Map(),    // "tarih_görev" -> [kayıtlar, saate göre]
  users: [],          // [{ name, tasks: { id: kişisel görev } }]
  since: Date.now(),  // bu andan sonra bana eklenen görevler "Sen yokken" kartında görünür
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
  const map = new Map(state.users.map((u) => [nameKey(u.name), u.name]));
  const add = (n) => { if (!map.has(nameKey(n))) map.set(nameKey(n), n); };
  for (const it of state.items.values()) add(it.user);
  if (state.user) add(state.user);
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'tr'));
}

// ---- Kişiye özel görevler ---------------------------------------------------
// repeat: 'once' (yapılana kadar durur) ya da 'daily' (her gün yeniden gelir).
function personalTasks(name) {
  const u = state.users.find((x) => same(x.name, name));
  return Object.entries(u?.tasks || {})
    .filter(([, t]) => t && t.title)
    .map(([id, t]) => ({ id, to: u.name, ...t }))
    .sort((a, b) => a.at - b.at);
}
const personalOn = (name, d) => personalTasks(name).filter((t) =>
  t.date <= d && (t.repeat === 'daily' || !t.done || t.done === d));
const findPersonal = (id) => {
  for (const u of state.users) if (u.tasks?.[id]?.title) return { id, to: u.name, ...u.tasks[id] };
  return null;
};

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

  const personalRow = (t) => {
    const it = getAll(d, t.id)[0];
    const mine = same(t.to, state.user);
    const info = `${t.repeat === 'daily' ? 'Her gün' : 'Bir kez'} · ${same(t.by, t.to) ? 'kendisi ekledi' : `${esc(t.by)} ekledi`}`;
    const meta = it ? `<span class="who-time">${av(it.user, 'sm')}<span><b>${esc(it.user)}</b> ${fmt.time(it.at)}</span></span>` : `<span>${info}</span>`;
    const inner = `<span class="emoji">${esc(t.emoji)}</span>
      <span><div class="title-row"><span class="title">${esc(t.title)}</span>${coin(t.coins)}</div><div class="meta">${meta}</div></span>
      <span class="check">✓</span>`;
    const cls = `task ${it ? 'done' : ''}`;
    const row = mine ? `<button class="${cls}" data-ptask="${esc(t.id)}">${inner}</button>` : `<div class="${cls} readonly">${inner}</div>`;
    const del = same(t.by, state.user) && !(it && t.repeat !== 'daily') ? `<button class="link del" data-del="${esc(t.id)}" aria-label="${esc(t.title)} görevini sil">Görevi sil</button>` : '';
    return `<div class="ptask">${row}${del}</div>`;
  };
  const myTasks = state.user ? personalOn(state.user, d) : [];
  const myHtml = myTasks.length ? `<div class="tasks">${myTasks.map(personalRow).join('')}</div>`
    : `<p class="empty sec-empty">Sana özel görev yok.</p>`;
  const others = allUsers().filter((u) => !same(u, state.user)).map((u) => [u, personalOn(u, d)]).filter(([, l]) => l.length);
  const othersHtml = others.length ? `<div class="sec-head"><h2>👥 Diğerlerinin görevleri</h2></div>
    ${others.map(([u, l]) => `<div class="person">${av(u, 'sm')}<b>${esc(u)}</b><small class="muted">${l.filter((t) => getAll(d, t.id).length).length} / ${l.length}</small></div>
    <div class="tasks">${l.map(personalRow).join('')}</div>`).join('')}` : '';

  const feed = [...state.items.values()].filter((it) => it.date === d).sort((a, b) => b.at - a.at);
  const feedHtml = feed.length
    ? `<ul class="feed">${feed.map((it) => `<li>${av(it.user)}<span><b>${esc(it.user)}</b> ${esc(taskOf(it).done)} ${esc(taskOf(it).emoji)} <span class="plus">+${coinsOf(it)}</span></span><time>${fmt.time(it.at)}</time>${same(it.user, state.user) ? `<button class="link undo" data-undo="${esc(it.id)}">Geri al</button>` : ''}</li>`).join('')}</ul>`
    : `<p class="empty">Bugün henüz kimse bir görev işaretlemedi.</p>`;

  const earned = feed.reduce((n, it) => n + coinsOf(it), 0);
  return `
    <div class="card">
      <div class="progress-head"><span>Tamamlanan ortak görevler</span><b>${done} / ${TASKS.length}</b></div>
      <div class="bar"><i style="width:${(done / TASKS.length) * 100}%"></i></div>
      <div class="progress-sub">🪙 ${d === state.today ? 'Bugün' : 'O gün'} toplam ${earned} jeton kazanıldı</div>
    </div>
    <div class="sec-head"><h2>🙋 Benim görevlerim</h2><button class="add-btn" data-action="add">+ Görev ekle</button></div>
    ${myHtml}
    <div class="sec-head"><h2>🏠 Ortak görevler</h2></div>
    <div class="tasks">${items}</div>
    ${othersHtml}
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

// Haftalık / aylık: kişiye özel görevlerden yapılanlar, ortak görevlerden ayrı kartta.
function personalCard(list) {
  const rows = list.filter(isPersonal).sort((a, b) => b.at - a.at);
  const html = rows.length ? `<ul class="feed">${rows.map((it) => `<li>${av(it.user)}<span><b>${esc(it.user)}</b> ${esc(it.title)} ${esc(taskOf(it).emoji)} <span class="plus">+${coinsOf(it)}</span></span><time>${fmt.short(it.date)}</time></li>`).join('')}</ul>`
    : `<p class="empty">Bu dönemde yapılan kişisel görev yok.</p>`;
  return `<div class="card"><h2>🙋 Yapılan kişisel görevler</h2>${html}</div>`;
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
  const total = new Set(list.filter((it) => !isPersonal(it)).map((it) => `${it.date}_${it.task}`)).size;
  const possible = days.filter((d) => d <= state.today && d >= START).length * TASKS.length;
  return `
    <div class="card">
      <div class="week">${grid}</div>
      <div class="legend">${TASKS.map((t) => `<span>${t.emoji} ${esc(t.title)} · ${t.coins}</span>`).join('')}</div>
    </div>
    <div class="card">
      <div class="progress-head"><span>Ortak görevler, haftalık</span><b>${total} / ${possible}</b></div>
      <div class="bar"><i style="width:${possible ? (total / possible) * 100 : 0}%"></i></div>
      <div class="progress-sub">🪙 Bu hafta toplam ${list.reduce((n, it) => n + coinsOf(it), 0)} jeton kazanıldı</div>
    </div>
    <div class="card"><h2>🪙 Haftalık jetonlar</h2>${rankHtml(list, s, addDays(s, 6))}</div>
    ${personalCard(list)}`;
}

function renderMonthly(s, e) {
  const list = [...state.items.values()];
  const perDay = new Map();
  for (const it of list) {
    if (isPersonal(it)) continue;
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
    <div class="card"><h2>Ortak görevlere göre</h2><div class="task-stats">${taskStats}</div></div>
    ${personalCard(list)}`;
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

async function onPersonal(id) {
  const t = findPersonal(id);
  if (!t || !same(t.to, state.user)) return;
  const d = state.date;
  const it = getAll(d, id)[0];
  if (it) return onUndo(it.id);
  if (busy.has(id)) return; // çift dokunuşta iki kez jeton yazılmasın
  busy.add(id);
  try {
    await state.store.mark(d, id, state.user, t.coins, { title: t.title, emoji: t.emoji }, t.repeat === 'daily' ? null : t.to);
    toast(`${t.emoji} +${t.coins} jeton kazandın`);
    if (navigator.vibrate) navigator.vibrate(15);
  } catch (err) {
    console.error(err);
    toast('Kaydedilemedi. İnternet bağlantını kontrol et.');
  } finally { busy.delete(id); }
}
const busy = new Set();

async function onDelete(id) {
  const t = findPersonal(id);
  if (!t || !same(t.by, state.user)) return;
  const who = same(t.to, state.user) ? '' : `${t.to} için eklediğin `;
  if (!(await ask(`${who}“${t.title}” görevi silinsin mi? Kazanılmış jetonlar silinmez.`, 'Sil'))) return;
  try { await state.store.removeTask(t.to, id); toast('Görev silindi'); } catch (err) { console.error(err); toast('Silinemedi.'); }
}

// ---- Görev ekleme penceresi -------------------------------------------------
const EMOJIS = ['📌', '🧺', '👕', '🍳', '🛒', '🚿', '🪴', '🐱', '📚', '🧽', '🛏️', '🔧'];
const COINS = [10, 20, 30, 50, 70, 100]; // firestore.rules üst sınırı 100
const draft = { to: '', emoji: EMOJIS[0], coins: 20, repeat: 'once' };
function drawAdd() {
  const opt = (key, val, html) => `<button type="button" class="chip opt" data-key="${key}" data-val="${esc(val)}" aria-pressed="${String(draft[key]) === String(val)}">${html}</button>`;
  $('#addTo').innerHTML = allUsers().map((u) => opt('to', u, `${av(u)}${esc(u)}${same(u, state.user) ? ' (ben)' : ''}`)).join('');
  $('#addEmoji').innerHTML = EMOJIS.map((x) => opt('emoji', x, x)).join('');
  $('#addCoins').innerHTML = COINS.map((n) => opt('coins', n, `🪙 ${n}`)).join('');
  $('#addRepeat').innerHTML = opt('repeat', 'once', 'Bir kez') + opt('repeat', 'daily', 'Her gün');
}
function openAdd() {
  Object.assign(draft, { to: '', emoji: EMOJIS[0], coins: 20, repeat: 'once' });
  $('#addTitle').value = '';
  drawAdd();
  $('#add').hidden = false;
}
async function submitAdd() {
  const title = $('#addTitle').value.trim().replace(/\s+/g, ' ');
  if (!draft.to) return toast('Görev kime eklensin? Bir kişi seç.');
  if (!title) return toast('Görevin adını yaz.');
  const { to, emoji, coins, repeat } = draft;
  $('#add').hidden = true;
  try {
    await state.store.addTask(to, { title, emoji, coins, repeat, by: state.user, date: state.today, at: Date.now() });
    toast(same(to, state.user) ? 'Görev sana eklendi' : `Görev eklendi: ${to}`);
  } catch (err) { console.error(err); toast('Eklenemedi. İnternet bağlantını kontrol et.'); }
}

async function onUndo(id) {
  const it = state.items.get(id);
  if (!it || !same(it.user, state.user)) return;
  const t = taskOf(it);
  if (!(await ask(`"${t.title}" (${fmt.time(it.at)}) işaretini geri almak istiyor musun? ${coinsOf(it)} jeton düşülecek.`, 'Geri al'))) return;
  try { await state.store.unmark(id, findPersonal(it.task)?.done ? it.user : null, it.task); } catch (err) { console.error(err); toast('Geri alınamadı.'); }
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
  told.clear();
  const since = Number(ls.get(seenKey())) || sessionStart; // ilk girişte geçmiş gösterilmez
  state.since = since;
  sessionAt = sessionStart;
  markSeen();
  const me = state.user;
  unsubNew = state.store.subscribeNew(since, (it) => {
    if (it.user === me) return;
    if (it.at <= sessionStart) {
      if (!state.missed.some((m) => m.id === it.id)) { state.missed.push(it); render(); }
    } else {
      const t = taskOf(it);
      toast(`${it.user} ${t.done} ${t.emoji} +${coinsOf(it)} jeton`);
    }
  });
}

// Uygulama açıkken bana görev eklenirse haber ver.
let sessionAt = Date.now();
const told = new Set();
const newForMe = () => (state.user ? personalTasks(state.user) : []).filter((t) => !same(t.by, state.user) && t.at > state.since && !t.done);
function announceNew() {
  for (const t of newForMe()) {
    if (t.at <= sessionAt || told.has(t.id)) continue;
    told.add(t.id);
    toast(`${t.by} sana görev ekledi: ${t.title} ${t.emoji}`);
  }
}

function missedHtml() {
  const [s, e] = viewRange();
  // Sonradan geri alınmış işaretleri gösterme.
  const live = state.missed.filter((m) => !(m.date >= s && m.date <= e) || state.items.has(m.id));
  const added = newForMe();
  if (!live.length && !added.length) return '';
  const addedRows = added.map((t) => `<li>${av(t.by)}<span><b>${esc(t.by)}</b> sana görev ekledi: <b>${esc(t.title)}</b> ${esc(t.emoji)}</span><time>${t.date === state.today ? fmt.time(t.at) : fmt.short(t.date)}</time></li>`).join('');
  const rows = addedRows + [...live].sort((a, b) => b.at - a.at).map((it) => {
    const t = taskOf(it);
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
  name = allUsers().find((u) => same(u, name)) || name; // ENES / enes aynı kişi
  markSeen(); // önceki kullanıcı için
  state.user = name;
  session.save(name);
  $('#login').hidden = true;
  watchOthers();
  render();
  try { await state.store.addUser(name); } catch (e) { console.error(e); }
}

function logout() {
  markSeen();
  unsubNew?.();
  unsubNew = null;
  state.missed = [];
  state.user = null;
  session.clear();
  $('#nameInput').value = '';
  $('#me').innerHTML = '';
  render();
  showLogin();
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
    if (await ask(`${state.user} olarak giriş yaptın. Çıkış yapmak ister misin?`, 'Çıkış yap')) logout();
  });
  $('#main').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="dismiss"]')) { state.missed = []; state.since = Date.now(); markSeen(); return render(); }
    if (e.target.closest('[data-action="add"]')) return openAdd();
    const del = e.target.closest('[data-del]');
    if (del) return onDelete(del.dataset.del);
    const own = e.target.closest('[data-ptask]');
    if (own) return onPersonal(own.dataset.ptask);
    const undo = e.target.closest('[data-undo]');
    if (undo) return onUndo(undo.dataset.undo);
    const task = e.target.closest('[data-task]');
    if (task) return onTask(task.dataset.task);
    const g = e.target.closest('[data-goto]');
    if (g) go(g.dataset.goto, 'daily');
  });
  $('#addForm').addEventListener('click', (e) => {
    const o = e.target.closest('[data-key]');
    if (!o) return;
    draft[o.dataset.key] = o.dataset.key === 'coins' ? Number(o.dataset.val) : o.dataset.val;
    drawAdd();
  });
  $('#addForm').addEventListener('submit', (e) => { e.preventDefault(); submitAdd(); });
  $('#addNo').addEventListener('click', () => { $('#add').hidden = true; });
  $('#add').addEventListener('click', (e) => { if (e.target.id === 'add') $('#add').hidden = true; });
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
  navigator.storage?.persist?.().catch(() => {}); // tarayıcı kayıtlı oturumu kendiliğinden silmesin
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW', e));
  try {
    state.store = await createStore();
  } catch (err) {
    console.error(err);
    $('#main').innerHTML = `<div class="card"><h2>Bağlantı kurulamadı</h2><p class="empty">${esc(err.message)}</p></div>`;
    return;
  }
  $('#demo').hidden = state.store.mode !== 'demo';
  state.store.subscribeUsers((users) => {
    state.users = users;
    announceNew();
    render();
    if (!$('#login').hidden) showLogin();
  });
  subscribe();
  if (state.user) watchOthers();
  render();
  if (!state.user) showLogin();
}

main();
