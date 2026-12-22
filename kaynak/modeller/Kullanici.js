import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

// Faz 1 sütunları yerinde kalır. Parola alanı yalnızca bcrypt özeti saklar.
export const Kullanici = veritabani.define('Kullanici', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  isim: { type: DataTypes.STRING, field: 'ad', allowNull: false, validate: { notEmpty: true } },
  email: { type: DataTypes.STRING, field: 'eposta', allowNull: false, unique: true, validate: { isEmail: true } },
  sifre: { type: DataTypes.STRING, field: 'parola_ozeti', allowNull: false, validate: { len: [8, 100] } },
  rol_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
}, { tableName: 'kullanici', defaultScope: { attributes: { exclude: ['sifre'] } } });
