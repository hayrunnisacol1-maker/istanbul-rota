import { veritabani } from '../ayarlar/veritabani.js';
import { Durak } from '../modeller/modeller.js';
import { Rapor } from '../modeller/Rapor.js';
import { UlasimKullanimi } from '../modeller/UlasimKullanimi.js';
import { raporSayaciniArtir } from './raporlama.js';
import { cevrimiciSayisi, ziyaretSayilari } from './ziyaret-sayaci.js';

// Planın durak ve araç sayaçlarını günceller.
export async function rotaKullaniminiKaydet(plan) {
  // Her tamamlanan plan, içerdiği araç adımları kadar kullanımı artırır.
  const araclar = new Map();
  for (const adim of plan.adimlar) {
    if (!adim.yuruyus_suresi) araclar.set(adim.arac, (araclar.get(adim.arac) ?? 0) + 1);
  }
  await veritabani.transaction(async islem => {
    await raporSayaciniArtir(plan.duraklar.map(durak => durak.id), 'gezi_sayisi', islem);
    for (const [arac, sayi] of [...araclar].sort(([ilk], [son]) => ilk.localeCompare(son))) {
      await veritabani.query(
        'INSERT INTO ulasim_kullanimi (arac, sayi) VALUES (?, ?) ON DUPLICATE KEY UPDATE sayi = sayi + ?',
        { replacements: [arac, sayi, sayi], transaction: islem },
      );
    }
  });
}

// Ziyaret ve ulaşım istatistiklerini toplar.
export async function istatistikleriGetir() {
  const [aktif_kullanici_sayisi, ziyaret, raporlar, araclar] = await Promise.all([
    cevrimiciSayisi(), ziyaretSayilari(),
    Rapor.findAll({ order: [['ziyaret_sayisi', 'DESC'], ['durakId', 'ASC']], limit: 10 }),
    UlasimKullanimi.findAll({ order: [['sayi', 'DESC'], ['arac', 'ASC']], limit: 10 }),
  ]);
  const duraklar = await Durak.findAll({ attributes: ['id', 'isim', 'slug'], where: { id: raporlar.map(rapor => rapor.durakId) } });
  const durakDizini = new Map(duraklar.map(durak => [durak.id, durak]));
  return { aktif_kullanici_sayisi, goruntuleme_sayisi: ziyaret.goruntuleme_toplam, ziyaretci_sayisi: ziyaret.toplam,
    en_cok_ziyaret_edilen_duraklar: raporlar.filter(rapor => rapor.ziyaret_sayisi > 0 && durakDizini.has(rapor.durakId))
      .map(rapor => ({ ...durakDizini.get(rapor.durakId).toJSON(), sayi: Number(rapor.ziyaret_sayisi) })),
    en_cok_kullanilan_ulasim_araclari: araclar.map(arac => ({ arac: arac.arac, sayi: Number(arac.sayi) })) };
}
