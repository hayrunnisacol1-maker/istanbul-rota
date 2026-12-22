import axios from 'axios';
import { createHmac, randomBytes } from 'node:crypto';
import { Durak } from '../modeller/modeller.js';
import { adresKisalt } from '../modules/kisa-adres.js';
import { uygulamaHatasi } from '../modules/yonetim.js';
import { saatGecerliMi, tarihGecerliMi } from '../modules/veri-dogrulama.js';
import { hizmetGunu } from '../modules/sefer-yonetimi.js';
import { desteklenenYonler, istanbulTarihi, iskeleAdlari, iskeleKimlikleri, sehirHatlariAdresi, sehirHatlariTarifesi } from './sehirHatlariHizmeti.js';

const moovitBelgesi = 'https://api-docs.moovit.com/';
const moovitKoku = 'https://api.moovitapp.com/services-app/hizmetler/EX/API/';
const saatBicimi = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

// Moovit'e imzalı istek gönderir.
async function moovitIstegi(eylem, girdi, ilk) {
  // İmzalanan JSON ile HTTP gövdesi aynı dize olmalı.
  const govde = JSON.stringify(girdi);
  const zaman = Date.now();
  const nonce = randomBytes(128).toString('hex').slice(0, 255);
  const imza = createHmac('sha256', process.env.MOOVIT_API_SECRET).update(`${zaman}:${govde}:${nonce}`).digest('base64');
  const kimlik = process.env.MOOVIT_METRO_ID;
  const yanit = await axios.post(moovitKoku + eylem, govde, {
    timeout: 6000, maxRedirects: 0, maxContentLength: 2 * 1024 * 1024,
    headers: { 'Content-Type': 'application/json', API_KEY: process.env.MOOVIT_API_KEY,
      Authorization: `hmacauth ${imza}:${nonce}:${zaman}`,
      ...(kimlik ? { MOOVIT_METRO_ID: kimlik } : { USER_LOC: `(${ilk.enlem},${ilk.boylam})` }) },
  });
  return yanit.data;
}

// Sağlayıcı araması için durağı bulur.
async function noktayiBul(ad) {
  const kimlik = iskeleKimlikleri[ad];
  return Durak.findOne({ where: kimlik ? { kimlik } : { slug: ad } });
}

// Moovit vapur adımlarından seferleri çıkarır.
async function moovitSeferleri(ilk, son, tarih, saat) {
  const ozet = await moovitIstegi('GetSuggestedRoutes', {
    from: { lat: ilk.enlem, lon: ilk.boylam }, to: { lat: son.enlem, lon: son.boylam },
    timeType: 2, timeUtc: Date.parse(tarih + 'T' + saat + ':00+03:00'),
    transitTypes: ['Ferry'], modeTypes: ['PublicTransit'],
  }, ilk);
  const oneriler = Array.isArray(ozet) ? ozet : ozet?.summaries;
  if (!Array.isArray(oneriler)) throw new Error('Moovit rota yanıtı geçersiz.');
  const sonuclar = await Promise.all(oneriler.slice(0, 5).filter(rota => typeof rota.itineraryId === 'string')
    .map(rota => moovitIstegi('GetBasicItinerary', { itineraryId: rota.itineraryId }, ilk)));
  const seferler = new Map();
  for (const sonuc of sonuclar) {
    const vapurlar = sonuc.itinerary?.legs?.filter(adim => (adim.lineGroup?.transitType ?? adim.legType) === 'Ferry');
    if (vapurlar?.length !== 1) continue;
    const [vapur] = vapurlar;
    if (!Number.isFinite(vapur.startTime) || !Number.isFinite(vapur.endTime) || vapur.endTime <= vapur.startTime ||
        istanbulTarihi(new Date(vapur.startTime)) !== tarih) continue;
    const kalkis = saatBicimi.format(new Date(vapur.startTime)), varis = saatBicimi.format(new Date(vapur.endTime));
    seferler.set(kalkis + '|' + varis, { kalkis, varis, sefer_tarihi: tarih,
      hizmet_gunu: String(hizmetGunu(tarih)), ulasim_turu: 'vapur',
      acente: vapur.lineGroup?.agencyName ?? null, hat: vapur.lineGroup?.lineNumber ?? null });
  }
  return [...seferler.values()].sort((a, b) => a.kalkis.localeCompare(b.kalkis));
}

const aracTurleri = new Map([
  ['Bus', 'Otobüs'], ['Subway', 'Metro'], ['Tram', 'Tramvay'], ['Rail', 'Tren'],
  ['Ferry', 'Vapur'], ['Funicular', 'Füniküler'], ['CableCar', 'Teleferik'], ['Gondola', 'Teleferik'],
]);

