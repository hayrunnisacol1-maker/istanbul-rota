import { Profil, BlogBegeni, BlogYaniti } from '../modeller/Sosyal.js';
import { veritabani } from '../ayarlar/veritabani.js';
try {
  await Profil.sync();
  await BlogBegeni.sync();
  await BlogYaniti.sync();
} finally { await veritabani.close(); }
