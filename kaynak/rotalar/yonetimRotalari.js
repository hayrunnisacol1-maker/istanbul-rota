import { istatistikleriGetir } from '../modules/yonetim-istatistikleri.js';
import { yonetimYorumlari, yorumGuncelle, yorumSil } from '../controller/yorumDenetleyicisi.js';
import { sonHataKayitlari } from '../hizmetler/gunlukHizmeti.js';
import { ibbTurizmKaydet } from '../controller/ibbDenetleyicisi.js';
import { googleDurakKaydet } from '../controller/googleMekanDenetleyicisi.js';
import { otomatikDurakKaydet, otomatikDurakSil } from '../controller/osmDenetleyicisi.js';
import { seferKaydet, seferSil } from '../modules/sefer-yonetimi.js';
import { Router } from 'express';
import { Durak, Rol } from '../modeller/modeller.js';
import { csrfBelirteci, icerikYetkisi, yoneticiGerekli } from '../middleware/yetkilendirme.js';
import { bolumler, kaydet, listele, sil } from '../modules/yonetim.js';

export const adminRotalari = Router();
export const yonetimApiRotalari = Router();
// Asenkron rota hatalarını Express'e iletir.
export const asenkron = islem => (istek, yanit, sonraki) => Promise.resolve().then(() => islem(istek, yanit)).catch(sonraki);

// Panel erişimini yönetici rolüyle sınırlar.
adminRotalari.use((istek, yanit, sonraki) => {
  if (!istek.kullanici) return yanit.redirect('/admin/login');
  return yoneticiGerekli(istek, yanit, sonraki);
});

// İstenen yönetim ekranını sunar.
function paneliGoster(yanit, istek, sayfa, veri = {}) {
  yanit.render('yonetim/' + sayfa, { ...veri, etkinSayfa: '/admin' + (istek.path === '/' ? '' : istek.path),
    kullanici: istek.kullanici, csrf: csrfBelirteci(istek) });
}

adminRotalari.get('/', asenkron(async (istek, yanit) =>
  paneliGoster(yanit, istek, 'ana-sayfa', { istatistik: await istatistikleriGetir() })));
adminRotalari.get('/istatistikler', asenkron(async (istek, yanit) =>
  paneliGoster(yanit, istek, 'istatistikler', { istatistik: await istatistikleriGetir() })));
adminRotalari.get('/yorumlar', asenkron(async (istek, yanit) =>
  paneliGoster(yanit, istek, 'yorumlar', { yorumlar: await yonetimYorumlari() })));
adminRotalari.post('/yorumlar/:id', asenkron(yorumGuncelle));
adminRotalari.post('/yorumlar/:id/sil', asenkron(yorumSil));
yonetimApiRotalari.put('/yorumlar/:id', yoneticiGerekli, asenkron(yorumGuncelle));
yonetimApiRotalari.get('/istatistikler', yoneticiGerekli, asenkron(async (_istek, yanit) =>
  yanit.set('Cache-Control', 'no-store').json(await istatistikleriGetir())));
yonetimApiRotalari.get('/ulasim_araclari', yoneticiGerekli, asenkron(async (_istek, yanit) =>
  yanit.set('Cache-Control', 'no-store').json(await listele('ulasim_araclari'))));

// Yönetim yanıtlarının önbelleğe alınmasını engeller.
yonetimApiRotalari.use(['/csrf', '/kullanicilar', '/kullanici', '/rol'], (_istek, yanit, sonraki) => {
  yanit.set('Cache-Control', 'private, no-store');
  sonraki();
});
yonetimApiRotalari.get('/csrf', icerikYetkisi, (istek, yanit) => yanit.json({ csrfToken: csrfBelirteci(istek) }));
yonetimApiRotalari.get('/log', yoneticiGerekli, (_istek, yanit) =>
  yanit.set('Cache-Control', 'no-store').json({ hatalar: sonHataKayitlari() }));
yonetimApiRotalari.get(['/kullanicilar', '/kullanici'], yoneticiGerekli, asenkron(async (_istek, yanit) => yanit.json(await listele('kullanici'))));
yonetimApiRotalari.get('/rol', yoneticiGerekli, asenkron(async (_istek, yanit) => yanit.json(await Rol.findAll({ order: [['id', 'ASC']] }))));

yonetimApiRotalari.post('/seferler', icerikYetkisi, asenkron(async (istek, yanit) =>
  yanit.status(201).json(await seferKaydet(istek.body ?? {}))));
yonetimApiRotalari.put('/seferler/:id', icerikYetkisi, asenkron(async (istek, yanit) =>
  yanit.json(await seferKaydet(istek.body ?? {}, istek.params.id))));
// Seçilen seferi siler.
yonetimApiRotalari.delete('/seferler/:id', icerikYetkisi, asenkron(async (istek, yanit) => {
  await seferSil(istek.params.id);
  yanit.status(204).end();
}));

