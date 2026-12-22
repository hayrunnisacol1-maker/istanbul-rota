import axios from 'axios';
import { adresKisalt } from '../modules/kisa-adres.js';
import { osmAramaAdi } from './osmHizmeti.js';

const aramaAdresi = 'https://places.googleapis.com/v1/places:searchText';
const alanlar = ['id', 'displayName', 'formattedAddress', 'addressComponents', 'location',
  'primaryType', 'primaryTypeDisplayName', 'types', 'googleMapsUri', 'attributions', 'editorialSummary'];
// HTTP durumlu uygulama hatası oluşturur.
const hata = (durum, mesaj) => Object.assign(new Error(mesaj), { durum });
// Karşılaştırma için ayraçsız anahtar üretir.
const birlesik = metin => adresKisalt(metin).replaceAll('-', '');

let sonBaslangic = 0;
let sorguSuruyor = false;

// Google Places'te İstanbul mekânı arar.
export async function googleMekaniBul(girdi) {
  const isim = osmAramaAdi(girdi);
  const anahtar = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (!anahtar) throw hata(503, 'Google Places API anahtarı yapılandırılmamış.');
  // Faturalandırılan aramalarda eşzamanlı istekleri ve hızlı tekrarı sınırlarız.
  if (sorguSuruyor || Date.now() - sonBaslangic < 1000) throw hata(429, 'Mekân araması için kısa süre sonra tekrar deneyin.');
  sonBaslangic = Date.now();
  sorguSuruyor = true;
  let veri;
  try {
    const yanit = await axios.post(aramaAdresi, {
      textQuery: isim, languageCode: 'tr', regionCode: 'TR', pageSize: 10,
      locationRestriction: { rectangle: { low: { latitude: 40.78, longitude: 27.95 },
        high: { latitude: 41.62, longitude: 30.02 } } },
    }, { timeout: 7000, maxRedirects: 0, maxContentLength: 512 * 1024,
      headers: { 'X-Goog-Api-Key': anahtar, 'X-Goog-FieldMask': alanlar.map(alan => 'places.' + alan).join(',') },
    });
    veri = yanit.data;
  } catch (neden) {
    // Sağlayıcı hatasının tamamı HTTP başlıklarıyla birlikte istemciye veya günlüğe yazılmaz.
    throw hata(neden.response?.status === 429 ? 503 : 502, 'Google Places mekân bilgisi şu anda alınamadı.');
  } finally {
    sorguSuruyor = false;
  }
  if (!veri || typeof veri !== 'object' || (veri.places !== undefined && !Array.isArray(veri.places))) {
    throw hata(502, 'Google Places geçerli bir yanıt döndürmedi.');
  }

  const adaylar = (veri.places ?? []).filter(mekan => {
    const ad = mekan?.displayName?.text;
    const adresParcalari = Array.isArray(mekan?.addressComponents) ? mekan.addressComponents : [];
    return typeof ad === 'string' && birlesik(ad) === birlesik(isim) &&
      adresParcalari.some(parca => parca?.types?.includes('administrative_area_level_1') &&
        typeof parca.longText === 'string' && adresKisalt(parca.longText) === 'istanbul');
  });
  if (adaylar.length > 1) throw hata(409, 'İstanbul’da aynı adlı birden fazla Google Places sonucu var.');
  const [mekan] = adaylar;
  if (!mekan) throw hata(404, 'Google Places üzerinde İstanbul’da eşleşen mekân bulunamadı.');
  const { latitude: enlem, longitude: boylam } = mekan.location ?? {};
  const adres = mekan.formattedAddress?.trim();
  const kategorisi = mekan.primaryTypeDisplayName?.text?.trim() || mekan.primaryType || mekan.types?.[0];
  const aciklama = mekan.editorialSummary?.text?.trim() || adres;
  if (typeof mekan.id !== 'string' || !/^[A-Za-z0-9_-]{1,255}$/.test(mekan.id) ||
      !Number.isFinite(enlem) || !Number.isFinite(boylam) || Math.abs(enlem) > 90 || Math.abs(boylam) > 180 ||
      !aciklama || !kategorisi) throw hata(502, 'Google Places eksik mekân bilgisi döndürdü.');

  // Bu kart yalnızca isteğin yanıtında döner. Haritanın kalıcı alanları ayrı kaynaktan gelir.
  return { google_place_id: mekan.id, isim: mekan.displayName.text.trim(),
    konum: [enlem, boylam], enlem, boylam, adres, aciklama, kategorisi,
    kaynak: mekan.googleMapsUri ?? null, atif: 'Google Maps', saglayici_atiflari: mekan.attributions ?? [] };
}
