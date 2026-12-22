import { AkisEki } from '../modeller/AkisEki.js';
import { Takip } from '../modeller/Takip.js';
import { veritabani } from '../ayarlar/veritabani.js';
try {
  await Takip.sync();
  await AkisEki.sync();
} finally { await veritabani.close(); }
