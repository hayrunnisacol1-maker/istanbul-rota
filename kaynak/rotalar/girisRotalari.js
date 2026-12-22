import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import bcrypt from 'bcrypt';
import { Router } from 'express';
import { parolaOzeti } from '../modules/yonetim.js';
import { Duyuru, Kullanici, Rol } from '../modeller/modeller.js';
import { csrfBelirteci } from '../middleware/yetkilendirme.js';
import { asenkron } from './yonetimRotalari.js';

export const girisRotalari = Router();
const bosOzet = bcrypt.hashSync(randomBytes(24).toString('hex'), 10);

// Yorum bağlantısından gelen kullanıcı sadece geçerli bir yerel durak adresine dönebilir.
// Giriş sonrası izinli dönüş adresini seçer.
const donusYolu = deger => typeof deger === 'string' && (deger === '/blog' || deger === '/profil' || /^\/durak\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(deger)) ? deger : '';

// Giriş formunu son duyurularla gösterir.
async function girisSayfasi(istek, yanit, { donus = '', hata = null, durum = 200 } = {}) {
  const duyurular = await Duyuru.findAll({
    attributes: ['baslik', 'slug', 'icerik', 'tarih'], where: { aktif_mi: true },
    order: [['tarih', 'DESC'], ['id', 'DESC']], limit: 3,
  });
  return yanit.status(durum).set('Cache-Control', 'no-store').render('giris',
    { csrf: csrfBelirteci(istek), donus, hata, duyurular });
}

// Ziyaretçi giriş ekranını açar.
girisRotalari.get('/login', asenkron(async (istek, yanit) => {
  const donus = donusYolu(istek.query.donus);
  if (donus && istek.kullanici) return yanit.redirect(donus + (donus === '/blog' ? '#paylas' : donus === '/profil' ? '' : '#yorumlar'));
  if (istek.kullanici?.Rol?.adi === 'admin') return yanit.redirect('/admin');
  return girisSayfasi(istek, yanit, { donus });
}));

// Yönetici giriş ekranını sunar.
function adminGirisSayfasi(istek, yanit, durum = 200, hata = null) {
  return yanit.status(durum).set('Cache-Control', 'no-store').render('yonetim/giris', { csrf: csrfBelirteci(istek), hata });
}

// Yönetici giriş ekranını açar.
girisRotalari.get(['/admin/login', '/admin'], (istek, yanit, sonraki) => {
  if (istek.path === '/admin/login' && istek.kullanici?.Rol?.adi === 'admin') return yanit.redirect('/admin');
  if (istek.path === '/admin' && istek.kullanici) return sonraki();
  return adminGirisSayfasi(istek, yanit);
});

// E-posta ve şifreyi denetleyip oturum açar.
girisRotalari.post(['/login', '/admin/login'], asenkron(async (istek, yanit) => {
  const adminGirisi = istek.path === '/admin/login';
  const donus = donusYolu(istek.body?.donus);
  const eposta = typeof istek.body.email === 'string' ? istek.body.email.trim().toLowerCase() : '';
  const sifre = typeof istek.body.sifre === 'string' ? istek.body.sifre : '';
  const kullanici = eposta && eposta.length <= 255 && await Kullanici.unscoped().findOne({ where: { email: eposta }, include: 'Rol' });
  const parolaGecerli = Buffer.byteLength(sifre) <= 72 && await bcrypt.compare(sifre, kullanici?.sifre ?? bosOzet);
  if (!kullanici || !parolaGecerli) {
    const hata = kullanici ? 'Hatalı kullanıcı adı veya şifre' : 'Kullanıcı bulunamadı';
    return adminGirisi ? adminGirisSayfasi(istek, yanit, 401, hata) : girisSayfasi(istek, yanit, { durum: 401, donus, hata });
  }
  if (adminGirisi && kullanici.Rol?.adi !== 'admin') return adminGirisSayfasi(istek, yanit, 403, 'Yetkisiz erişim.');
  return oturumuBaslat(istek, yanit, kullanici, adminGirisi ? '' : donus);
}));

