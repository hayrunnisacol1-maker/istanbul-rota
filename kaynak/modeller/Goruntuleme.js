import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

export const Goruntuleme = veritabani.define('Goruntuleme', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  sayfa: { type: Tur.STRING, allowNull: false },
  tarih: { type: Tur.DATE, allowNull: false },
  sayi: { type: Tur.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  tekil_sayi: { type: Tur.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
}, { tableName: 'goruntuleme', indexes: [
  { unique: true, fields: ['sayfa', 'tarih'] }, { fields: ['tarih'] },
] });
