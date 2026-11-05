// Veri katmanı. firebase-config.js doluysa Firebase (ortak, anlık) kullanılır;
// boşsa "demo" modunda veriler sadece bu cihazın tarayıcısında tutulur.

const FB = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function createStore() {
  const cfg = self.FIREBASE_CONFIG || {};
  const forceDemo = new URLSearchParams(location.search).has('demo'); // ?demo → deneme modu
  if (cfg.apiKey && cfg.projectId && !forceDemo) return firebaseStore(cfg);
  return demoStore();
}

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
      return fs.onSnapshot(col('users'), (s) => cb(rows(s).map((u) => u.name)), (e) => console.error(e));
    },

    async mark(date, task, user, coins) {
      await fs.addDoc(col('completions'), { date, task, user, coins, at: Date.now() });
    },

    async unmark(id) {
      await fs.deleteDoc(fs.doc(db, 'completions', id));
    },

    async addUser(name) {
      await fs.setDoc(fs.doc(db, 'users', encodeURIComponent(name.toLocaleLowerCase('tr-TR'))), { name, at: Date.now() }, { merge: true });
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
  const names = () => Object.values(data.u).map((u) => u.name);

  function emit() {
    for (const s of rangeSubs) s.cb(list(s.a, s.b));
    for (const cb of userSubs) cb(names());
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
    subscribeUsers(cb) { return sub(userSubs, cb, () => cb(names())); },
    async mark(date, task, user, coins) {
      data = load();
      const id = `${date}_${task}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      data.c[id] = { date, task, user, coins, at: Date.now() };
      save();
    },
    async unmark(id) { data = load(); delete data.c[id]; save(); },
    async addUser(name) { data = load(); data.u[name.toLocaleLowerCase('tr-TR')] = { name, at: Date.now() }; save(); },
  };
}
