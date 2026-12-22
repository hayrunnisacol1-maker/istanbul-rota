export { Durak } from './Durak.js';
import { Durak } from './Durak.js';
import { Gorsel } from './Gorsel.js';
import { Duyuru } from './Duyuru.js';
export { Gorsel, Duyuru };
import { Kullanici } from './Kullanici.js';
import { Rol } from './Rol.js';
import { Oturum } from './Oturum.js';
export { Kullanici, Rol, Oturum };
import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

const { STRING, INTEGER, BOOLEAN, JSON: JSONTuru, DATEONLY, TIME } = DataTypes;
const metin = { type: STRING, allowNull: false, validate: { notEmpty: true } };
const kimlik = { type: INTEGER.UNSIGNED, allowNull: false };
const saat = { type: TIME };
const kaynak = { type: STRING(1000), validate: { isUrl: true } };

// Ortak alanlarla Sequelize modeli tanımlar.
function model(ad, tablo, alanlar, secenekler = {}) {
  // Sequelize alan tanımlarına sütun adı gibi bilgiler ekler. Ortak şablonları model başına kopyalarız.
  const modelAlanlari = Object.fromEntries(Object.entries(alanlar).map(([alan, tanim]) =>
    [alan, typeof tanim === 'object' ? { ...tanim } : tanim]));
  return veritabani.define(ad, {
    id: { type: INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    ...modelAlanlari,
  }, { tableName: tablo, ...secenekler });
}

export const UlasimBaglanti = model('UlasimBaglanti', 'ulasim_baglanti', {
  aktarim_anahtari: { ...metin, unique: true },
  kaynak_durak_id: kimlik, hedef_durak_id: kimlik, ulasim_turu: metin,
  suresi: { type: INTEGER.UNSIGNED, validate: { isInt: true, min: 1 } },
  kaynak, tarifeli_mi: { type: BOOLEAN, allowNull: false, defaultValue: false },
  geometri: JSONTuru,
});
export const Sefer = model('Sefer', 'sefer', {
  aktarim_anahtari: { ...metin, unique: true }, ulasim_baglanti_id: kimlik,
  kalkis: { ...saat, allowNull: false }, varis: { ...saat, allowNull: false },
  hizmet_gunu: STRING, sefer_tarihi: DATEONLY,
});
export const ZiyaretKurali = model('ZiyaretKurali', 'ziyaret_kurali', {
  durak_id: { ...kimlik, unique: true }, kapanis_tarihi: DATEONLY,
  gise_acilisi: saat, gise_kapanisi: saat, son_giris: saat, hizmet_gunu: STRING,
  saatler: JSONTuru, kapali_gunler: JSONTuru, kapali_tarihler: JSONTuru, acik_tarihler: JSONTuru,
});
// Bağlantılar ve alt kayıtlar MySQL yabancı anahtarlarıyla korunur.
UlasimBaglanti.belongsTo(Durak, { as: 'kaynakDurak', foreignKey: 'kaynak_durak_id' });
UlasimBaglanti.belongsTo(Durak, { as: 'hedefDurak', foreignKey: 'hedef_durak_id' });
UlasimBaglanti.hasMany(Sefer, { as: 'seferler', foreignKey: 'ulasim_baglanti_id' });
Sefer.belongsTo(UlasimBaglanti, { foreignKey: 'ulasim_baglanti_id' });
Durak.hasOne(ZiyaretKurali, { as: 'ziyaretKurali', foreignKey: 'durak_id' });
ZiyaretKurali.belongsTo(Durak, { foreignKey: 'durak_id' });
Gorsel.belongsTo(Durak, { foreignKey: 'durak_id' });
Duyuru.belongsTo(Durak, { foreignKey: 'durak_id', onDelete: 'SET NULL' });
Kullanici.belongsTo(Rol, { foreignKey: 'rol_id' });
Oturum.belongsTo(Kullanici, { foreignKey: 'kullaniciId' });
