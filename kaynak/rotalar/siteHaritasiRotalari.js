import { Router } from 'express';
import { SitemapStream, streamToPromise } from 'sitemap';
import { Durak, Duyuru } from '../modeller/modeller.js';

export const siteHaritasiRotalari = Router();
const genelSayfalar = [
  { url: '/', ad: 'Ana sayfa' }, { url: '/harita', ad: 'İstanbul haritası' },
  { url: '/blog', ad: 'Gezi Blogu' }, { url: '/duyurular', ad: 'Duyurular' }, { url: '/sitemap', ad: 'Site haritası' },
];

// Site haritasındaki adresleri toplar.
async function sayfalariGetir() {
  const [duraklar, duyurular] = await Promise.all([
    Durak.findAll({ where: { aktarma_mi: false }, attributes: ['slug', 'isim'], order: [['isim', 'ASC']] }),
    Duyuru.findAll({ where: { aktif_mi: true }, attributes: ['slug', 'baslik'], order: [['id', 'DESC']] }),
  ]);
  return [
    ...genelSayfalar,
    ...duraklar.map(durak => ({ url: '/durak/' + durak.slug, ad: durak.isim })),
    ...duyurular.map(duyuru => ({ url: '/duyuru/' + duyuru.slug, ad: duyuru.baslik })),
  ];
}

// Yapılandırılmış site adresini doğrular.
function siteKoku() {
  // İstekten gelen Host başlığı yerine yayımlanan sitenin yapılandırılmış adresini kullanırız.
  const siteAdresi = new URL(process.env.SITE_URL || 'http://localhost:' + (process.env.PORT || 3000));
  if (!['http:', 'https:'].includes(siteAdresi.protocol) || siteAdresi.username || siteAdresi.password || siteAdresi.pathname !== '/' || siteAdresi.search || siteAdresi.hash) {
    throw new Error('SITE_URL yalnızca HTTP(S) site kökü olmalı.');
  }
  return siteAdresi.origin;
}

// Arama motorları için XML site haritası üretir.
siteHaritasiRotalari.get('/sitemap.xml', async (_istek, yanit, sonraki) => {
  try {
    const sayfalar = await sayfalariGetir();
    const akim = new SitemapStream({ hostname: siteKoku() });
    const xml = streamToPromise(akim);
    for (const { url } of sayfalar) akim.write({ url });
    akim.end();
    yanit.type('application/xml').send(await xml);
  } catch (hata) { sonraki(hata); }
});

// Tarayıcı botlara tarama kurallarını sunar.
siteHaritasiRotalari.get('/robots.txt', (_istek, yanit) => {
  yanit.type('text/plain').send('User-agent: *\nDisallow: /admin\nSitemap: ' + siteKoku() + '/sitemap.xml\n');
});

// Gezilebilir site haritasını gösterir.
siteHaritasiRotalari.get('/sitemap', async (istek, yanit, sonraki) => {
  try {
    const sayfalar = await sayfalariGetir();
    const rol = istek.kullanici?.Rol?.adi;
    const yonetim = rol === 'admin' ? [
      { url: '/admin', ad: 'Yönetim paneli' }, { url: '/admin/duraklar', ad: 'Durak yönetimi' },
      { url: '/admin/duyurular', ad: 'Duyuru yönetimi' }, { url: '/admin/gorseller', ad: 'Görsel yönetimi' },
      { url: '/admin/kullanici', ad: 'Kullanıcı yönetimi' }, { url: '/admin/ulasim_araclari', ad: 'Ulaşım araçları' },
      { url: '/admin/yorumlar', ad: 'Yorum yönetimi' }, { url: '/admin/istatistikler', ad: 'Yönetim istatistikleri' },
    ] : [];
    yanit.render('site-haritasi', { sayfalar, yonetim });
  } catch (hata) { sonraki(hata); }
});
