import { ulasimHatlariniGrupla } from '../modules/ulasimHatlari.js';
import { desteklenenYonler, iskeleAdlari, sehirHatlariTarifesi } from '../hizmetler/sehirHatlariHizmeti.js';
import { moovitHatlariniGetir } from '../hizmetler/moovitHizmeti.js';
import { csrfBelirteci } from '../middleware/yetkilendirme.js';
import { durakYorumlari, yorumSilebilir } from './yorumDenetleyicisi.js';
import { raporSayaciniArtir } from '../modules/raporlama.js';
import { Op } from 'sequelize';
import { Durak, Duyuru, Gorsel, Kullanici, UlasimBaglanti, Sefer } from '../modeller/modeller.js';
import { Router } from 'express';
import { Yorum } from '../modeller/Yorum.js';
import { Rapor } from '../modeller/Rapor.js';
import { Goruntuleme } from '../modeller/Goruntuleme.js';
import { veritabani } from '../ayarlar/veritabani.js';

export const sayfaYonlendiricisi = Router();

// EJS ilk sayfayı sunar. Harita, aynı katalog verisini JSON olarak alır.
// Şablona kullanıcı ve form belirteci verir.
function oturumBilgisi(istek) {
  return { kullanici: istek.kullanici, csrf: istek.kullanici ? csrfBelirteci(istek) : null };
}

// Sayfa işleyicisinin hatalarını Express’e iletir.
function sayfayiSun(islem) {
  return (istek, yanit, sonraki) => Promise.resolve().then(() => islem(istek, yanit)).catch(sonraki);
}

// Görünür yorumları listeler.
function yorumlariListele(sinir) {
  return Yorum.findAll({
    where: { onayli_mi: true },
    include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] },
      { model: Durak, attributes: ['isim', 'slug'], where: { aktarma_mi: false } }],
    order: [['tarih', 'DESC'], ['id', 'DESC']], limit: sinir,
  });
}

// Kullanıcının ana sayfasını hazırlar.
sayfaYonlendiricisi.get('/', sayfayiSun(async (istek, yanit) => {
  if (!istek.kullanici) return yanit.set('Cache-Control', 'no-store').redirect('/login');
  // Ana sayfada yalnızca yayındaki en güncel duyurular gösterilir.
  const [yorumlar, duyurular] = await Promise.all([yorumlariListele(3), Duyuru.findAll({
    attributes: ['baslik', 'slug', 'icerik', 'tarih'],
    where: { aktif_mi: true }, order: [['tarih', 'DESC'], ['id', 'DESC']], limit: 4,
  })]);
  yanit.render('ana-sayfa', { baslik: 'İstanbul Rota', etkinSayfa: '/', yorumlar, duyurular, ...oturumBilgisi(istek) });
}));

// Rota planlayıcısını veya harita ekranını açar.
sayfaYonlendiricisi.get(['/rota', '/harita'], (istek, yanit) => {
  const karakter = istek.query.karakter ?? 'kadin';
  if (karakter !== 'kadin' && karakter !== 'erkek') return yanit.redirect('/');
  const haritaModu = istek.path === '/harita';
  yanit.render('rota', {
    baslik: haritaModu ? 'Harita' : 'Rota Oluştur',
    karakter, haritaModu, etkinSayfa: istek.path, ...oturumBilgisi(istek),
  });
});

// Arama metnini temizler ve kısaltır.
const metinFiltresi = deger => typeof deger === 'string' ? deger.trim().slice(0, 100) : '';
// İçeren metinler için sorgu filtresi kurar.
const benzer = deger => ({ [Op.like]: '%' + deger + '%' });
// Durak adına göre sorgu filtresi kurar.
const durakFiltresi = metin => metin ? { isim: benzer(metin) } : {};

// Aramaya uyan gezi duraklarını gösterir.
sayfaYonlendiricisi.get('/duraklar', sayfayiSun(async (istek, yanit) => {
  const [arama, kategori, bolge] = ['q', 'kategori', 'bolge'].map(alan => metinFiltresi(istek.query[alan]));
  const duraklar = await Durak.findAll({
    where: { aktarma_mi: false, ...durakFiltresi(arama),
      ...(kategori && { kategorisi: benzer(kategori) }), ...(bolge && { bolge: benzer(bolge) }) },
    order: [['isim', 'ASC']], limit: 60,
  });
  const gorseller = await Gorsel.findAll({
    attributes: ['durak_id', 'resim_url'], where: { durak_id: duraklar.map(durak => durak.id), aktif_mi: true },
    order: [['tarih', 'DESC'], ['id', 'DESC']],
  });
  const kapaklar = new Map();
  for (const gorsel of gorseller) if (!kapaklar.has(gorsel.durak_id)) kapaklar.set(gorsel.durak_id, gorsel.resim_url);
  yanit.render('kesfet', { baslik: 'Durakları keşfet', etkinSayfa: '/duraklar', duraklar, kapaklar,
    arama, kategori, bolge, ...oturumBilgisi(istek) });
}));

