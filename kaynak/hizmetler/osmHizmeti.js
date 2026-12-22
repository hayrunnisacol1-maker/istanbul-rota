import axios from 'axios';
import { adresKisalt } from '../modules/kisa-adres.js';

const aramaAdresi = process.env.OSM_PHOTON_URL || 'https://photon.komoot.io/api/';
const sinir = [27.95, 40.78, 30.02, 41.62];
const onbellek = new Map();
const sure = 15 * 60 * 1000;
const azamiKayit = 250;
const osmTurleri = new Map([['N', 'node'], ['W', 'way'], ['R', 'relation']]);
const kategoriler = new Map([
  ['museum', 'muze'], ['gallery', 'muze'], ['park', 'park'], ['beach', 'sahil'],
  ['place_of_worship', 'ibadet-yeri'], ['mosque', 'cami'], ['palace', 'saray'],
  ['tower', 'kule'], ['square', 'meydan'], ['ferry_terminal', 'iskele'],
]);

// HTTP durumlu uygulama hatası oluşturur.
const hata = (durum, mesaj) => Object.assign(new Error(mesaj), { durum });
// Mekân adından ayraçsız anahtar üretir.
const birlesikAd = ad => adresKisalt(ad).replaceAll('-', '');

// OpenStreetMap araması için durak adını hazırlar.
export function osmAramaAdi(girdi) {
  if (girdi == null || (typeof girdi === 'string' && !girdi.trim())) throw hata(400, 'İsim boş olamaz');
  if (typeof girdi !== 'string' || girdi.trim().length > 150 || !adresKisalt(girdi)) throw hata(400, 'İsim geçersiz.');
  return girdi.trim().replace(/\s+/g, ' ');
}

// Coğrafi noktanın İstanbul'da olduğunu denetler.
function istanbulNoktasi(ozellik) {
  const bilgi = ozellik?.properties;
  const koordinat = ozellik?.geometry?.coordinates;
  if (!bilgi?.name?.trim?.() || ozellik.geometry?.type !== 'Point' || !Array.isArray(koordinat) ||
      koordinat.length !== 2 || !koordinat.every(Number.isFinite) || bilgi.countrycode !== 'TR' ||
      ![bilgi.state, bilgi.city, bilgi.county].some(ad => typeof ad === 'string' && adresKisalt(ad) === 'istanbul')) return null;
  const [boylam, enlem] = koordinat;
  const [bati, guney, dogu, kuzey] = sinir;
  const osmTuru = osmTurleri.get(bilgi.osm_type);
  if (!osmTuru || !Number.isSafeInteger(bilgi.osm_id) || bilgi.osm_id <= 0 ||
      boylam < bati || boylam > dogu || enlem < guney || enlem > kuzey) return null;

  // Photon GeoJSON'da boylamı önce verir. Durak API'sinde konum [enlem, boylam] biçimindedir.
  const adres = [...new Set([bilgi.street, bilgi.locality, bilgi.district, bilgi.city, 'İstanbul']
    .filter(ad => typeof ad === 'string' && ad.trim()))].join(', ');
  return { isim: bilgi.name.trim(), konum: [enlem, boylam], enlem, boylam, adres,
    aciklama: `${bilgi.name.trim()}, ${adres}.`,
    kategorisi: /-cami(?:i|si)?$/.test(adresKisalt(bilgi.name)) ? 'cami' :
      kategoriler.get(bilgi.osm_value) ?? kategoriler.get(bilgi.osm_key) ?? 'konum',
    bolge: 'İstanbul', kaynak: `https://www.openstreetmap.org/${osmTuru}/${bilgi.osm_id}`,
    atif: '© OpenStreetMap contributors', lisans: 'https://www.openstreetmap.org/copyright' };
}

// OpenStreetMap konum araması yapar.
async function osmSorgula(isim) {
  let veri;
  try {
    const yanit = await axios.get(aramaAdresi, { timeout: 6500, maxRedirects: 0, maxContentLength: 512 * 1024,
      headers: { 'User-Agent': 'RotaProvasi/1.0 (Istanbul educational route planning)', 'Accept-Language': 'tr' },
      params: { q: isim, bbox: sinir.join(','), limit: 10, countrycode: 'TR' } });
    veri = yanit.data;
  } catch (neden) {
    throw hata(neden.response?.status === 429 ? 503 : 502, 'OpenStreetMap konum servisine şu anda ulaşılamıyor.');
  }
  if (!Array.isArray(veri?.features)) throw hata(502, 'Konum servisi geçerli bir yanıt döndürmedi.');

  // Yakın isimli farklı yapılar otomatik kayda alınmasın. Bitişik ve ayrı yazımlar eşdeğerdir.
  const adaylar = new Map();
  for (const ozellik of veri.features) {
    const nokta = istanbulNoktasi(ozellik);
    if (nokta && birlesikAd(nokta.isim) === birlesikAd(isim)) adaylar.set(nokta.kaynak, nokta);
  }
  if (adaylar.size > 1) throw hata(409, 'İstanbul’da aynı adlı birden fazla sonuç var.');
  return adaylar.values().next().value ?? null;
}

let sonrakiIstek = 0;
let bekleyenSayi = 0;
let istekSirasi = Promise.resolve();

// OpenStreetMap'te eşleşen İstanbul durağını bulur.
export async function osmDuragiBul(girdi) {
  const isim = osmAramaAdi(girdi);
  const anahtar = birlesikAd(isim);
  let kayit = onbellek.get(anahtar);
  if (!kayit || kayit.son < Date.now()) {
    if (bekleyenSayi >= 5) throw hata(503, 'Konum servisi şu anda yoğun.');
    kayit = { son: Date.now() + sure };
    onbellek.delete(anahtar);
    if (onbellek.size >= azamiKayit) onbellek.delete(onbellek.keys().next().value);
    onbellek.set(anahtar, kayit);
    bekleyenSayi++;
    // Aynı aramayı paylaşırız ve sağlayıcıya saniyede en fazla bir yeni istek göndeririz.
    kayit.sonuc = istekSirasi.then(async () => {
      const gecikme = sonrakiIstek - Date.now();
      if (gecikme > 0) await new Promise(tamam => setTimeout(tamam, gecikme));
      sonrakiIstek = Date.now() + 1000;
      return osmSorgula(isim);
    }).catch(neden => {
      if (onbellek.get(anahtar) === kayit) onbellek.delete(anahtar);
      throw neden;
    }).finally(() => { bekleyenSayi--; });
    istekSirasi = kayit.sonuc.catch(() => {});
  }
  const nokta = await kayit.sonuc;
  if (!nokta) throw hata(404, 'İstanbul’da bu isimle eşleşen bir konum bulunamadı.');
  return nokta;
}
