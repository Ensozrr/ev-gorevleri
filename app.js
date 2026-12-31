import { createStore, SHARED } from './store.js?v=10';

// ---- Ayarlar ----------------------------------------------------------------
// Uygulamanın başlangıç tarihi: bundan önceki günlere gidilemez.
const START = '2026-12-31';

// Hazır ortak görevler (id değişmemeli). Uygulama içinden eklenen ortak görevler veritabanında durur.
// Her görev, yapan kişiye GOLD kadar (1) altın kazandırır.
const GOLD = 1;
const TASKS = [
  { id: 'supurme',  emoji: '🧹', title: 'Evi süpür',                    done: 'evi süpürdü' },
  { id: 'kedi-su',  emoji: '💧', title: 'Kedilerin suyunu değiştir',    done: 'kedilerin suyunu değiştirdi' },
  { id: 'kedi-kap', emoji: '🐱', title: 'Kedilerin kaplarını değiştir', done: 'kedilerin kaplarını değiştirdi' },
  { id: 'mutfak',   emoji: '🍽️', title: 'Mutfağı topla',                done: 'mutfağı topladı' },
  { id: 'ortalik',  emoji: '🧺', title: 'Ortalığı topla',               done: 'ortalığı topladı' },
  { id: 'cop',      emoji: '🗑️', title: 'Çöpü dışarı bırak',            done: 'çöpü dışarı bıraktı' },
  { id: 'ekmek',    emoji: '🥖', title: 'Eve ekmek al',                 done: 'eve ekmek aldı' },
];
// Görevler gün içinde birden fazla kez (aynı ya da farklı kişi tarafından) yapılabilir.
// Bir görevi günde tek sefere sınırlamak için o satıra  once: true  ekleyin.
const COIN = '<img class="gold" src="icons/altin.png" alt="altın" width="22" height="22">';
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

// Profil simgeleri: aile üyelerininki sabit, diğerlerine sıradaki simge verilir.
const MY_FACE = { enes: '🦁', elifnur: '🐦', havva: '🌸', salih: '🐯', emir: '🐺' };
const FACES = ['🦊', '🐼', '🐰', '🐨', '🐸', '🐵', '🦉', '🐙', '🐶', '🐱'];
const slotOf = (name) => Math.max(0, allUsers().findIndex((u) => same(u, name)));
const colorFor = (name) => COLORS[slotOf(name) % COLORS.length];
const av = (name, size = '') =>
  `<span class="av ${size}" style="--c:${colorFor(name)}" title="${esc(name)}">${MY_FACE[nameKey(name)] || FACES[slotOf(name) % FACES.length]}</span>`;
const taskById = (id) => TASKS.find((t) => t.id === id) || { id, emoji: '✅', title: id, done: id };
// Kişiye özel görevlerin kaydında başlık da saklanır; görev sonradan silinse bile adı bilinir.
const taskOf = (it) => (it.title
  ? { emoji: it.emoji || '📌', title: it.title, done: `“${it.title}” görevini yaptı` }
  : taskById(it.task));
const nameKey = (n) => String(n || '').toLocaleLowerCase('tr-TR');
const same = (a, b) => nameKey(a) === nameKey(b);
// Kayıtta saklanan altın kullanılır; geri alınınca kazanılan kadar düşülür.
const coinsOf = (it) => (typeof it.coins === 'number' ? it.coins : GOLD);

// ---- Durum ------------------------------------------------------------------
const state = {
  store: null,
  user: session.load(),
  profile: session.load(), // simgesine dokunulan, görevlerine bakılan kişi
  today: todayKey(),
  date: todayKey(),
  items: new Map(),   // kayıt id -> kayıt
  byDT: new Map(),    // "tarih_görev" -> [kayıtlar, saate göre]
  users: [],          // [{ name, gold: toplam altın, tasks: { id: kişisel görev } }]
  shared: {},         // { tasks: { id: eklenen ortak görev }, hidden: { id: true → kaldırılan hazır görev } }
  edit: false,        // ortak görevleri düzenleme modu
  rangeKey: '',
  unsub: null,
};
if (state.date < START) state.date = START;

