# Ev Görevleri: Kurulum

Uygulama 2 parçadan oluşur:

1. **GitHub Pages**: uygulamanın linki (ücretsiz)
2. **Firebase Firestore**: herkesin ortak gördüğü anlık veri (ücretsiz, kart gerekmez)

`firebase-config.js` boşken uygulama **demo modunda** çalışır, yani veriler sadece o telefonda kalır.

---

## 1) Firebase projesi (≈10 dk)

1. https://console.firebase.google.com adresine Google hesabınla gir → **Proje ekle** → ad: `ev-gorevleri`. Analytics gerekmez.
2. Sol menü → **Build → Authentication** → *Başlayın* → **Anonim (Anonymous)** girişini **etkinleştir**.
3. Sol menü → **Build → Firestore Database** → *Veritabanı oluştur* → konum: **eur3 (europe-west)** → *Üretim modunda başlat*.
4. Firestore → **Kurallar (Rules)** sekmesi → `firestore.rules` dosyasının içeriğini yapıştır → **Yayınla**.
5. ⚙️ **Proje ayarları** → *Uygulamalarınız* → **Web (</>)** simgesi → takma ad: `web` → *Kaydet*.
   Çıkan `firebaseConfig` değerlerini `firebase-config.js` içine kopyala.
6. Authentication → **Ayarlar → Yetkili alan adları** → `KULLANICIADIN.github.io` ekle.

## 2) GitHub Pages ile yayınla

Bu klasörü bir GitHub deposuna yükle → **Settings → Pages** → *Deploy from a branch* → `main` / `root`.
Link şöyle olur: `https://KULLANICIADIN.github.io/DEPO-ADI/`

## 3) Telefona yükleme

- **iPhone:** Linki **Safari**'de aç → Paylaş → **Ana Ekrana Ekle**.
- **Android:** Linki Chrome'da aç → ⋮ → **Uygulamayı yükle** (veya *Ana ekrana ekle*).

## Nasıl çalışır?

- Herkes kendi ismiyle girer. Her görevin bir jeton değeri var; görevi yapan o jetonu kazanır.
- Görevler gün içinde birden fazla kez yapılabilir (ör. mutfak öğlen Ayşe, akşam Mehmet). Her seferinde yapan kişi jeton kazanır.
- Görevler ikiye ayrılır: **Ortak görevler** (herkes yapabilir) ve **kişisel görevler** (sadece sahibi işaretler, herkes görür).
- **+ Görev ekle** ile herkes kendine ya da başkasına görev ekler (bir kez / her gün, 10–100 jeton). Görevi sadece ekleyen silebilir.
- Giriş kalıcıdır; çıkmak için sağ üstteki isim yuvarlağı → **Çıkış yap**.
- Yanlış işaretlenen kaydı sadece işaretleyen kişi "Kim ne yaptı?" listesindeki **Geri al** ile silebilir.
- Uygulamaya girince en üstte **"👋 Sen yokken"** kartı çıkar. Bu kartta son girişinden beri diğerlerinin yaptıkları listelenir. *Tamam*'a basınca kapanır.
- Uygulama açıkken başkası bir görev işaretlerse ekran anında güncellenir ve altta kısa bir mesaj görünür.
- Görevler her gün sıfırdan başlar. Kayıtlar silinmez; **Haftalık** ve **Aylık** sekmeleri aynı kayıtları hafta (Pzt–Paz) ve ay bazında toplar.
- Başlangıç tarihi 5 Kasım 2026'dır (`app.js` → `START`).
- Görevleri değiştirmek için: `app.js` en üstteki `TASKS` listesi.
- Güvenlik notu: Giriş sadece isimle yapılıyor, şifre yok. Linki sadece ev halkıyla paylaş.
- İleride telefona bildirim istersek Firebase Cloud Messaging eklenebilir.
