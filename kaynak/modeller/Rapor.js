import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

export const Rapor = veritabani.define('Rapor', {
  durakId: { field: 'durak_id', type: Tur.INTEGER.UNSIGNED, primaryKey: true },
  ziyaret_sayisi: { type: Tur.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
  gezi_sayisi: { type: Tur.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
}, { tableName: 'rapor' });
