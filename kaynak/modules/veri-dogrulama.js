// Date nesnesinin 30 Şubat gibi taşan tarihleri normalleştirmesini kabul etmiyoruz.
// Tarihin takvimde geçerli olduğunu denetler.
export function tarihGecerliMi(tarih) {
  if (typeof tarih !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(tarih)) return false;
  const gun = new Date(tarih + 'T00:00:00Z');
  return Number.isFinite(gun.getTime()) && gun.toISOString().slice(0, 10) === tarih;
}

// Saatin biçimini ve aralığını denetler.
export function saatGecerliMi(saat) {
  return typeof saat === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(saat);
}

// Zorunlu metin alanını doğrular.
export function metinDogrula(deger, alan) {
  if (typeof deger !== 'string' || !deger.trim()) throw new Error(`Geçersiz metin: ${alan}`);
}
