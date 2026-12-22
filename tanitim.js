// GitHub Pages yalnızca sabit dosya sunar. Bu dosya sunucunun yerini tutar:
// durak kataloğunu ve rota hesabını tarayıcıda verir, kayıt gerektiren formları durdurur.
import katalog from './veri/katalog.js';
import { rotaHesapla } from './kaynak/modules/rotaHesapla.js';
import { baglantiVerisi, durakVerisi } from './kaynak/modules/rota-hizmeti.js';

const kok = new URL('.', import.meta.url).pathname;
const json = (veri, durum = 200) => new Response(JSON.stringify(veri), { status: durum, headers: { 'Content-Type': 'application/json' } });
const asilFetch = window.fetch.bind(window);

const uclar = {
  '/api/duraklar': () => json({
    duraklar: katalog.duraklar.filter(d => !d.aktarma_mi).map(d => ({ ...durakVerisi(d), onizleme: d.onizleme })),
    aktarmaNoktalari: katalog.duraklar.filter(d => d.aktarma_mi).map(durakVerisi),
    ulasimBaglantilari: katalog.baglantilar.filter(b => !b.tarifeli_mi).map(baglantiVerisi),
    tarifeliBaglantilar: katalog.baglantilar.filter(b => b.tarifeli_mi).map(baglantiVerisi),
    haritaAyarlari: katalog.haritaAyarlari,
  }),
  '/api/rota': async (sorgu, secenek) => {
    const girdi = secenek?.body ? JSON.parse(secenek.body) : Object.fromEntries(sorgu);
    const duraklar = typeof girdi.duraklar === 'string' ? girdi.duraklar.split(',') : girdi.duraklar;
    const tarife = girdi.tarifeKullan === 'true' ? true : girdi.tarifeKullan === 'false' ? false : girdi.tarifeKullan;
    try {
      return json(await rotaHesapla(duraklar, girdi.baslangicSaati, girdi.tarih, { tarifeKullan: tarife, baslangicKonumu: girdi.baslangicKonumu }));
    } catch (hata) { return json({ hata: hata.message }, hata.durum ?? 500); }
  },
  '/api/ziyaretci-sayaci': () => json(katalog.sayac),
  '/api/cevrimici-kullanicilar': () => json({ sayi: 1 }),
  '/blog/akis': () => json({}, 503),
};
window.fetch = (adres, secenek) => {
  if (typeof adres === 'string' && adres.startsWith('/')) {
    const u = new URL(adres, location.origin);
    if (uclar[u.pathname]) return Promise.resolve(uclar[u.pathname](u.searchParams, secenek));
  }
  return asilFetch(adres, secenek);
};

let sayac;
function ileti(metin) {
  let kutu = document.querySelector('.tanitim-iletisi');
  if (!kutu) {
    kutu = document.createElement('p');
    kutu.className = 'tanitim-iletisi';
    kutu.setAttribute('role', 'status');
  }
  // Açık bir pencere varsa ileti onun içinde görünür.
  (document.querySelector('dialog[open]') ?? document.body).append(kutu);
  kutu.textContent = metin;
  kutu.hidden = false;
  clearTimeout(sayac);
  sayac = setTimeout(() => { kutu.hidden = true; }, 5000);
}
document.addEventListener('submit', olay => {
  if (olay.target.method === 'post' && !olay.defaultPrevented) {
    olay.preventDefault();
    ileti('Bu bir tanıtım sürümü. Kayıt işlemleri Node.js sunucusu ve MySQL ile çalışan asıl uygulamada yapılır.');
  }
});

