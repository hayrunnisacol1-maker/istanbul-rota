import { Router } from 'express';
import { Durak } from '../modeller/modeller.js';
import { isimHatasi, kategoriGrubu, koordinatGecerliMi } from '../modules/durak-dogrulama.js';

export const durakDogrulamaRotalari = Router();

// Durak girdisindeki doğrulama hatalarını toplar.
function hatalariBul({ isim, konum, kategorisi }, secenek = {}) {
  const hatalar = {};
  const adHatasi = isimHatasi(isim);
  if (adHatasi) hatalar.isim = adHatasi;
  if (!koordinatGecerliMi(konum)) hatalar.konum = 'Konum [enlem, boylam] biçiminde ve geçerli aralıklarda olmalı.';
  if ((kategorisi !== undefined || secenek.ayrintili) && !kategoriGrubu(kategorisi, secenek)) {
    hatalar.kategorisi = 'Kategori tarihi, doğal, kültürel veya eğlence olmalı.';
  }
  return hatalar;
}

// Doğrulama hiçbir kayıt oluşturmaz veya değiştirmez.
// Formdan gelen durak verisini doğrular.
durakDogrulamaRotalari.post('/duraklar/validasyon', (istek, yanit) => {
  const hatalar = hatalariBul(istek.body ?? {});
  const [hata] = Object.values(hatalar);
  if (hata) return yanit.status(400).json({ gecerli: false, hata, hatalar });
  yanit.json({ gecerli: true });
});

// Kayıtlı durağın verisini doğrular.
durakDogrulamaRotalari.get('/duraklar/validasyon', async (istek, yanit, sonraki) => {
  try {
    const { durakId } = istek.query;
    if (typeof durakId !== 'string' || !/^[1-9]\d{0,9}$/.test(durakId) || Number(durakId) > 4294967295) {
      return yanit.status(400).json({ gecerli: false, hata: 'Durak kimliği geçersiz.' });
    }
    const durak = await Durak.findByPk(durakId);
    if (!durak) return yanit.status(404).json({ gecerli: false, hata: 'Durak bulunamadı.' });
    const konum = Array.isArray(durak.konum) ? durak.konum : [durak.konum?.enlem, durak.konum?.boylam];
    const secenek = { ayrintili: true, aktarma: durak.aktarma_mi };
    const hatalar = hatalariBul({ isim: durak.isim, konum, kategorisi: durak.kategorisi }, secenek);
    if (!hatalar.konum && (konum[0] !== durak.enlem || konum[1] !== durak.boylam)) {
      hatalar.konum = 'Konum kayıtlı enlem ve boylamla eşleşmiyor.';
    }
    yanit.json({ durakId: durak.id, gecerli: !Object.keys(hatalar).length, hatalar,
      kategori: kategoriGrubu(durak.kategorisi, secenek) });
  } catch (hata) { sonraki(hata); }
});
