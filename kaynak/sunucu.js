import { uygulama } from './uygulama.js';
import { baglantiNoktasi } from './ayarlar/uygulama.js';

// Sunucuyu ayrı dosyada başlatıyoruz. Böylece uygulama gerektiğinde testlerden içe aktarılabilir.
uygulama.listen(baglantiNoktasi, () => {
  console.log(`Rota Provası http://localhost:${baglantiNoktasi} adresinde çalışıyor.`);
});
