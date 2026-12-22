import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { adresKisalt } from '../modules/kisa-adres.js';

// Liste sorguları dosya içeriğini çekmez. Dosyayı yalnızca medya rotası okur.
export const Gorsel = veritabani.define('Gorsel', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  durak_id: { type: Tur.INTEGER.UNSIGNED, allowNull: false },
  resim_url: { type: Tur.STRING(500), allowNull: false, validate: { notEmpty: true } },
  baslik: { type: Tur.STRING, allowNull: false },
  alternatif_metin: { type: Tur.STRING, allowNull: false },
  slug: { type: Tur.STRING, allowNull: false },
  aktif_mi: { type: Tur.BOOLEAN, allowNull: false, defaultValue: true },
  tarih: { type: Tur.DATEONLY, allowNull: false },
  atif: Tur.JSON,
  dosya_turu: Tur.STRING(32),
  dosya_verisi: Tur.BLOB('medium'),
}, {
  tableName: 'gorsel',
  indexes: [{ unique: true, fields: ['durak_id', 'resim_url'] }],
  defaultScope: { attributes: { exclude: ['dosya_verisi', 'dosya_turu'] } },
  hooks: { beforeValidate(gorsel) { if (gorsel.baslik && !gorsel.slug) gorsel.slug = adresKisalt(gorsel.baslik); } },
});
