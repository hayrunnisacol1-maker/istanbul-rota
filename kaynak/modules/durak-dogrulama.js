import { adresKisalt } from './kisa-adres.js';

export const durakKategorileri = ['tarihi', 'doğal', 'kültürel', 'eğlence'];
const ayrintiliTurler = new Map([
  ['cami', 'tarihi'], ['ibadet-yeri', 'tarihi'], ['saray', 'tarihi'], ['kule', 'tarihi'],
  ['park', 'doğal'], ['sahil', 'doğal'], ['muze', 'kültürel'], ['kultur-sanat', 'kültürel'],
  ['semt', 'kültürel'], ['meydan', 'kültürel'], ['konum', 'kültürel'],
]);

// Geçersiz durak adı için hata açıklaması üretir.
export function isimHatasi(isim) {
  if (isim == null || (typeof isim === 'string' && !isim.trim())) return 'İsim boş olamaz';
  if (typeof isim !== 'string' || isim.trim().length > 255 || !adresKisalt(isim)) return 'İsim geçersiz.';
  return null;
}

// Koordinatların sayı ve aralıklarını denetler.
export function koordinatGecerliMi(konum) {
  return Array.isArray(konum) && konum.length === 2 && konum.every(Number.isFinite) &&
    Math.abs(konum[0]) <= 90 && Math.abs(konum[1]) <= 180;
}

// Kategori adını uygulamadaki gruba eşler.
export function kategoriGrubu(kategori, { ayrintili = false, aktarma = false } = {}) {
  if (durakKategorileri.includes(kategori)) return kategori;
  if (!ayrintili) return null;
  if (['aktarma', 'iskele'].includes(kategori)) return aktarma || kategori === 'iskele' ? 'kültürel' : null;
  return ayrintiliTurler.get(kategori) ?? null;
}
