import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

export const Rol = veritabani.define('Rol', {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  adi: { type: DataTypes.STRING, field: 'ad', allowNull: false, unique: true },
}, { tableName: 'rol' });
