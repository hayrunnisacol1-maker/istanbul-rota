import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Kullanici } from './Kullanici.js';

export const Takip = veritabani.define('Takip', {
  id: { type: Tur.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  takip_edilen_kullaniciId: { type: Tur.INTEGER.UNSIGNED, field: 'edilen_id', allowNull: false },
  takip_eden_kullaniciId: { type: Tur.INTEGER.UNSIGNED, field: 'eden_id', allowNull: false },
}, { tableName: 'takip', indexes: [{ unique: true, fields: ['eden_id', 'edilen_id'] }] });
Takip.belongsTo(Kullanici, { as: 'edilen', foreignKey: 'takip_edilen_kullaniciId', onDelete: 'CASCADE' });
Takip.belongsTo(Kullanici, { as: 'eden', foreignKey: 'takip_eden_kullaniciId', onDelete: 'CASCADE' });
