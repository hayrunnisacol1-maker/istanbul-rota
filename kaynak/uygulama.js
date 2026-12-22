import { yorumYazariGerekli } from './controller/yorumDenetleyicisi.js';
import { blogRotalari } from './controller/blogDenetleyicisi.js';
import { durakDogrulamaRotalari } from './controller/durakDogrulamaDenetleyicisi.js';
import { rotaApiRotalari } from './rotalar/rotaApiRotalari.js';
import { siteHaritasiRotalari } from './rotalar/siteHaritasiRotalari.js';
import { cevrimiciKullanicilar, sayfaSayaci, toplamZiyaret } from './modules/ziyaret-sayaci.js';
import { gorselYukle, profilFotografiYukle } from './middleware/dosya-yukleme.js';
import './rotalar/apiRotalari.js';
import { apiGecidi, oturumsuzApi } from './hizmetler/apiGecidi.js';
import { sunucuHatasiniKaydet } from './hizmetler/gunlukHizmeti.js';
import express from 'express';
import session from 'express-session';
import { randomBytes } from 'node:crypto';
import { adminRotalari, yonetimApiRotalari } from './rotalar/yonetimRotalari.js';
import { girisRotalari } from './rotalar/girisRotalari.js';
import { MysqlOturumDeposu, oturumSuresi } from './modules/oturum-deposu.js';
import { csrfKontrolu, icerikYetkisi, kimligiYukle } from './middleware/yetkilendirme.js';
import { fileURLToPath } from 'node:url';
import { sayfaYonlendiricisi } from './controller/sayfalar.js';

export const uygulama = express();

// Görünümler sunucuda EJS ile hazırlanır. Tarayıcı yalnızca genel klasöründeki dosyaları alır.
uygulama.set('view engine', 'ejs');
uygulama.set('views', fileURLToPath(new URL('./views/', import.meta.url)));
uygulama.get('/dosyalar/bicimler/yonetim.css', (_istek, yanit) =>
  yanit.sendFile(fileURLToPath(new URL('./bicimler/yonetim.css', import.meta.url))));
uygulama.use('/dosyalar', express.static(fileURLToPath(new URL('../genel/', import.meta.url))));
const uretim = process.env.NODE_ENV === 'production';
const oturumSirri = process.env.SESSION_SECRET || (uretim ? '' : randomBytes(32).toString('hex'));
if (oturumSirri.length < 32) throw new Error('SESSION_SECRET en az 32 karakter olmalı.');

uygulama.use(express.json({ limit: '32kb' }));
uygulama.use(express.urlencoded({ extended: false, limit: '32kb' }));
// Sayaç sorguları izleme isteğidir. Çerezi okumaz ve oturum süresini uzatmaz.
uygulama.get('/api/ziyaretci-sayaci', (istek, yanit, sonraki) => toplamZiyaret(istek, yanit).catch(sonraki));
uygulama.get('/api/cevrimici-kullanicilar', (istek, yanit, sonraki) => cevrimiciKullanicilar(istek, yanit).catch(sonraki));
// Hesap ve doğrulama uçları oturuma dokunmaz. Rota POST, anonim gezi sayacını günceller.
oturumsuzApi.use(rotaApiRotalari, durakDogrulamaRotalari);
uygulama.use('/api', oturumsuzApi);
uygulama.use(session({
  name: 'rota.sid', secret: oturumSirri, store: new MysqlOturumDeposu(),
  resave: false, saveUninitialized: false, rolling: true,
  cookie: { httpOnly: true, sameSite: 'lax', secure: uretim, maxAge: oturumSuresi },
}));
uygulama.use(kimligiYukle);
// Multipart form verisi CSRF kontrolünden önce ayrıştırılır. Dosya ayrıştırma yalnızca yetkili isteklere açılır.
uygulama.use((istek, yanit, sonraki) => {
  if (!['POST', 'PUT'].includes(istek.method) || !istek.is('multipart/form-data') ||
      !/^\/(?:admin\/gorseller|api\/gorsellers?)(?:\/\d+)?\/?$/.test(istek.path)) return sonraki();
  icerikYetkisi(istek, yanit, () => gorselYukle(istek, yanit, sonraki));
});
// Profil fotoğrafı yalnızca giriş yapan kullanıcı için ayrıştırılır. Kaydetmeden önce CSRF doğrulanır.
uygulama.post('/profil', yorumYazariGerekli, profilFotografiYukle);
uygulama.post(['/akis/paylas', '/api/akiss'], yorumYazariGerekli, profilFotografiYukle);
uygulama.use(csrfKontrolu);
uygulama.use(sayfaSayaci);
uygulama.use(girisRotalari);
uygulama.use(siteHaritasiRotalari);
uygulama.use('/admin', (_istek, yanit, sonraki) => { yanit.set('Cache-Control', 'no-store'); sonraki(); }, adminRotalari);
uygulama.use('/api', yonetimApiRotalari, apiGecidi);
uygulama.use(blogRotalari, sayfaYonlendiricisi);

uygulama.use((hata, istek, yanit, sonraki) => {
  if (yanit.headersSent) return sonraki(hata);
  const durum = hata.durum ?? hata.status ?? ({
    SequelizeValidationError: 400, SequelizeUniqueConstraintError: 409, SequelizeForeignKeyConstraintError: 409,
  }[hata.name] ?? 500);
  if (durum >= 500) sunucuHatasiniKaydet(istek, durum);
  const mesaj = hata.durum ? hata.message : ({
    400: 'Form veya istek alanları geçersiz.', 409: 'Kayıt çakıştı veya başka bir kayda bağlı.',
    413: 'İstek çok büyük.',
  }[durum] ?? 'İstek tamamlanamadı.');
  if (istek.originalUrl.startsWith('/api/') || ['PUT', 'DELETE'].includes(istek.method)) {
    return yanit.status(durum).json({ hata: mesaj });
  }
  yanit.status(durum).render('yonetim/hata', { mesaj, geri: istek.originalUrl.startsWith('/admin') ? '/admin' : '/login' });
});