// Moovit'ten araçlı hat önerilerini getirir.
export async function moovitHatlariniGetir(ilk, son, tur) {
  if (!process.env.MOOVIT_API_KEY || !process.env.MOOVIT_API_SECRET) {
    return { hatlar: [], mesaj: 'Moovit API erişimi henüz yapılandırılmadı.' };
  }
  try {
    const ozet = await moovitIstegi('GetSuggestedRoutes', {
      from: { lat: ilk.enlem, lon: ilk.boylam }, to: { lat: son.enlem, lon: son.boylam },
      timeType: 2, timeUtc: Date.now(), modeTypes: ['PublicTransit'],
    }, ilk);
    const oneriler = Array.isArray(ozet) ? ozet : ozet?.summaries;
    if (!Array.isArray(oneriler)) throw new Error('Moovit rota yanıtı geçersiz.');
    const sonuclar = await Promise.all(oneriler.filter(rota => typeof rota.itineraryId === 'string').slice(0, 5)
      .map(rota => moovitIstegi('GetDetailedItineraryShape', { itineraryId: rota.itineraryId }, ilk)));
    const hatlar = new Map();
    for (const sonuc of sonuclar) {
      for (const adim of sonuc.itinerary?.legs ?? []) {
        // Yürüyüş ve bekleme adımlarında toplu taşıma hattı bulunmaz.
        const hat = adim.lineGroup;
        const arac = aracTurleri.get(adim.legType);
        if (!hat || !arac || ![arac, hat.lineNumber, hat.caption1, hat.agencyName]
          .some(deger => String(deger ?? '').toLocaleLowerCase('tr').includes(tur.toLocaleLowerCase('tr')))) continue;
        const duraklar = Array.isArray(adim.stops) ? adim.stops : [];
        const binen = duraklar[0]?.stopName, inen = duraklar.at(-1)?.stopName;
        // Sağlayıcı zamanını İstanbul saatine çevirir.
        const zaman = an => Number.isFinite(an) && Number.isFinite(new Date(an).getTime())
          ? saatBicimi.format(new Date(an)) : null;
        const kalkis = zaman(adim.startTime), varis = zaman(adim.endTime);
        const anahtar = JSON.stringify([hat.agencyName, hat.lineNumber, hat.caption1, arac, binen, inen, adim.startTime, adim.endTime]);
        hatlar.set(anahtar, { arac, numara: hat.lineNumber, ad: hat.caption1, isletmeci: hat.agencyName,
          binen, inen, kalkis, varis });
      }
    }
    return { hatlar: [...hatlar.values()], mesaj: hatlar.size ? '' : 'Moovit bu arama için araçlı hat önermedi.' };
  } catch {
    return { hatlar: [], mesaj: 'Moovit hat bilgileri şu anda alınamadı.' };
  }
}

// Moovit veya işletmeci tarifesinden seferleri alır.
export async function saglayiciSeferleriniGetir({ kaynak, hedef, tarih = istanbulTarihi(), saat }) {
  if (![kaynak, hedef].every(ad => typeof ad === 'string' && ad.trim() && ad.length <= 100) ||
      !tarihGecerliMi(tarih) || (saat !== undefined && !saatGecerliMi(saat))) {
    throw uygulamaHatasi(400, 'Kaynak, hedef, tarih veya saat geçersiz.');
  }
  if (tarih < istanbulTarihi()) throw uygulamaHatasi(400, 'Güncel sağlayıcı tarifesi geçmiş tarihler için kullanılamaz.');
  const adlar = [kaynak, hedef].map(ad => adresKisalt(ad).replace(/-iskelesi$/, ''));
  if (!adlar[0] || !adlar[1] || adlar[0] === adlar[1]) throw uygulamaHatasi(400, 'Farklı kaynak ve hedef seçin.');
  const [ilk, son] = await Promise.all(adlar.map(noktayiBul));
  if (!ilk || !son) throw uygulamaHatasi(404, 'Kaynak veya hedef durak bulunamadı.');
  const etiketler = { kaynak: iskeleAdlari[adlar[0]] ?? ilk.isim, hedef: iskeleAdlari[adlar[1]] ?? son.isim };
  if (process.env.MOOVIT_API_KEY && process.env.MOOVIT_API_SECRET) {
    try {
      const saatDegeri = saat ?? (tarih === istanbulTarihi() ? saatBicimi.format(new Date()) : '00:00');
      const seferler = await moovitSeferleri(ilk, son, tarih, saatDegeri);
      if (seferler.length) return { ...etiketler, tarih, saglayici: 'Moovit', kaynak_url: moovitBelgesi, tur: 'rota-onerisi', seferler };
    } catch {
      // Anahtar, imza ve sağlayıcı yanıtı günlükte veya istemci hatasında yayımlanmaz.
      console.warn('Moovit sefer sorgusu tamamlanamadı. İşletmeci tarifesi aranıyor.');
    }
  }
  if (!desteklenenYonler.some(([bas, bit]) => bas === adlar[0] && bit === adlar[1])) throw uygulamaHatasi(404, 'Bu yön için sağlayıcı tarifesi bulunamadı.');
  let liste;
  try { liste = (await sehirHatlariTarifesi()).get(adlar.join('|')) ?? []; }
  catch { throw uygulamaHatasi(502, 'Şehir Hatları tarifesi şu anda doğrulanamadı.'); }
  const seferler = liste.filter(sefer => !saat || sefer.kalkis >= saat)
    .map(sefer => ({ ...sefer, sefer_tarihi: tarih, ulasim_turu: 'vapur' }));
  return { ...etiketler, tarih, saglayici: 'Şehir Hatları', kaynak_url: sehirHatlariAdresi,
    tur: 'yayinlanmis-tarife', not: 'Özel gün istisnalı ve kesin varış saati yayımlanmayan satırlar dışarıda bırakılmıştır.', seferler };
}
