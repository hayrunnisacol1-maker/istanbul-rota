import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { adresKisalt } from '../modules/kisa-adres.js';

// Durak boş bırakılırsa duyuru tüm durak sayfalarında gösterilebilen genel içeriktir.
export const Duyuru = veritabani.define('Duyuru', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  durak_id: Tur.INTEGER.UNSIGNED,
  baslik: { type: Tur.STRING, allowNull: false },
  slug: { type: Tur.STRING, allowNull: false, unique: true },
  icerik: { type: Tur.TEXT, allowNull: false },
  tarih: { type: Tur.DATEONLY, allowNull: false },
  aktif_mi: { type: Tur.BOOLEAN, allowNull: false, defaultValue: true },
}, {
  tableName: 'duyuru',
  hooks: {
    // Doğrulamadan önce kısa adresi hazırlar.
    beforeValidate(duyuru) {
      if (duyuru.baslik && !duyuru.slug) duyuru.slug = adresKisalt(duyuru.baslik);
    },
  },
});
