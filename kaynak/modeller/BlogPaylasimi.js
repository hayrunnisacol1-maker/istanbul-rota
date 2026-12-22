import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Kullanici } from './Kullanici.js';

export const BlogPaylasimi = veritabani.define('BlogPaylasimi', {
  id: { type: Tur.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  kullaniciId: { type: Tur.INTEGER.UNSIGNED, field: 'kullanici_id', allowNull: false },
  baslik: { type: Tur.STRING(100), allowNull: false },
  metin: { type: Tur.TEXT, allowNull: false },
  tarih: { type: Tur.DATE, allowNull: false, defaultValue: Tur.NOW },
}, { tableName: 'blog_paylasimi', indexes: [{ fields: ['kullanici_id'] }] });
BlogPaylasimi.belongsTo(Kullanici, { as: 'yazar', foreignKey: 'kullaniciId', onDelete: 'CASCADE' });
