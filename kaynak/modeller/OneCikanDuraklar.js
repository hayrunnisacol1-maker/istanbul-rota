import { QueryTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

// Son yedi günde bir gönderide etiketlenen veya rotaya eklenen durakları sayar.
// Paylaşımlarda öne çıkan durakları hesaplar.
export async function oneCikanDuraklar() {
  const kayitlar = await veritabani.query(
    `SELECT d.id, d.id AS durakId, d.isim, d.slug, COUNT(*) AS gonderi_sayisi, MAX(p.tarih) AS tarih
     FROM durak d JOIN akis_eki e ON (e.durak_id = d.id OR JSON_CONTAINS(e.rotas, CAST(d.id AS JSON)))
     JOIN blog_paylasimi p ON p.id = e.paylasim_id
     WHERE d.aktarma_mi = 0 AND p.tarih >= UTC_TIMESTAMP() - INTERVAL 7 DAY
     GROUP BY d.id, d.isim, d.slug ORDER BY gonderi_sayisi DESC, tarih DESC, d.id LIMIT 5`,
    { type: QueryTypes.SELECT });
  return kayitlar.map(kayit => ({ ...kayit, gonderi_sayisi: Number(kayit.gonderi_sayisi) }));
}
