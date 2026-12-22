import axios from 'axios';
import { load } from 'cheerio';

const commonsAdresi = 'https://commons.wikimedia.org/w/api.php';
const izinliTurler = new Set(['image/jpeg', 'image/png', 'image/webp']);

// Görsel adresinin izinli alan adında olduğunu doğrular.
function guvenliAdres(adres, ...alanAdlari) {
  try {
    const gorselAdresi = new URL(adres);
    return gorselAdresi.protocol === 'https:' && alanAdlari.includes(gorselAdresi.hostname) ? gorselAdresi.href : null;
  } catch {
    return null;
  }
}

// Wikimedia Commons görsel bilgilerini getirir.
export async function commonsGorselleriniGetir(dosyalar) {
  // Yalnızca katalogda seçilmiş Commons dosyalarını sorgularız. İstemci URL'si alınmaz.
  const { data: veri } = await axios.get(commonsAdresi, {
    timeout: 20000, maxRedirects: 0, maxContentLength: 3 * 1024 * 1024,
    headers: { 'User-Agent': 'RotaProvasi/1.0 (Istanbul educational photo gallery)' },
    params: { action: 'query', format: 'json', formatversion: 2,
      titles: dosyalar.join('|'), prop: 'imageinfo', iiprop: 'url|mime|extmetadata',
      iiurlwidth: 500, iilimit: 1, iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl' },
  });
  if (!Array.isArray(veri.query?.pages)) throw new Error('Commons dosya bilgisi alınamadı.');
  const liste = new Map();
  for (const sayfa of veri.query.pages) {
    const bilgi = sayfa.imageinfo?.[0];
    if (!bilgi || !izinliTurler.has(bilgi.mime)) continue;
    const resim_url = guvenliAdres((bilgi.thumburl ?? bilgi.url)?.split('?')[0],
      'thumb.wikimedia.org', 'upload.wikimedia.org');
    const kaynak = guvenliAdres(bilgi.descriptionurl, 'commons.wikimedia.org');
    const meta = bilgi.extmetadata ?? {};
    const lisans = meta.LicenseShortName?.value;
    if (typeof lisans !== 'string' || !/^(?:CC BY(?:-SA)? \d\.\d|CC0|Public domain)$/i.test(lisans)) continue;
    const lisansAdresi = meta.LicenseUrl?.value ?? 'https://creativecommons.org/publicdomain/mark/1.0/';
    const lisans_url = guvenliAdres(lisansAdresi.replace(/^http:/, 'https:'), 'creativecommons.org');
    if (!resim_url || resim_url.length > 500 || !kaynak || !lisans_url) continue;
    // Sağlayıcı atıf alanında HTML döndürebilir. Ekrana yalnızca düz metin göndeririz.
    const sanatci = load(meta.Attribution?.value ?? meta.Artist?.value ?? '')('body').text().trim();
    if (!sanatci && /^CC BY/i.test(lisans)) continue;
    liste.set(sayfa.title, { resim_url, atif: { kaynak, sanatci: sanatci || 'Wikimedia Commons', lisans, lisans_url } });
  }
  return liste;
}
