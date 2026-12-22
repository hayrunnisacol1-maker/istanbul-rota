import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Kullanici } from '../modeller/modeller.js';

// Rol veritabanından okunur. Silinen veya rolü değişen kullanıcı eski yetkisini kullanamaz.
// Oturumdaki hesabı ve rolünü yükler.
export async function kimligiYukle(istek, _yanit, sonraki) {
  try {
    if (istek.session.kullaniciId) {
      istek.kullanici = await Kullanici.findByPk(istek.session.kullaniciId, { include: 'Rol' });
    }
    sonraki();
  } catch (hata) { sonraki(hata); }
}

// İzinli roller için erişim denetimi kurar.
function rolKontrolu(...roller) {
  return (istek, yanit, sonraki) => {
    const rol = istek.kullanici?.Rol?.adi;
    if (roller.includes(rol)) return sonraki();
    if (!rol && !istek.originalUrl.startsWith('/api/')) return yanit.redirect('/login');
    return yanit.status(rol ? 403 : 401).format({
      json: () => yanit.json({ hata: 'Yetkisiz erişim.' }),
      default: () => yanit.send('Yetkisiz erişim.'),
    });
  };
}

export const yoneticiGerekli = rolKontrolu('admin');
export const editorGerekli = rolKontrolu('editor');
export const ziyaretciGerekli = rolKontrolu('visitor');
export const icerikYetkisi = rolKontrolu('admin', 'editor');

// Oturuma bağlı form belirteci üretir.
export function csrfBelirteci(istek) {
  return istek.session.csrf ??= randomBytes(32).toString('hex');
}

// Formlar ve JSON istemcileri aynı oturuma bağlı belirteci gönderir.
// Yazma isteğinin form belirtecini doğrular.
export function csrfKontrolu(istek, yanit, sonraki) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(istek.method)) return sonraki();
  const beklenen = istek.session.csrf;
  const gelen = istek.get('x-csrf-token') ?? istek.body?._csrf;
  if (typeof gelen === 'string' && /^[0-9a-f]{64}$/.test(gelen) && beklenen &&
      timingSafeEqual(Buffer.from(gelen), Buffer.from(beklenen))) return sonraki();
  return yanit.status(403).format({
    json: () => yanit.json({ hata: 'CSRF token hatası.' }),
    default: () => yanit.send('CSRF token hatası. Formu yeniden açın.'),
  });
}
