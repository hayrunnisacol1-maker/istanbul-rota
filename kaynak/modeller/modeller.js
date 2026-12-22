// Tanıtım sürümü: Sequelize modellerinin yalnızca rota hesabında kullanılan bölümü.
import katalog from '../../veri/katalog.js';
export const Durak = { findAll: async () => katalog.duraklar };
export const UlasimBaglanti = { findAll: async () => katalog.baglantilar };
export const Sefer = {};