yonetimApiRotalari.post('/veri/ibb/turizm', icerikYetkisi, asenkron(ibbTurizmKaydet));
yonetimApiRotalari.put('/veri/ibb/turizm/:id', icerikYetkisi, asenkron(ibbTurizmKaydet));
yonetimApiRotalari.delete('/veri/ibb/turizm/:id', icerikYetkisi, asenkron(otomatikDurakSil));

yonetimApiRotalari.post('/duraklar/veri', icerikYetkisi, asenkron(googleDurakKaydet));
yonetimApiRotalari.put('/duraklar/:id/veri', icerikYetkisi, asenkron(googleDurakKaydet));
yonetimApiRotalari.delete('/duraklar/:id/veri', icerikYetkisi, asenkron(otomatikDurakSil));

yonetimApiRotalari.post('/duraklar/otomatik', icerikYetkisi, asenkron(otomatikDurakKaydet));
yonetimApiRotalari.put('/duraklar/:id/otomatik', icerikYetkisi, asenkron(otomatikDurakKaydet));
yonetimApiRotalari.delete('/duraklar/:id/otomatik', icerikYetkisi, asenkron(otomatikDurakSil));

// Form ve JSON uçları aynı doğrulama ve veritabanı işlemlerini çağırır.
for (const [ad, bolum] of Object.entries(bolumler)) {
  const yetki = ['kullanici', 'ulasim_araclari'].includes(ad) ? yoneticiGerekli : icerikYetkisi;
  const yol = '/' + ad;
  const apiYollari = ['/' + bolum.api, ...({ kullanici: ['/kullanicilar'], duraklar: ['/duraklar'], gorseller: ['/gorsellers'], duyurular: ['/duyurular'] }[ad] ?? [])];
  // Çoğul yönetim uçları başarılı işlemlerde JSON gövdeli 200 döndürür.
  // Çoğul yönetim adreslerini tanır.
  const cogulApiYolu = istek => /^\/(kullanicilar|duraklar|ulasim_araclari|gorsellers?|duyurular)(?:\/|$)/i.test(istek.path);
  const kayitYollari = apiYollari.map(adres => adres + '/:id');
  // İlgili yönetim bölümünü gösterir.
  adminRotalari.get(yol, yetki, asenkron(async (istek, yanit) => {
    const [kayitlar, duraklar] = await Promise.all([
      listele(ad), ad === 'ulasim_araclari' ? Durak.findAll({ order: [['isim', 'ASC']] }) : ['duraklar', 'gorseller', 'duyurular'].includes(ad) ? Durak.findAll({ where: { aktarma_mi: false }, order: [['isim', 'ASC']] }) : [],
    ]);
    paneliGoster(yanit, istek, ad, { bolum, kayitlar, duraklar });
  }));
  // Yeni panel kaydı oluşturur.
  adminRotalari.post(yol, yetki, asenkron(async (istek, yanit) => {
    await kaydet(ad, istek.body, null, istek.kullanici.id, istek.file);
    yanit.redirect(303, '/admin' + yol);
  }));
  // Formda düzenlenen kaydı günceller.
  adminRotalari.post(yol + '/:id', yetki, asenkron(async (istek, yanit) => {
    await kaydet(ad, istek.body, istek.params.id, istek.kullanici.id, istek.file);
    yanit.redirect(303, '/admin' + yol);
  }));
  // Formdan seçilen kaydı siler.
  adminRotalari.post(yol + '/:id/sil', yetki, asenkron(async (istek, yanit) => {
    await sil(ad, istek.params.id, istek.kullanici.id);
    yanit.redirect(303, '/admin' + yol);
  }));
  // HTML formları POST kullanır. HTTP istemcileri aynı panel kaynağını PUT ve DELETE ile yönetebilir.
  adminRotalari.put(yol + '/:id', yetki, asenkron(async (istek, yanit) =>
    yanit.json(await kaydet(ad, istek.body, istek.params.id, istek.kullanici.id, istek.file))));
  // Seçilen panel kaydını siler.
  adminRotalari.delete(yol + '/:id', yetki, asenkron(async (istek, yanit) => {
    await sil(ad, istek.params.id, istek.kullanici.id);
    yanit.json({ silindi: true });
  }));
  yonetimApiRotalari.post(apiYollari, yetki, asenkron(async (istek, yanit) =>
    yanit.status(cogulApiYolu(istek) ? 200 : 201).json(await kaydet(ad, istek.body, null, istek.kullanici.id, istek.file))));
  yonetimApiRotalari.put(kayitYollari, yetki, asenkron(async (istek, yanit) =>
    yanit.json(await kaydet(ad, istek.body, istek.params.id, istek.kullanici.id, istek.file))));
  // API üzerinden kayıt siler.
  yonetimApiRotalari.delete(kayitYollari, yetki, asenkron(async (istek, yanit) => {
    await sil(ad, istek.params.id, istek.kullanici.id);
    if (cogulApiYolu(istek)) return yanit.json({ silindi: true });
    yanit.status(204).end();
  }));
}
