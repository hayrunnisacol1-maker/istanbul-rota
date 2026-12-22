import { tarihGecerliMi, saatGecerliMi } from './veri-dogrulama.js';
import { dakikayaCevir, ziyaretDurumu } from '../../genel/betikler/rota-hesabi.js';

// Varış saatini durağın ziyaret kurallarıyla karşılaştırır.
export function ziyaretKuraliDogrulama(durak, tarih, saat) {
  if (!tarihGecerliMi(tarih) || !saatGecerliMi(saat)) {
    throw Object.assign(new Error('Geçerli bir tarih ve saat gerekli.'), { durum: 400 });
  }
  // Harita ve API ortak ziyaret kurallarını aynı İstanbul yerel saatiyle yorumlar.
  return ziyaretDurumu(durak, tarih, dakikayaCevir(saat));
}