// Süzgeçler asıl sitede MySQL sorgusudur. Burada aynı alanlar sayfadaki kartlar üzerinde aranır.
const kucult = metin => (metin ?? '').toLocaleLowerCase('tr').trim();
const sorgu = new URLSearchParams(location.search);
const suzgec = document.querySelector('form.filtreler');
if (suzgec) {
  const alanlar = [...suzgec.querySelectorAll('input[name]')];
  for (const alan of alanlar) alan.value = sorgu.get(alan.name) ?? '';
  const ogeler = [...document.querySelectorAll('[data-suz]')];
  let gorunen = 0;
  for (const oge of ogeler) {
    const veri = JSON.parse(oge.dataset.suz);
    const uygun = alanlar.every(alan => !kucult(alan.value) || kucult(veri[alan.name]).includes(kucult(alan.value)));
    oge.hidden = !uygun;
    if (!uygun) oge.style.display = 'none';
    gorunen += uygun;
  }
  if (ogeler.length && !gorunen) {
    const bos = document.createElement('p');
    bos.textContent = 'Bu filtrelerle eşleşen kayıt bulunamadı.';
    ogeler[0].parentElement.after(bos);
  }
}

// Kapak fotoğrafı yüklenemezse durak çizimi gösterilir.
document.addEventListener('error', olay => {
  const gorsel = olay.target;
  if (gorsel.tagName !== 'IMG' || !gorsel.closest('.katalog-karti')) return;
  const kapak = document.createElement('div');
  kapak.className = 'katalog-kapak';
  const cizim = document.createElement('span');
  cizim.className = 'durak-cizimi ' + (gorsel.dataset.tur ?? '');
  kapak.append(cizim);
  gorsel.replaceWith(kapak);
}, true);

// Fotoğraflar ve lisans bilgileri Wikimedia Commons'tan birlikte alınır. Lisansı okunamayan görsel gösterilmez.
const galeri = document.getElementById('durak-galerisi');
if (galeri) {
  const dosyalar = JSON.parse(galeri.dataset.dosyalar);
  const adres = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, origin: '*',
    titles: dosyalar.join('|'), prop: 'imageinfo', iiprop: 'url|mime|extmetadata', iiurlwidth: 960, iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl' });
  const duz = html => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.trim();
  const guvenli = (deger, alan) => { try { const u = new URL(deger.replace(/^http:/, 'https:')); return u.protocol === 'https:' && u.hostname.endsWith(alan) ? u.href : null; } catch { return null; } };
  const ic = galeri.querySelector('.carousel-inner');
  const durum = galeri.querySelector('.galeri-durumu');
  asilFetch(adres).then(y => y.json()).then(veri => {
    for (const sayfa of veri.query?.pages ?? []) {
      const bilgi = sayfa.imageinfo?.[0], meta = bilgi?.extmetadata ?? {}, lisans = meta.LicenseShortName?.value;
      const resim = guvenli(bilgi?.thumburl ?? bilgi?.url ?? '', 'wikimedia.org'), kaynak = guvenli(bilgi?.descriptionurl ?? '', 'wikimedia.org');
      const lisansAdresi = guvenli(meta.LicenseUrl?.value ?? 'https://creativecommons.org/publicdomain/mark/1.0/', 'creativecommons.org');
      if (!resim || !kaynak || !lisans || !lisansAdresi) continue;
      const figur = document.createElement('figure');
      figur.className = 'carousel-item' + (ic.children.length ? '' : ' active');
      const img = Object.assign(document.createElement('img'), { className: 'durak-gorseli', src: resim, alt: galeri.dataset.ad, decoding: 'async' });
      const yazi = document.createElement('figcaption'); yazi.className = 'mt-2';
      const atif = document.createElement('small'); atif.className = 'gorsel-atfi';
      const bag = (metin, href) => Object.assign(document.createElement('a'), { textContent: metin, href });
      atif.append(duz(meta.Attribution?.value ?? meta.Artist?.value) || 'Wikimedia Commons', ' · ', bag(lisans, lisansAdresi), ' · ', bag('Wikimedia Commons', kaynak));
      yazi.append(atif); figur.append(img, yazi); ic.append(figur);
    }
    durum.textContent = ic.children.length ? '' : 'Fotoğraflar şu anda alınamadı.';
    galeri.querySelector('.galeri-dugmeleri').hidden = ic.children.length < 2;
  }).catch(() => { durum.textContent = 'Fotoğraflar şu anda alınamadı.'; });
}
export { kok };
