import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { adresKisalt } from '../modules/kisa-adres.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const gorsel = await sorgu.describeTable('gorsel');
  const duyuru = await sorgu.describeTable('duyuru');
  // Eski görselleri yayında tutup yeni sütunları mevcut kayıtlara zarar vermeden ekleriz.
  for (const [ad, tip] of Object.entries({
    slug: Tur.STRING, aktif_mi: { type: Tur.BOOLEAN, allowNull: false, defaultValue: true },
    tarih: Tur.DATEONLY, dosya_turu: Tur.STRING(32), dosya_verisi: Tur.BLOB('medium'),
  })) {
    if (!gorsel[ad]) await sorgu.addColumn('gorsel', ad, tip);
  }
  const [eksikler] = await veritabani.query('SELECT id, baslik FROM gorsel WHERE slug IS NULL OR tarih IS NULL');
  for (const { id, baslik } of eksikler) {
    // Eski tabloda tarih yoktu. İlk geçiş günü mevcut kaydın varsayılan tarihidir.
    await veritabani.query('UPDATE gorsel SET slug = COALESCE(slug, ?), tarih = COALESCE(tarih, CURRENT_DATE) WHERE id = ?',
      { replacements: [adresKisalt(baslik) || 'gorsel-' + id, id] });
  }
  if (!gorsel.slug || gorsel.slug.allowNull) await sorgu.changeColumn('gorsel', 'slug', { type: Tur.STRING, allowNull: false });
  if (!gorsel.tarih || gorsel.tarih.allowNull) await sorgu.changeColumn('gorsel', 'tarih', { type: Tur.DATEONLY, allowNull: false });
  if (!duyuru.durak_id) {
    await sorgu.addColumn('duyuru', 'durak_id', {
      type: Tur.INTEGER.UNSIGNED, references: { model: 'durak', key: 'id' }, onDelete: 'SET NULL',
    });
  }
  console.log('Faz 3 içerik şeması hazır.');
} finally {
  await veritabani.close();
}