// Hatları, durakları ve tarifeleri listeler.
sayfaYonlendiricisi.get('/ulasim', sayfayiSun(async (istek, yanit) => {
  const [tur, baslangic, hedef] = ['tur', 'baslangic', 'hedef'].map(alan => metinFiltresi(istek.query[alan]));
  const baglantilar = await UlasimBaglanti.findAll({
    where: { ulasim_turu: { [Op.notLike]: 'Yürüyüş%' } },
    include: [
      { model: Durak, as: 'kaynakDurak', attributes: ['isim'], required: true },
      { model: Durak, as: 'hedefDurak', attributes: ['isim'], required: true },
      { model: Sefer, as: 'seferler', attributes: ['kalkis', 'varis', 'hizmet_gunu', 'sefer_tarihi'], separate: true, order: [['kalkis', 'ASC'], ['id', 'ASC']] },
    ], order: [['tarifeli_mi', 'DESC'], ['id', 'ASC']],
  });
  // Arama boşsa İstanbul'dan bir örnek güzergâh kullanılır. Kayıtlı bağlantılar ayrıca gösterilir.
  const [ilk, son] = await Promise.all([baslangic || 'Sultan Ahmet Camii', hedef || 'Moda'].map(isim =>
    Durak.findOne({ where: durakFiltresi(isim), order: [['isim', 'ASC'], ['id', 'ASC']] })));
  const hatlar = ulasimHatlariniGrupla(baglantilar, { tur, baslangic, hedef });
  const vapurYonleri = hatlar.some(hat => hat.sehirHatlari) ? desteklenenYonler : [];
  const [moovit, vapurTarifesi] = await Promise.all([
    ilk && son && ilk.id !== son.id ? moovitHatlariniGetir(ilk, son, tur)
      : { hatlar: [], mesaj: 'Moovit sorgusu için iki farklı kayıtlı durak adı girin.' },
    // Sağlayıcı kullanılamazsa kullanıcı veritabanındaki tarifeleri görmeye devam eder.
    vapurYonleri.length ? sehirHatlariTarifesi().catch(() => null) : null,
  ]);
  const vapurHatlari = vapurYonleri.flatMap(([binen, inen]) => {
    const seferler = vapurTarifesi?.get(binen + '|' + inen);
    return seferler?.length ? [{ binen: iskeleAdlari[binen], inen: iskeleAdlari[inen], seferler,
      inisSaatiTuru: inen === 'karakoy' ? 'iskele' : 'varis' }] : [];
  });
  yanit.render('kesfet', { baslik: 'Ulaşım araçları', etkinSayfa: '/ulasim', hatlar, tur, baslangic, hedef,
    moovit, moovitBaslangic: ilk?.isim, moovitHedef: son?.isim,
    vapurHatlari, vapurTarifesiHatasi: vapurYonleri.length > 0 && !vapurTarifesi,
    ...oturumBilgisi(istek) });
}));

sayfaYonlendiricisi.get('/yorumlar', (_istek, yanit) => yanit.redirect('/blog'));

// Ziyaret ve ulaşım istatistiklerini gösterir.
sayfaYonlendiricisi.get('/istatistikler', sayfayiSun(async (istek, yanit) => {
  const [raporlar, trafik, ulasimDagilimi] = await Promise.all([
    Rapor.findAll({ order: [['ziyaret_sayisi', 'DESC']], limit: 8 }),
    Goruntuleme.findAll({
      attributes: [[veritabani.fn('DATE', veritabani.col('tarih')), 'gun'],
        [veritabani.fn('SUM', veritabani.col('sayi')), 'toplam']],
      where: { tarih: { [Op.gte]: new Date(Date.now() - 30 * 86400000) } },
      group: [veritabani.fn('DATE', veritabani.col('tarih'))],
      order: [[veritabani.fn('DATE', veritabani.col('tarih')), 'ASC']], raw: true,
    }),
    UlasimBaglanti.findAll({ attributes: ['ulasim_turu', [veritabani.fn('COUNT', veritabani.col('id')), 'adet']], group: ['ulasim_turu'], raw: true }),
  ]);
  const duraklar = await Durak.findAll({ attributes: ['id', 'isim', 'enlem', 'boylam'], where: { id: raporlar.map(rapor => rapor.durakId) } });
  const adlar = new Map(duraklar.map(durak => [durak.id, durak.isim]));
  yanit.render('kesfet', { baslik: 'İstatistikler', etkinSayfa: '/istatistikler', raporlar, trafik, adlar, ulasimDagilimi, duraklar,
    ...oturumBilgisi(istek) });
}));

