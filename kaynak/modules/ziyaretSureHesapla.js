// Kullanıcı her durak için ayrı değer gönderebilir veya planın varsayılanını kullanabilir.
// Durakta kalma süresini doğrular.
export function ziyaretSureHesapla(sure = 0) {
  if (!Number.isInteger(sure) || sure < 0 || sure > 720) {
    throw Object.assign(new Error('Ziyaret süresi 0–720 arasında tam dakika olmalı.'), { durum: 400 });
  }
  return sure;
}
