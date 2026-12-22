import { QueryTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

// Aynı sırayla paylaşılan rotalar tek sonuçta birleştirilir.
// En çok paylaşılan rotaları sıralar.
export async function populerRotalar() {
  const kayitlar = await veritabani.query(
    `SELECT MIN(p.id) AS id, CAST(e.rotas AS CHAR) AS rotas, MAX(p.tarih) AS tarih, COUNT(*) AS paylasim_sayisi
     FROM akis_eki e JOIN blog_paylasimi p ON p.id = e.paylasim_id
     WHERE JSON_TYPE(e.rotas) = 'ARRAY' AND JSON_LENGTH(e.rotas) >= 2
     GROUP BY CAST(e.rotas AS CHAR) ORDER BY paylasim_sayisi DESC, tarih DESC, id DESC LIMIT 5`,
    { type: QueryTypes.SELECT });
  return kayitlar.map(kayit => ({ ...kayit, rotas: JSON.parse(kayit.rotas), paylasim_sayisi: Number(kayit.paylasim_sayisi) }));
}
