import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

export const UlasimKullanimi = veritabani.define('UlasimKullanimi', {
  arac: { type: DataTypes.STRING, primaryKey: true },
  sayi: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
}, { tableName: 'ulasim_kullanimi', timestamps: false });