// Durak sayfası taslakları yönetici oturumunda bile ziyaretçi görünümüne katmaz.
// Durak ayrıntılarını ve yorumlarını gösterir.
sayfaYonlendiricisi.get('/durak/:slug', async (istek, yanit, sonraki) => {
  try {
    const durak = await Durak.findOne({ where: { slug: istek.params.slug, aktarma_mi: false } });
    if (!durak) return yanit.status(404).send('Ziyaret noktası bulunamadı.');
    const [gorseller, duyurular, hedefler, kayitliYorumlar] = await Promise.all([
      Gorsel.findAll({ where: { durak_id: durak.id, aktif_mi: true }, order: [['tarih', 'DESC'], ['id', 'DESC']] }),
      Duyuru.findAll({ where: { durak_id: { [Op.or]: [null, durak.id] }, aktif_mi: true }, order: [['tarih', 'DESC'], ['id', 'DESC']] }),
      Durak.findAll({ attributes: ['id', 'isim'], where: { aktarma_mi: false, id: { [Op.ne]: durak.id } }, order: [['isim', 'ASC']] }),
      durakYorumlari(durak.id),
    ]);
    if (istek.method === 'GET') await raporSayaciniArtir([durak.id], 'ziyaret_sayisi');
    const kullanici = istek.kullanici;
    const yorumlar = kayitliYorumlar.map(yorum => ({ ...yorum, silinebilir: yorumSilebilir(kullanici, yorum) }));
    const yorumOnayBekliyor = istek.session.onayBekleyenYorumDuragi === durak.id;
    if (yorumOnayBekliyor) delete istek.session.onayBekleyenYorumDuragi;
    yanit.render('durak/durak', { durak, gorseller, duyurular, hedefler, yorumlar, kullanici, yorumOnayBekliyor,
      csrf: kullanici ? csrfBelirteci(istek) : null });
  } catch (hata) { sonraki(hata); }
});

// Galeri sayfası yalnızca URL'deki durağın yayımlanmış görsellerini gösterir.
// Durağın yayımlanmış görsellerini gösterir.
sayfaYonlendiricisi.get('/durak/:slug/galeri', async (istek, yanit, sonraki) => {
  try {
    const durak = await Durak.findOne({ where: { slug: istek.params.slug, aktarma_mi: false } });
    if (!durak) return yanit.status(404).send('Ziyaret noktası bulunamadı.');
    const gorseller = await Gorsel.findAll({ where: { durak_id: durak.id, aktif_mi: true },
      order: [['tarih', 'DESC'], ['id', 'DESC']] });
    yanit.render('durak/galeri', { durak, gorseller, etkinSayfa: '/duraklar', ...oturumBilgisi(istek) });
  } catch (hata) { sonraki(hata); }
});

// Yayımlanmış görsel dosyasını sunar.
sayfaYonlendiricisi.get('/medya/:anahtar', async (istek, yanit, sonraki) => {
  try {
    if (!/^[a-f0-9-]{36}$/.test(istek.params.anahtar)) return yanit.sendStatus(404);
    const taslaklariGorebilir = ['admin', 'editor'].includes(istek.kullanici?.Rol?.adi);
    const gorsel = await Gorsel.unscoped().findOne({
      attributes: ['dosya_turu', 'dosya_verisi'],
      where: { resim_url: '/medya/' + istek.params.anahtar, ...(taslaklariGorebilir ? {} : { aktif_mi: true }) },
    });
    if (!gorsel?.dosya_verisi || !['image/png', 'image/jpeg', 'image/webp'].includes(gorsel.dosya_turu)) {
      return yanit.sendStatus(404);
    }
    yanit.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' })
      .type(gorsel.dosya_turu).send(gorsel.dosya_verisi);
  } catch (hata) { sonraki(hata); }
});


// Duyuru listesini veya tek duyuruyu gösterir.
sayfaYonlendiricisi.get(['/duyurular', '/duyuru/:slug'], async (istek, yanit, sonraki) => {
  try {
    const { slug } = istek.params;
    const duyurular = await Duyuru.findAll({
      where: { aktif_mi: true, ...(slug ? { slug } : {}) },
      order: [['tarih', 'DESC'], ['id', 'DESC']],
    });
    if (slug && !duyurular.length) return yanit.status(404).send('Duyuru bulunamadı.');
    yanit.render('duyuru', { duyurular, listeGorunumu: !slug, etkinSayfa: '/duyurular', baslik: slug ? duyurular[0].baslik : 'Duyurular', ...oturumBilgisi(istek) });
  } catch (hata) { sonraki(hata); }
});
