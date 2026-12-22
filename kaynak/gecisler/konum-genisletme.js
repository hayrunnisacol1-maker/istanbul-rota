import { readFile } from 'node:fs/promises';
import { veritabani } from '../ayarlar/veritabani.js';
import { Op } from 'sequelize';
import { Durak, UlasimBaglanti } from '../modeller/modeller.js';
import { sil } from '../modules/yonetim.js';
import { adresKisalt } from '../modules/kisa-adres.js';

try {
  const veri = JSON.parse(await readFile(new URL('./baslangic/konum-genisletme.json', import.meta.url), 'utf8'));
  await veritabani.transaction(async islem => {
    const secenek = { transaction: islem };
    const dizin = new Map((await Durak.findAll(secenek)).map(durak => [durak.kimlik, durak]));
    const yeniKimlikler = new Set();
    for (const nokta of veri.duraklar) {
      const { kimlik, ad, enlem, boylam, bolge, tur, aciklama, kaynak } = nokta;
      const kisaAd = adresKisalt(ad);
      if (![kimlik, ad, bolge, tur, aciklama, kaynak].every(deger => typeof deger === 'string' && deger.trim()) ||
          !kisaAd || yeniKimlikler.has(kimlik) || !Number.isFinite(enlem) || !Number.isFinite(boylam) ||
          Math.abs(enlem) > 90 || Math.abs(boylam) > 180) throw new Error('Geçersiz durak: ' + kimlik);
      yeniKimlikler.add(kimlik);
      // Yeniden çalıştırmak yönetim panelinde yapılan değişiklikleri geri almaz.
      const [durak] = await Durak.findOrCreate({ where: { kimlik }, ...secenek,
        defaults: { isim: ad, slug: kisaAd, enlem, boylam, konum: { enlem, boylam },
          bolge, kategorisi: tur, aciklama, kaynak, aktarma_mi: false } });
      dizin.set(kimlik, durak);
    }
    for (const baglanti of veri.baglantilar) {
      const { baslangic, hedef, arac, dakika, kaynak } = baglanti;
      const ilk = dizin.get(baslangic), son = dizin.get(hedef);
      if (!ilk || !son || ilk.id === son.id || !arac?.trim() || !Number.isInteger(dakika) || dakika <= 0) {
        throw new Error('Geçersiz bağlantı: ' + baslangic + ' → ' + hedef);
      }
      await UlasimBaglanti.findOrCreate({ where: { aktarim_anahtari: ['genisletme', baslangic, hedef, arac].join('|') },
        ...secenek, defaults: { kaynak_durak_id: ilk.id, hedef_durak_id: son.id, ulasim_turu: arac,
          suresi: dakika, kaynak, tarifeli_mi: false } });
    }
  });
  // Yalnızca eski genişletme kataloğundan çıkarılan kayıtları, bağlı sefer ve içerikleriyle temizle.
  const eskiDuraklar = await Durak.findAll({
    attributes: ['id'], where: { kimlik: { [Op.in]: veri.kaldirilanKatalogKimlikleri } },
  });
  for (const durak of eskiDuraklar) await sil('duraklar', durak.id);
  console.log(`${eskiDuraklar.length} eski katalog kaydı kaldırıldı.`);
  console.log(`${veri.duraklar.length} yeni katalog noktası ve ${veri.baglantilar.length} bağlantı doğrulandı.`);
} finally {
  await veritabani.close();
}
