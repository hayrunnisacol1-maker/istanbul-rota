import { veritabani } from '../ayarlar/veritabani.js';

// Sayaçlar atomik artar. Gezi sayacı hesaplanan planı, ziyaret sayacı durak sayfasını ölçer.
// Durakların rapor sayacını artırır.
export async function raporSayaciniArtir(duraklar, alan, islem) {
  if (!duraklar.length) return;
  if (!['ziyaret_sayisi', 'gezi_sayisi'].includes(alan)) throw new Error('Rapor alanı geçersiz.');
  await veritabani.query(
    `INSERT INTO rapor (durak_id, ${alan}) SELECT id, 1 FROM durak WHERE id IN (:duraklar) AND aktarma_mi = 0
      ON DUPLICATE KEY UPDATE ${alan} = rapor.${alan} + 1`,
    { transaction: islem, replacements: { duraklar: [...new Set(duraklar)].sort((a, b) => a - b) } },
  );
}
