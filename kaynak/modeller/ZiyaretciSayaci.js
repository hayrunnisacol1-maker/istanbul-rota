import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

export const ZiyaretciSayaci = veritabani.define('ZiyaretciSayaci', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  tarih: { type: Tur.DATEONLY, allowNull: false, unique: true },
  sayi: { type: Tur.BIGINT.UNSIGNED, allowNull: false, defaultValue: 0 },
}, { tableName: 'ziyaretci_sayaci' });