const viewRange = () => { const s = weekStart(state.date); return [s, addDays(s, 6)]; };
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
const visibleOn = (t, d) => t.date <= d && (t.repeat === 'daily' || !t.done || t.done === d);
const personalOn = (name, d) => personalTasks(name).filter((t) => visibleOn(t, d));

// Ortak görevler: hazır liste (kaldırılanlar hariç) + ev halkının ekledikleri.
const isHidden = (id) => Boolean(state.shared.hidden?.[id]);
const extraShared = () => Object.entries(state.shared.tasks || {})
  .filter(([, t]) => t && t.title)
  .map(([id, t]) => ({ id, to: SHARED, ...t, once: t.repeat !== 'daily' }))
  .sort((a, b) => a.at - b.at);
const sharedOn = (d) => [
  ...TASKS.filter((t) => !isHidden(t.id) || getAll(d, t.id).length), // yapıldığı günde görünmeye devam eder
  ...extraShared().filter((t) => visibleOn(t, d)),
];
const findAdded = (id) => {
  const s = extraShared().find((t) => t.id === id);
  if (s) return s;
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
  if (!state.profile) state.profile = state.user;
  $('#me').innerHTML = state.user ? `${esc(state.user)} · Çıkış` : '';
  renderProfiles();
  renderDays();
  $('#main').innerHTML = renderTasks();
}

// Netflix tarzı profil simgeleri. Kırmızı sayı: bugün bekleyen kişisel görev.
function renderProfiles() {
  $('#profiles').innerHTML = allUsers().map((u) => {
    // Başka haftaya bakılırken bugünün kayıtları yüklü değildir; yanlış sayı göstermemek için gizlenir.
    const left = state.today > viewRange()[1] ? 0 : personalOn(u, state.today).filter((t) => !t.done && !getAll(state.today, t.id).length).length;
    return `<button class="profile" data-profile="${esc(u)}" aria-pressed="${same(u, state.profile)}">
      <span class="tile">${av(u, 'xl')}${left ? `<span class="badge" aria-label="${left} görev bekliyor">${left}</span>` : ''}</span>
      <span class="pname">${esc(u)}</span></button>`;
  }).join('');
}

function renderDays() {
  const [s, e] = viewRange();
  $('#prev').disabled = s <= START;
  $('#next').disabled = e >= state.today;
  $('#days').innerHTML = DOW.map((name, i) => {
    const d = addDays(s, i);
    const off = d > state.today || d < START;
    return `<button class="d ${d === state.today ? 'today' : ''}" data-day="${d}" aria-pressed="${d === state.date}" aria-label="${fmt.long(d)}" ${off ? 'disabled' : ''}><small>${name}</small><b>${fromKey(d).getDate()}</b></button>`;
  }).join('');
}

