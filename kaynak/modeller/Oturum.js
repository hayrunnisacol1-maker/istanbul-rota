import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

// Giriş formunun CSRF belirteci için ziyaretçinin oturumu kullanıcı bağlanmadan tutulabilir.
export const Oturum = veritabani.define('Oturum', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  oturum_anahtari: { type: DataTypes.STRING, allowNull: false, unique: true },
  kullaniciId: { type: DataTypes.INTEGER.UNSIGNED, field: 'kullanici_id', allowNull: true },
  bitis_zamani: { type: DataTypes.DATE, allowNull: false },
  son_etkinlik: DataTypes.DATE,
  ip_adresi: DataTypes.STRING(45),
  veri: DataTypes.JSON,
  ziyaret_sayildi: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, { tableName: 'oturum' });
