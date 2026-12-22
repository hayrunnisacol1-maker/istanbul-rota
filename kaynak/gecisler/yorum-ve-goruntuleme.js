import { veritabani } from '../ayarlar/veritabani.js';
import { Yorum } from '../modeller/Yorum.js';
import { Goruntuleme } from '../modeller/Goruntuleme.js';

try {
  await Goruntuleme.sync();
  await Yorum.sync();
} finally {
  await veritabani.close();
}