function renderTasks() {
  const d = state.date;
  const who = state.profile;
  const row = (t, all, attr, info, extra = '') => {
    const meta = all.length
      ? all.map((it) => `<span class="who-time">${av(it.user, 'sm')}<b>${esc(it.user)}</b></span>`).join('')
      : info ? `<span>${info}</span>` : '';
    const mine = all.filter((it) => same(it.user, state.user)).pop();
    const links = (mine ? `<button class="link del" data-undo="${esc(mine.id)}">Geri al</button>` : '') + extra;
    const inner = `<span class="emoji">${esc(t.emoji)}</span>
      <span><div class="title-row"><span class="title">${esc(t.title)}</span>${COIN}</div>${meta ? `<div class="meta">${meta}</div>` : ''}</span>
      <span class="check">${all.length > 1 ? `×${all.length}` : '✓'}</span>`;
    const cls = `task ${all.length ? 'done' : ''}`;
    return `<div class="ptask">${attr ? `<button class="${cls}" ${attr}>${inner}</button>` : `<div class="${cls} readonly">${inner}</div>`}${links ? `<div class="links">${links}</div>` : ''}</div>`;
  };

  const personal = who ? personalOn(who, d) : [];
  const personalHtml = personal.length
    ? `<div class="tasks">${personal.map((t) => {
      const all = getAll(d, t.id);
      const info = `${t.repeat === 'daily' ? 'Her gün' : 'Bir kez'}${same(t.by, t.to) ? '' : ` · ${esc(t.by)} ekledi`}`;
      const del = same(t.by, state.user) && !(all.length && t.repeat !== 'daily') ? `<button class="link del" data-del="${esc(t.id)}">Görevi sil</button>` : '';
      return row(t, all, same(t.to, state.user) ? `data-ptask="${esc(t.id)}"` : '', info, del);
    }).join('')}</div>`
    : `<p class="empty sec-empty">Kişisel görev yok.</p>`;

  // Toplam altın kişinin kendi belgesinde durur; yanında seçili günün kazancı görünür.
  const dayGold = (u) => [...state.items.values()].filter((it) => it.date === d && same(it.user, u)).reduce((n, it) => n + coinsOf(it), 0);
  const gold = allUsers().map((u) => [u, Math.max(0, state.users.find((x) => same(x.name, u))?.gold || 0), dayGold(u)])
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'tr'));
  const max = Math.max(1, ...gold.map((g) => g[1]));
  const medal = ['🥇', '🥈', '🥉'];
  return `
    <div class="sec-head"><h2>${who ? `${av(who, 'sm')} ${esc(who)}` : 'Kişisel görevler'}</h2><button class="add-btn" data-action="add">+ Görev ekle</button></div>
    ${personalHtml}
    <div class="sec-head"><h2>🏠 Ortak görevler</h2><button class="link" data-action="edit">${state.edit ? 'Bitti' : 'Düzenle'}</button></div>
    <div class="tasks">${sharedOn(d).map((t) => row(t, getAll(d, t.id), `data-task="${esc(t.id)}"`,
      t.by ? `${t.once ? 'Bir kez' : 'Her gün'} · ${esc(t.by)} ekledi` : '',
      state.edit && !isHidden(t.id) ? `<button class="link del danger" data-rm="${esc(t.id)}">Kaldır</button>` : '')).join('')}
      <button class="add-row" data-action="add-shared">+ Ortak görev ekle</button></div>
    ${state.edit && TASKS.some((t) => isHidden(t.id)) ? `<div class="removed"><p class="lbl">Kaldırılanlar (geri getirmek için dokun)</p>
      <div class="opts">${TASKS.filter((t) => isHidden(t.id)).map((t) => `<button class="chip opt" data-restore="${t.id}">${t.emoji} ${esc(t.title)}</button>`).join('')}</div></div>` : ''}
    <div class="card"><h2>${COIN} Kim ne kadar altın kazandı?</h2>
      <div class="rank">${gold.map(([u, n, day], i) => `
        <div class="rank-row" style="--c:${colorFor(u)}">${av(u)}
          <span>${esc(u)} ${n && medal[i] ? medal[i] : ''}${day ? `<small class="muted"> ${d === state.today ? 'bugün' : 'o gün'} +${day}</small>` : ''}
            <div class="bar"><i style="width:${(n / max) * 100}%"></i></div></span>
          <b class="coins">${n} ${COIN}</b></div>`).join('')}</div></div>`;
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
  const added = findAdded(taskId);
  const t = added || taskById(taskId);
  if (busy.has(taskId)) return;
  busy.add(taskId);
  try {
    if (all.length) {
      const last = all[all.length - 1];
      if (t.once) { toast(`Bu görevi ${last.user} ${fmt.time(last.at)}'de yaptı`); return; }
      const who = last.user === state.user ? 'Sen' : last.user;
      const ok = await ask(`"${t.title}" en son ${who} tarafından ${fmt.time(last.at)}'de yapıldı. Sen tekrar yaptın mı? (+${GOLD} altın)`, 'Evet, yaptım');
      if (!ok) return;
    }
    await state.store.mark(d, taskId, state.user, GOLD, added ? { title: t.title, emoji: t.emoji } : {}, added && t.once ? SHARED : null);
    toast(`${t.emoji} +${GOLD} altın kazandın`);
    if (navigator.vibrate) navigator.vibrate(15);
  } catch (err) {
    console.error(err);
    toast('Kaydedilemedi. İnternet bağlantını kontrol et.');
  } finally { busy.delete(taskId); }
}

