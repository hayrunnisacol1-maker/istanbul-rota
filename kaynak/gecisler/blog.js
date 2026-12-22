import { BlogPaylasimi } from '../modeller/BlogPaylasimi.js';
import { veritabani } from '../ayarlar/veritabani.js';

try { await BlogPaylasimi.sync(); }
finally { await veritabani.close(); }
