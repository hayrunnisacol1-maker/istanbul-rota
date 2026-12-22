import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Kullanici } from './Kullanici.js';
import { BlogPaylasimi } from './BlogPaylasimi.js';

const kullaniciId = { type: Tur.INTEGER.UNSIGNED, field: 'kullanici_id', allowNull: false };
const paylasimId = { type: Tur.INTEGER.UNSIGNED, field: 'paylasim_id', allowNull: false };

export const Profil = veritabani.define('Profil', {
  kullaniciId: { ...kullaniciId, primaryKey: true },
  hakkinda: { type: Tur.STRING(300), allowNull: false, defaultValue: '' },
  fotograf: Tur.BLOB('medium'), fotograf_turu: Tur.STRING(16),
}, { tableName: 'profil', defaultScope: { attributes: { exclude: ['fotograf'] } } });

export const BlogBegeni = veritabani.define('BlogBegeni', {
  paylasimId: { ...paylasimId, primaryKey: true },
  kullaniciId: { ...kullaniciId, primaryKey: true },
}, { tableName: 'blog_begeni' });

export const BlogYaniti = veritabani.define('BlogYaniti', {
  id: { type: Tur.INTEGER.UNSIGNED, primaryKey: true, autoIncrement: true },
  paylasimId, kullaniciId,
  metin: { type: Tur.STRING(1000), allowNull: false },
  tarih: { type: Tur.DATE, allowNull: false, defaultValue: Tur.NOW },
}, { tableName: 'blog_yaniti' });

// Hesap veya gönderi silindiğinde ona bağlı sosyal kayıtlar da silinir.
for (const model of [Profil, BlogBegeni, BlogYaniti]) {
  model.belongsTo(Kullanici, { as: 'yazar', foreignKey: 'kullaniciId', onDelete: 'CASCADE' });
}
for (const model of [BlogBegeni, BlogYaniti]) {
  model.belongsTo(BlogPaylasimi, { foreignKey: 'paylasimId', onDelete: 'CASCADE' });
}