async function onRemoveShared(id) {
  const added = findAdded(id);
  const t = added || taskById(id);
  if (!(await ask(`“${t.title}” ortak görevlerden kaldırılsın mı? Herkesin listesinden çıkar, kazanılmış altınlar silinmez.`, 'Kaldır'))) return;
  try {
    if (added) await state.store.removeTask(SHARED, id);
    else await state.store.setHidden(id, true);
    toast('Görev kaldırıldı');
  } catch (err) { console.error(err); toast('Kaldırılamadı.'); }
}
async function onRestore(id) {
  try { await state.store.setHidden(id, false); toast('Görev geri geldi'); } catch (err) { console.error(err); toast('Geri getirilemedi.'); }
}

async function onPersonal(id) {
  const t = findAdded(id);
  if (!t || !same(t.to, state.user)) return;
  const d = state.date;
  const it = getAll(d, id)[0];
  if (it) return onUndo(it.id);
  if (busy.has(id)) return; // çift dokunuşta iki kez altın yazılmasın
  busy.add(id);
  try {
    await state.store.mark(d, id, state.user, GOLD, { title: t.title, emoji: t.emoji }, t.repeat === 'daily' ? null : t.to);
    toast(`${t.emoji} +${GOLD} altın kazandın`);
    if (navigator.vibrate) navigator.vibrate(15);
  } catch (err) {
    console.error(err);
    toast('Kaydedilemedi. İnternet bağlantını kontrol et.');
  } finally { busy.delete(id); }
}
const busy = new Set();

async function onDelete(id) {
  const t = findAdded(id);
  if (!t || !same(t.by, state.user)) return;
  const who = same(t.to, state.user) ? '' : `${t.to} için eklediğin `;
  if (!(await ask(`${who}“${t.title}” görevi silinsin mi? Kazanılmış altınlar silinmez.`, 'Sil'))) return;
  try { await state.store.removeTask(t.to, id); toast('Görev silindi'); } catch (err) { console.error(err); toast('Silinemedi.'); }
}

// ---- Görev ekleme penceresi -------------------------------------------------
const EMOJIS = ['📌', '🧺', '👕', '🍳', '🛒', '🚿', '🪴', '🐱', '📚', '🧽', '🛏️', '🔧'];
const draft = { to: '', emoji: EMOJIS[0], repeat: 'once' };
function drawAdd() {
  const opt = (key, val, html) => `<button type="button" class="chip opt" data-key="${key}" data-val="${esc(val)}" aria-pressed="${String(draft[key]) === String(val)}">${html}</button>`;
  $('#addTo').innerHTML = opt('to', SHARED, '🏠 Ortak') + allUsers().map((u) => opt('to', u, `${av(u)}${esc(u)}${same(u, state.user) ? ' (ben)' : ''}`)).join('');
  $('#addEmoji').innerHTML = EMOJIS.map((x) => opt('emoji', x, x)).join('');
  $('#addRepeat').innerHTML = opt('repeat', 'once', 'Bir kez') + opt('repeat', 'daily', 'Her gün');
}
function openAdd(to) {
  Object.assign(draft, { to: to || '', emoji: EMOJIS[0], repeat: 'once' });
  $('#addTitle').value = '';
  drawAdd();
  $('#add').hidden = false;
}
async function submitAdd() {
  const title = $('#addTitle').value.trim().replace(/\s+/g, ' ');
  if (!draft.to) return toast('Görev kime eklensin? Bir kişi seç.');
  if (!title) return toast('Görevin adını yaz.');
  const { to, emoji, repeat } = draft;
  $('#add').hidden = true;
  try {
    await state.store.addTask(to, { title, emoji, repeat, by: state.user, date: state.today, at: Date.now() });
    toast(to === SHARED ? 'Ortak görevlere eklendi' : same(to, state.user) ? 'Görev sana eklendi' : `Görev eklendi: ${to}`);
  } catch (err) { console.error(err); toast('Eklenemedi. İnternet bağlantını kontrol et.'); }
}

async function onUndo(id) {
  const it = state.items.get(id);
  if (!it || !same(it.user, state.user)) return;
  const t = taskOf(it);
  const added = findAdded(it.task);
  if (!(await ask(`"${t.title}" (${fmt.time(it.at)}) işaretini geri almak istiyor musun? ${coinsOf(it)} altın düşülecek.`, 'Geri al'))) return;
  try { await state.store.unmark(it, coinsOf(it), added?.done ? added.to : null); } catch (err) { console.error(err); toast('Geri alınamadı.'); }
}

