import winston from 'winston';

const sonHatalar = [];
const ciktilar = [new winston.transports.Console()];
if (process.env.ROTA_LOG_DOSYASI) {
  ciktilar.push(new winston.transports.File({ filename: process.env.ROTA_LOG_DOSYASI,
    maxsize: 1024 * 1024, maxFiles: 3 }));
}
const kayitci = winston.createLogger({
  level: 'error',
  format: winston.format.combine(winston.format.timestamp(), winston.format.json()),
  transports: ciktilar,
});

// Sunucu hatasını uygulama günlüğüne yazar.
export function sunucuHatasiniKaydet(istek, durum) {
  // İstek gövdesi, sorgu, ham URL ve hata mesajı parolaları veya anahtarları içerebilir.
  const kayit = { tarih: new Date().toISOString(), yontem: istek.method,
    rota: typeof istek.route?.path === 'string' ? istek.route.path : null, durum };
  sonHatalar.unshift(kayit);
  if (sonHatalar.length > 100) sonHatalar.pop();
  kayitci.error('İstek tamamlanamadı.', kayit);
}

// Son uygulama hatalarının kopyasını verir.
export const sonHataKayitlari = () => [...sonHatalar];
