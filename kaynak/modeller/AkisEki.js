import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { BlogPaylasimi } from './BlogPaylasimi.js';
import { Durak } from './Durak.js';

export const AkisEki = veritabani.define('AkisEki', {
  paylasimId: { type: Tur.INTEGER.UNSIGNED, field: 'paylasim_id', primaryKey: true },
  durakId: { type: Tur.INTEGER.UNSIGNED, field: 'durak_id' },
  rotas: Tur.JSON,
  emoji: Tur.STRING(24),
  fotograf: Tur.BLOB('medium'),
  fotograf_turu: Tur.STRING(16),
}, { tableName: 'akis_eki', defaultScope: { attributes: { exclude: ['fotograf'] } } });
AkisEki.belongsTo(BlogPaylasimi, { foreignKey: 'paylasimId', onDelete: 'CASCADE' });
AkisEki.belongsTo(Durak, { as: 'durak', foreignKey: 'durakId', onDelete: 'SET NULL' });