function go(date) {
  state.date = date < START ? START : date > state.today ? state.today : date;
  subscribe();
  render();
}

// ---- Anlık haberler ---------------------------------------------------------
// Uygulama açıkken biri görev yaparsa ya da bana görev eklerse altta kısa bir mesaj çıkar.
let unsubNew = null;
let sessionAt = Date.now();
const told = new Set();
function watchOthers() {
  unsubNew?.();
  unsubNew = null;
  if (!state.user) return;
  sessionAt = Date.now();
  unsubNew = state.store.subscribeNew(sessionAt, (it) => {
    if (same(it.user, state.user)) return;
    const t = taskOf(it);
    toast(`${it.user} ${t.done} ${t.emoji} +${coinsOf(it)} altın`);
  });
}
function announceNew() {
  if (!state.user) return;
  for (const t of personalTasks(state.user)) {
    if (same(t.by, state.user) || t.done || t.at <= sessionAt || told.has(t.id)) continue;
    told.add(t.id);
    toast(`${t.by} sana görev ekledi: ${t.title} ${t.emoji}`);
  }
}

// ---- Giriş ------------------------------------------------------------------
function showLogin() {
  $('#login').hidden = false;
  const users = allUsers();
  $('#known').innerHTML = users.map((u) => `<button class="profile" data-name="${esc(u)}"><span class="tile">${av(u, 'xl')}</span><span class="pname">${esc(u)}</span></button>`).join('');
}
async function login(name) {
  name = name.trim().replace(/\s+/g, ' ');
  if (!name) return;
  name = cap(name);
  name = allUsers().find((u) => same(u, name)) || name; // ENES / enes aynı kişi
  state.user = name;
  state.profile = name;
  session.save(name);
  $('#login').hidden = true;
  watchOthers();
  render();
  try { await state.store.addUser(name); } catch (e) { console.error(e); }
}

function logout() {
  unsubNew?.();
  unsubNew = null;
  state.user = null;
  state.profile = null;
  session.clear();
  $('#nameInput').value = '';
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
  $('#prev').addEventListener('click', () => go(addDays(state.date, -7)));
  $('#next').addEventListener('click', () => go(addDays(state.date, 7)));
  $('#days').addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (b) go(b.dataset.day); });
  $('#profiles').addEventListener('click', (e) => {
    const b = e.target.closest('[data-profile]');
    if (b) { state.profile = b.dataset.profile; render(); }
  });
  $('#me').addEventListener('click', async () => {
    if (await ask(`${state.user} olarak giriş yaptın. Çıkış yapmak ister misin?`, 'Çıkış yap')) logout();
  });
  $('#main').addEventListener('click', (e) => {
    if (e.target.closest('[data-action="add"]')) return openAdd(state.profile);
    if (e.target.closest('[data-action="add-shared"]')) return openAdd(SHARED);
    if (e.target.closest('[data-action="edit"]')) { state.edit = !state.edit; return render(); }
    const rm = e.target.closest('[data-rm]');
    if (rm) return onRemoveShared(rm.dataset.rm);
    const back = e.target.closest('[data-restore]');
    if (back) return onRestore(back.dataset.restore);
    const del = e.target.closest('[data-del]');
    if (del) return onDelete(del.dataset.del);
    const own = e.target.closest('[data-ptask]');
    if (own) return onPersonal(own.dataset.ptask);
    const undo = e.target.closest('[data-undo]');
    if (undo) return onUndo(undo.dataset.undo);
    const task = e.target.closest('[data-task]');
    if (task) return onTask(task.dataset.task);
  });
  $('#addForm').addEventListener('click', (e) => {
    const o = e.target.closest('[data-key]');
    if (!o) return;
    draft[o.dataset.key] = o.dataset.val;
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
  // Uzun aradan sonra dönünce yeni güne geç.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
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
  state.store.subscribeUsers((users, shared) => {
    state.users = users;
    state.shared = shared;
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
