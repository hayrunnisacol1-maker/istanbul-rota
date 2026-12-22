import axios from 'axios';
import { load } from 'cheerio';
import { adresKisalt } from '../modules/kisa-adres.js';
import { saatGecerliMi } from '../modules/veri-dogrulama.js';

export const sehirHatlariAdresi = 'https://sehirhatlari.istanbul/tr/seferler/ic-hatlar/istanbul-ici-hatlar/kadikoy-karakoy-eminonu-163';
export const iskeleKimlikleri = { kadikoy: 'kadikoy-iskele', karakoy: 'karakoy-iskele', eminonu: 'eminonu-iskele' };
export const iskeleAdlari = { kadikoy: 'Kadıköy', karakoy: 'Karaköy', eminonu: 'Eminönü' };
export const desteklenenYonler = [['kadikoy', 'karakoy'], ['kadikoy', 'eminonu'], ['karakoy', 'kadikoy'], ['eminonu', 'kadikoy']];
const tarihBicimi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
// Verilen anın İstanbul takvim tarihini döndürür.
export const istanbulTarihi = (an = new Date()) => tarihBicimi.format(an);
let onbellek;

// İşletmeci sayfasından geçerli seferleri ayıklar.
export function tarifeyiAyristir(html) {
  const sayfa = load(html);
  const tarifeler = new Map();
  for (const tablo of sayfa('table').toArray()) {
    const baslik = sayfa(tablo).find('tr.table-head-text').first();
    const sutunlar = baslik.children('td,th').map((_sira, hucre) => adresKisalt(sayfa(hucre).text())).get();
    const desteklenen = ['kadikoy,karakoy,eminonu', 'karakoy,eminonu,kadikoy'];
    if (!desteklenen.includes(sutunlar.join(','))) continue;
    const kurallar = adresKisalt(sayfa(tablo).find('.table-head-information').text());
    if (!kurallar.startsWith('her-gun')) continue;

    // Resmî tatil istisnalı yıldızlı kalkışları dışarıda bırakırız. Üç yıldız Karaköy'de binmeye engeldir.
    for (const [ilk, son] of desteklenenYonler) {
      const bas = sutunlar.indexOf(ilk), bit = sutunlar.indexOf(son);
      if (bas < 0 || bit <= bas) continue;
      const seferler = new Map();
      for (const satir of sayfa(tablo).find('tr.hours-tr').toArray()) {
        const hucreler = sayfa(satir).children('td').map((_sira, hucre) => sayfa(hucre).text().trim()).get();
        const kalkis = hucreler[bas] ?? '';
        const varis = (hucreler[bit] ?? '').replace(/\s+\*{3}$/, '');
        // Aynı saat iki sütunda yazılıysa kaynak ayrı bir varış saati belirtmemiştir.
        if (!saatGecerliMi(kalkis) || !saatGecerliMi(varis) || kalkis === varis) continue;
        seferler.set(kalkis, { kalkis, varis, hizmet_gunu: '1,2,3,4,5,6,7' });
      }
      if (seferler.size) tarifeler.set(ilk + '|' + son, [...seferler.values()].sort((a, b) => a.kalkis.localeCompare(b.kalkis)));
    }
  }
  if (tarifeler.size !== desteklenenYonler.length) throw new Error('Şehir Hatları tarife yapısı doğrulanamadı.');
  return tarifeler;
}

// Şehir Hatları tarifesini getirip önbellekler.
export async function sehirHatlariTarifesi() {
  // Tüm desteklenen yönler tek HTTP isteğiyle gelir.
  if (onbellek && onbellek.son > Date.now()) return onbellek.sonuc;
  const durum = { son: Date.now() + 5 * 60 * 1000 };
  durum.sonuc = axios.get(sehirHatlariAdresi, {
    timeout: 8000, maxContentLength: 2 * 1024 * 1024,
    headers: { Accept: 'text/html', 'User-Agent': 'RotaProvasi/1.0 (public timetable reader)' },
  }).then(yanit => tarifeyiAyristir(yanit.data)).catch(hata => {
    if (onbellek === durum) onbellek = undefined;
    throw hata;
  });
  onbellek = durum;
  return durum.sonuc;
}
