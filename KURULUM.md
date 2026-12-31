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

- Telefon kullanıcıyı bir kez sorar, sonra hatırlar. Çıkmak için sağ üstteki **isim · Çıkış** düğmesi.
- Üstte herkesin simgesi vardır. Simgeye dokununca o kişinin kişisel görevleri açılır; kırmızı sayı bekleyen görevdir.
- Kişisel görevi sadece sahibi, ortak görevleri herkes işaretler. Ortak görev günde birden çok kez yapılabilir.
- **+ Görev ekle** ile herkes kendine ya da başkasına görev ekler (bir kez / her gün). Sadece ekleyen silebilir.
- **Ortak görevler:** listenin altındaki **+ Ortak görev ekle** ile herkes ekler, **Düzenle → Kaldır** ile herkes çıkarır. Hazır görevler aynı yerden geri getirilir. Eklenenler `users/%40ortak` belgesinde durur.
- Her görev 1 altın kazandırır. Toplam altın, kişinin `users` belgesindeki `gold` alanında tutulur.
- Yanlış işareti sadece yapan kişi görevin altındaki **Geri al** ile kaldırır.
- Başlangıç tarihi 31 Aralık 2026'dır (`app.js` → `START`).
- Görevleri değiştirmek için: `app.js` en üstteki `TASKS` listesi.
- Güvenlik notu: Giriş sadece isimle yapılıyor, şifre yok. Linki sadece ev halkıyla paylaş.
- İleride telefona bildirim istersek Firebase Cloud Messaging eklenebilir.
