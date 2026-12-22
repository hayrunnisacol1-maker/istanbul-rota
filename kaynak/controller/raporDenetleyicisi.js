import { Durak } from '../modeller/modeller.js';
import { Rapor } from '../modeller/Rapor.js';
import { uygulamaHatasi } from '../modules/yonetim.js';

// Durak raporunu API biçimine dönüştürür.
function raporVerisi(durak, rapor) {
  return { durakId: durak.id, isim: durak.isim,
    ziyaret_sayisi: rapor?.ziyaret_sayisi ?? 0, gezi_sayisi: rapor?.gezi_sayisi ?? 0 };
}

// Tek bir durağın ziyaret raporunu sunar.
export async function durakRaporu(istek, yanit) {
  const { durakId } = istek.query;
  if (typeof durakId !== 'string' || !/^[1-9]\d{0,9}$/.test(durakId) || Number(durakId) > 4294967295) {
    throw uygulamaHatasi(400, 'Geçerli bir durakId gerekli.');
  }
  const durak = await Durak.findOne({ where: { id: durakId, aktarma_mi: false } });
  if (!durak) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  yanit.json(raporVerisi(durak, await Rapor.findByPk(durak.id)));
}

// En çok ziyaret edilen durakları sunar.
export async function enCokZiyaretEdilen(_istek, yanit) {
  const raporlar = await Rapor.findAll({ order: [['ziyaret_sayisi', 'DESC'], ['gezi_sayisi', 'DESC'], ['durakId', 'ASC']], limit: 20 });
  const duraklar = raporlar.length ? await Durak.findAll({
    where: { id: raporlar.map(rapor => rapor.durakId), aktarma_mi: false },
  }) : [];
  const dizin = new Map(duraklar.map(durak => [durak.id, durak]));
  yanit.json(raporlar.filter(rapor => rapor.ziyaret_sayisi > 0 && dizin.has(rapor.durakId))
    .map(rapor => raporVerisi(dizin.get(rapor.durakId), rapor)));
}
