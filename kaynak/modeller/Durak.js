import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { adresKisalt } from '../modules/kisa-adres.js';
import { isimHatasi, kategoriGrubu, koordinatGecerliMi } from '../modules/durak-dogrulama.js';

// MySQL koordinatı JSON olarak saklar. Önceki katalog enlem ve boylam adlı bir nesne kullanır.
export const Durak = veritabani.define('Durak', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  kimlik: { type: Tur.STRING, allowNull: false, unique: true, validate: { notEmpty: true } },
  isim: { type: Tur.STRING, allowNull: false, validate: {
    // Durak alanının model kurallarına uygunluğunu denetler.
    gecerli(isim) { const hata = isimHatasi(isim); if (hata) throw new Error(hata); },
  } },
  slug: { type: Tur.STRING, allowNull: false, unique: true, validate: { is: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ } },
  konum: { type: Tur.JSON, allowNull: false, validate: {
    // Durak alanının model kurallarına uygunluğunu denetler.
    gecerli(konum) {
      const koordinat = Array.isArray(konum) ? konum : [konum?.enlem, konum?.boylam];
      if (!koordinatGecerliMi(koordinat) || koordinat[0] !== this.enlem || koordinat[1] !== this.boylam) {
        throw new Error('Konum, enlem ve boylamla eşleşen geçerli iki sayı olmalı.');
      }
    },
  } },
  enlem: { type: Tur.DOUBLE, allowNull: false, validate: { min: -90, max: 90 } },
  boylam: { type: Tur.DOUBLE, allowNull: false, validate: { min: -180, max: 180 } },
  aciklama: Tur.TEXT,
  kategorisi: { type: Tur.STRING, allowNull: false, validate: {
    // Durak alanının model kurallarına uygunluğunu denetler.
    gecerli(kategori) {
      // Harita simgelerinde kullanılan ayrıntılı türler bir ana kategoriye eşlenir.
      if (!kategoriGrubu(kategori, { ayrintili: true, aktarma: this.aktarma_mi })) throw new Error('Kategori geçersiz.');
    },
  } },
  bolge: Tur.STRING,
  kaynak: { type: Tur.STRING(1000), validate: { isUrl: true } },
  google_place_id: { type: Tur.STRING(255), unique: 'durak_google_place_id' },
  veri_gecerlilik_tarihi: Tur.DATE,
  aktarma_mi: { type: Tur.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'durak', hooks: {
  // Doğrulamadan önce kısa adresi hazırlar.
  beforeValidate(durak) {
    if (typeof durak.isim === 'string' && !durak.slug) durak.slug = adresKisalt(durak.isim);
  },
} });
