// Sunucu ve harita için ortak başlangıç ayarları burada tutulur.
export const baglantiNoktasi = Number(process.env.PORT ?? 3000);

export const istanbulHaritaAyarlari = {
  merkez: { enlem: 41.0082, boylam: 28.9784 },
  yakinlik: 12,
};
