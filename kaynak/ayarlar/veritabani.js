import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Sequelize } from 'sequelize';

export const veritabaniAdi = process.env.DB_NAME ?? 'rota_provasi';
if (!/^[a-zA-Z0-9_]{1,64}$/.test(veritabaniAdi)) throw new Error('DB_NAME geçersiz.');

// Yerel MySQL'in imzalayan sertifikası verildiyse TLS bağlantısında bu CA kullanılır.
const tls = process.env.DB_TLS_CA ? { ca: readFileSync(process.env.DB_TLS_CA, 'utf8') } : undefined;

export const sunucuAyarlari = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  ...(tls ? { ssl: tls } : {}),
};

export const veritabani = new Sequelize(veritabaniAdi, sunucuAyarlari.user, sunucuAyarlari.password, {
  dialect: 'mysql', host: sunucuAyarlari.host, port: sunucuAyarlari.port, logging: false,
  dialectOptions: tls ? { ssl: tls } : {},
  define: { timestamps: false, charset: 'utf8mb4' },
});
