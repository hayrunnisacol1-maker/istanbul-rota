import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Durak } from './Durak.js';
import { Kullanici } from './Kullanici.js';

export const Yorum = veritabani.define('Yorum', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  kullaniciId: { field: 'kullanici_id', type: Tur.INTEGER.UNSIGNED, allowNull: false },
  durakId: { field: 'durak_id', type: Tur.INTEGER.UNSIGNED, allowNull: false },
  yorum: { type: Tur.TEXT, allowNull: false, validate: { len: [1, 1000] } },
  onayli_mi: { type: Tur.BOOLEAN, allowNull: false, defaultValue: false },
  tarih: { type: Tur.DATE, allowNull: false, defaultValue: Tur.NOW },
}, { tableName: 'yorum', indexes: [{ fields: ['durak_id', 'tarih', 'id'] }] });

Yorum.belongsTo(Kullanici, { as: 'yazar', foreignKey: 'kullaniciId', onDelete: 'CASCADE' });
Yorum.belongsTo(Durak, { foreignKey: 'durakId', onDelete: 'CASCADE' });