// Oturumu yenileyip giriş yapan hesabı kaydeder.
async function oturumuBaslat(istek, yanit, kullanici, donus, hedef = kullanici.Rol?.adi === 'admin' ? '/admin' : '/') {
  // Girişten önceki oturum kimliği ve CSRF belirteci yeniden kullanılmaz.
  const ziyaretSayildi = istek.session.ziyaretSayildi;
  await promisify(istek.session.regenerate.bind(istek.session))();
  istek.session.kullaniciId = kullanici.id;
  if (ziyaretSayildi) istek.session.ziyaretSayildi = true;
  istek.session.ipAdresi = istek.ip;
  csrfBelirteci(istek);
  await promisify(istek.session.save.bind(istek.session))();
  yanit.redirect(303, donus ? donus + (donus === '/blog' ? '#paylas' : donus === '/profil' ? '' : '#yorumlar') : hedef);
}

// Yeni kullanıcı kayıt formunu gösterir.
function kayitSayfasi(istek, yanit, { durum = 200, hata = null, isim = '', eposta = '' } = {}) {
  return yanit.status(durum).set('Cache-Control', 'no-store').render('kayit-ol',
    { csrf: csrfBelirteci(istek), hata, isim, eposta });
}

// Oturumsuz kullanıcıya kayıt formunu gösterir.
girisRotalari.get('/kayit-ol', (istek, yanit) => {
  if (istek.kullanici) return yanit.redirect('/');
  return kayitSayfasi(istek, yanit);
});

// Yeni ziyaretçi hesabı oluşturur.
girisRotalari.post('/kayit-ol', asenkron(async (istek, yanit) => {
  if (istek.kullanici) return yanit.redirect(303, '/');
  const { isim: gelenIsim, email: gelenEposta, sifre } = istek.body ?? {};
  const isim = typeof gelenIsim === 'string' ? gelenIsim.trim() : '';
  const eposta = typeof gelenEposta === 'string' ? gelenEposta.trim().toLowerCase() : '';
  const alanlar = { isim: isim.slice(0, 255), eposta: eposta.slice(0, 255) };
  if (!isim || !eposta || isim.length > 255 || eposta.length > 255) {
    return kayitSayfasi(istek, yanit, { ...alanlar, durum: 400, hata: 'Geçerli bir ad ve e-posta girin.' });
  }
  try {
    // İstemciden rol kabul edilmez. Her yeni hesap ziyaretçi olarak açılır.
    const rol = await Rol.findOne({ where: { adi: 'visitor' } });
    if (!rol) throw new Error('Ziyaretçi rolü bulunamadı.');
    const kullanici = await Kullanici.create({ isim, email: eposta, sifre: await parolaOzeti(sifre), rol_id: rol.id });
    return oturumuBaslat(istek, yanit, kullanici, '', '/');
  } catch (hata) {
    if (hata.name === 'SequelizeUniqueConstraintError') {
      return kayitSayfasi(istek, yanit, { ...alanlar, durum: 409, hata: 'Bu e-posta zaten kayıtlı.' });
    }
    if (hata.durum === 400 || hata.name === 'SequelizeValidationError') {
      return kayitSayfasi(istek, yanit, { ...alanlar, durum: 400,
        hata: hata.durum === 400 ? hata.message : 'Geçerli bir e-posta girin.' });
    }
    throw hata;
  }
}));

// Oturumu kapatıp giriş ekranına yönlendirir.
girisRotalari.post(['/logout', '/admin/logout'], asenkron(async (istek, yanit) => {
  await promisify(istek.session.destroy.bind(istek.session))();
  yanit.clearCookie('rota.sid').redirect(303, istek.path === '/admin/logout' ? '/admin/login' : '/login');
}));
