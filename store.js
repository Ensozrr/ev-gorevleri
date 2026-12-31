// Veri katmanı. firebase-config.js doluysa Firebase (ortak, anlık) kullanılır;
// boşsa "demo" modunda veriler sadece bu cihazın tarayıcısında tutulur.

const FB = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function createStore() {
  const cfg = self.FIREBASE_CONFIG || {};
  const forceDemo = new URLSearchParams(location.search).has('demo'); // ?demo → deneme modu
  if (cfg.apiKey && cfg.projectId && !forceDemo) return firebaseStore(cfg);
  return demoStore();
}

// Ortak görevlerin durduğu özel belge (users koleksiyonunda, isimsiz; kişi listesinde görünmez).
export const SHARED = '@ortak';

const newTaskId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

async function firebaseStore(cfg) {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-auth.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const app = initializeApp(cfg);
  const a = auth.getAuth(app);
  await auth.signInAnonymously(a);

  let db;
  try {
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch {
    db = fs.getFirestore(app);
  }
  const col = (name) => fs.collection(db, name);
  const userDoc = (name) => fs.doc(db, 'users', encodeURIComponent(name.toLocaleLowerCase('tr-TR')));
  const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    mode: 'firebase',

    subscribeRange(start, end, cb) {
      const q = fs.query(col('completions'), fs.where('date', '>=', start), fs.where('date', '<=', end));
      return fs.onSnapshot(q, (s) => cb(rows(s)), (e) => console.error(e));
    },

    subscribeNew(since, cb) {
      const q = fs.query(col('completions'), fs.where('at', '>', since));
      return fs.onSnapshot(q, (s) => {
        for (const ch of s.docChanges()) if (ch.type === 'added') cb({ id: ch.doc.id, ...ch.doc.data() });
      }, (e) => console.error(e));
    },

    subscribeUsers(cb) {
      return fs.onSnapshot(col('users'), (s) => {
        const all = rows(s);
        cb(all.filter((u) => u.name), all.find((u) => u.id === encodeURIComponent(SHARED)) || {});
      }, (e) => console.error(e));
    },

    // extra: kişisel görevin başlığı/emojisi. onceOwner: tek seferlik kişisel görevin sahibi;
    // verilirse görev aynı işlemde "yapıldı" olarak kapanır. Kazanılan altın kişinin toplamına eklenir.
    async mark(date, task, user, coins, extra = {}, onceOwner = null) {
      const b = fs.writeBatch(db);
      b.set(fs.doc(col('completions')), { date, task, user, coins, at: Date.now(), ...extra });
      b.set(userDoc(user), { name: user, gold: fs.increment(coins) }, { merge: true });
      if (onceOwner) b.update(userDoc(onceOwner), { [`tasks.${task}.done`]: date });
      await b.commit();
    },

    // owner: tek seferlik görevin sahibi (kişi ya da SHARED); verilirse görev yeniden açılır.
    async unmark(it, coins, owner = null) {
      const b = fs.writeBatch(db);
      b.delete(fs.doc(db, 'completions', it.id));
      b.update(userDoc(it.user), { gold: fs.increment(-coins) });
      if (owner) b.update(userDoc(owner), { [`tasks.${it.task}.done`]: fs.deleteField() });
      await b.commit();
    },

    // Kişisel görevler, kişinin users belgesindeki "tasks" alanında durur.
    async addTask(to, t) {
      await fs.setDoc(userDoc(to), { ...(to === SHARED ? {} : { name: to }), tasks: { [newTaskId()]: t } }, { merge: true });
    },

    async setHidden(id, hidden) {
      await fs.setDoc(userDoc(SHARED), { hidden: { [id]: hidden } }, { merge: true });
    },

    async removeTask(to, id) {
      await fs.updateDoc(userDoc(to), { [`tasks.${id}`]: fs.deleteField() });
    },

    async addUser(name) {
      await fs.setDoc(userDoc(name), { name, at: Date.now() }, { merge: true });
    },

  };
}

function demoStore() {
  const KEY = 'eg-demo-v1';
  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || { c: {}, u: {} }; } catch { return { c: {}, u: {} }; }
  };
  let data = load();
  const rangeSubs = new Set();
  const newSubs = new Set();
  const userSubs = new Set();
  let seen = new Set(Object.keys(data.c));

  const list = (a, b) => Object.entries(data.c).map(([id, v]) => ({ id, ...v })).filter((x) => x.date >= a && x.date <= b);
  const names = () => [Object.values(data.u).filter((u) => u.name), data.u[SHARED] || {}];
  const ukey = (name) => name.toLocaleLowerCase('tr-TR');

  function emit() {
    for (const s of rangeSubs) s.cb(list(s.a, s.b));
    for (const cb of userSubs) cb(...names());
    for (const id of Object.keys(data.c)) {
      if (seen.has(id)) continue;
      const it = { id, ...data.c[id] };
      for (const s of newSubs) if (it.at > s.since) s.cb(it);
    }
    seen = new Set(Object.keys(data.c));
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
    emit();
  }
  // Aynı tarayıcıdaki diğer sekmelerden gelen değişiklikler (çoklu kullanıcı denemesi için).
  addEventListener('storage', (e) => { if (e.key === KEY) { data = load(); emit(); } });

  const sub = (set, item, initial) => { set.add(item); queueMicrotask(initial); return () => set.delete(item); };

  return {
    mode: 'demo',
    subscribeRange(a, b, cb) { const s = { a, b, cb }; return sub(rangeSubs, s, () => cb(list(a, b))); },
    subscribeNew(since, cb) {
      return sub(newSubs, { since, cb }, () => {
        for (const [id, v] of Object.entries(data.c)) if (v.at > since) cb({ id, ...v });
      });
    },
    subscribeUsers(cb) { return sub(userSubs, cb, () => cb(...names())); },
    async mark(date, task, user, coins, extra = {}, onceOwner = null) {
      data = load();
      const id = `${date}_${task}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      data.c[id] = { date, task, user, coins, at: Date.now(), ...extra };
      const u = (data.u[ukey(user)] ||= { name: user, at: Date.now() });
      u.gold = (u.gold || 0) + coins;
      if (onceOwner) data.u[ukey(onceOwner)].tasks[task].done = date;
      save();
    },
    async unmark(it, coins, owner = null) {
      data = load();
      delete data.c[it.id];
      const u = data.u[ukey(it.user)];
      u.gold = (u.gold || 0) - coins;
      if (owner) delete data.u[ukey(owner)].tasks[it.task].done;
      save();
    },
    async addTask(to, t) {
      data = load();
      const u = (data.u[ukey(to)] ||= to === SHARED ? {} : { name: to, at: Date.now() });
      (u.tasks ||= {})[newTaskId()] = t;
      save();
    },
    async setHidden(id, hidden) { data = load(); ((data.u[SHARED] ||= {}).hidden ||= {})[id] = hidden; save(); },
    async removeTask(to, id) { data = load(); delete data.u[ukey(to)].tasks[id]; save(); },
    async addUser(name) { data = load(); data.u[ukey(name)] = { ...data.u[ukey(name)], name, at: Date.now() }; save(); },
  };
}
