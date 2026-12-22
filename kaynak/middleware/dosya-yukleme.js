import multer from 'multer';

// Profil fotoğrafları için daha büyük yükleme sınırı uygulanır.
// Boyut sınırı olan görsel yükleyici kurar.
function gorselYukleyici(azamiMb) {
  const yukle = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: azamiMb * 1024 * 1024, files: 1, fields: 12, fieldSize: 32768, parts: 14 },
  }).single('resim');

  return (istek, yanit, sonraki) => {
    if (!istek.is('multipart/form-data')) return sonraki();
    yukle(istek, yanit, hata => {
      if (hata) {
        hata.durum = hata.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
        hata.message = `Tek bir görsel yükleyin. Dosya en fazla ${azamiMb} MB olabilir.`;
      }
      sonraki(hata);
    });
  };
}

export const profilFotografSiniri = 10;
export const profilFotografiYukle = gorselYukleyici(profilFotografSiniri);
export const gorselYukle = gorselYukleyici(2);

// Tarayıcıdan gelen içerik türüne güvenmek yerine dosyanın imzasını denetleriz.
// Dosya imzasından görsel türünü belirler.
export function gorselTuru(dosya) {
  const bas = dosya.subarray(0, 12);
  if (bas.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bas.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (bas.toString('ascii', 0, 4) === 'RIFF' && bas.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
