import { randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Op } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Durak, Duyuru, Gorsel, Kullanici, Rol, Oturum, Sefer, UlasimBaglanti, ZiyaretKurali } from '../modeller/modeller.js';
import { gorselTuru } from '../middleware/dosya-yukleme.js';
import { adresKisalt } from './kisa-adres.js';
import { tarihGecerliMi } from './veri-dogrulama.js';

export const bolumler = {
  duraklar: { model: Durak, api: 'durak', baslik: 'Duraklar', alanlar: ['isim', 'enlem', 'boylam', 'kategorisi', 'bolge', 'aciklama', 'kaynak', 'veri_gecerlilik_tarihi', 'baglanti_durak_id'] },
  duyurular: { model: Duyuru, api: 'duyuru', baslik: 'Duyurular', alanlar: ['durak_id', 'baslik', 'icerik', 'tarih', 'aktif_mi'] },
  gorseller: { model: Gorsel, api: 'gorseller', baslik: 'Görseller', alanlar: ['durak_id', 'baslik', 'resim_url', 'alternatif_metin', 'tarih', 'aktif_mi'] },
  ulasim_araclari: { model: UlasimBaglanti, api: 'ulasim_araclari', baslik: 'Ulaşım araçları', alanlar: ['ulasim_turu', 'kaynak_durak_id', 'hedef_durak_id', 'suresi', 'kaynak'] },
  kullanici: { model: Kullanici, api: 'kullanici', baslik: 'Kullanıcılar', alanlar: ['isim', 'email', 'sifre', 'rol'] },
};

// HTTP durumuyla birlikte hata oluşturur.
export function uygulamaHatasi(durum, mesaj) {
  return Object.assign(new Error(mesaj), { durum });
}

// Hesabın paylaşılabilir alanlarını seçer.
export function kullaniciVerisi(kayit) {
  return { id: kayit.id, isim: kayit.isim, email: kayit.email, rol: kayit.Rol?.adi };
}

// Yönetim bölümünün kayıtlarını getirir.
export async function listele(bolum) {
  const { model } = bolumler[bolum];
  const kayitlar = await model.findAll({ order: [['id', 'ASC']], ...(bolum === 'kullanici' ? { include: 'Rol' } : {}) });
  return bolum === 'kullanici' ? kayitlar.map(kullaniciVerisi) : kayitlar.map(kayit => kayit.toJSON());
}

// Metin değerini temizler veya doğrular.
function metin(deger, alan, enFazla = 255) {
  if (typeof deger !== 'string' || !deger.trim() || deger.trim().length > enFazla) {
    throw uygulamaHatasi(400, `${alan} geçerli olmalı.`);
  }
  return deger.trim();
}

// Sayısal girdinin aralığını doğrular.
function sayi(deger, alan, alt, ust) {
  if (!['number', 'string'].includes(typeof deger) || !String(deger).trim() ||
      !Number.isFinite(Number(deger)) || Number(deger) < alt || Number(deger) > ust) {
    throw uygulamaHatasi(400, `${alan} geçerli olmalı.`);
  }
  return Number(deger);
}

// Kayıt kimliğini doğrulayıp sayıya çevirir.
function kimlik(deger) {
  const sonuc = sayi(deger, 'Kimlik', 1, 4294967295);
  if (!Number.isInteger(sonuc)) throw uygulamaHatasi(400, 'Kimlik tam sayı olmalı.');
  return sonuc;
}

// Görsel veya kaynak adresini doğrular.
function adres(deger, yerelOlabilir = false) {
  const dogrulananAdres = metin(deger, 'Adres', yerelOlabilir ? 500 : 1000);
  if (yerelOlabilir && /^\/dosyalar\/[\w./%-]+$/.test(dogrulananAdres)) return dogrulananAdres;
  if (URL.canParse(dogrulananAdres) && ['http:', 'https:'].includes(new URL(dogrulananAdres).protocol)) return dogrulananAdres;
  throw uygulamaHatasi(400, 'HTTP(S) adresi geçerli olmalı.');
}

// Başlık için geçerli kısa adres üretir.
function kisaAdres(baslik) {
  const kisaAd = adresKisalt(baslik);
  if (!kisaAd) throw uygulamaHatasi(400, 'Başlık bir okunabilir adres üretmeli.');
  return kisaAd;
}

// Duyuru veya görsel alanlarını doğrular.
function icerikAlanlari(girdi, varsayilanTarih = false) {
  if (girdi.baslik == null || (typeof girdi.baslik === 'string' && !girdi.baslik.trim())) {
    throw uygulamaHatasi(400, 'Başlık boş olamaz');
  }
  const baslik = metin(girdi.baslik, 'Başlık', 100);
  if (baslik.length < 2) throw uygulamaHatasi(400, 'Başlık 2–100 karakter olmalı.');
  const bugun = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());
  // Tarihsiz yeni görsel isteği İstanbul'daki yükleme gününü kullanır. Açıkça boş tarih reddedilir.
  const tarih = varsayilanTarih && girdi.tarih === undefined ? bugun : girdi.tarih;
  if (tarih == null || (typeof tarih === 'string' && !tarih.trim())) throw uygulamaHatasi(400, 'Tarih boş olamaz');
  if (!tarihGecerliMi(tarih) || tarih > bugun ||
      ![true, false, 'true', 'false'].includes(girdi.aktif_mi)) {
    throw uygulamaHatasi(400, 'Tarih bugün veya geçmişte olmalı. Yayın durumu zorunludur.');
  }
  return { baslik, slug: kisaAdres(baslik), tarih,
    aktif_mi: girdi.aktif_mi === true || girdi.aktif_mi === 'true' };
}

// Seçilen durağın gezi noktası olduğunu doğrular.
async function ziyaretNoktasi(deger, islem) {
  const id = kimlik(deger);
  if (!await Durak.findOne({ where: { id, aktarma_mi: false }, transaction: islem })) {
    throw uygulamaHatasi(400, 'Ziyaret noktası bulunamadı.');
  }
  return id;
}

// Verinin geçerlilik tarihini doğrular.
function gecerlilikTarihi(deger) {
  if (deger === undefined || deger === null || deger === '') return deger === undefined ? undefined : null;
  if (deger instanceof Date && Number.isFinite(deger.getTime())) return deger;
  if (typeof deger === 'string' && tarihGecerliMi(deger.slice(0, 10))) {
    // Tarih seçiciden gelen gün, İstanbul yerel saatiyle gün sonuna kadar geçerlidir.
    if (deger.length === 10) return new Date(deger + 'T23:59:59.999+03:00');
    if (/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(deger)) {
      const tarih = new Date(deger);
      if (Number.isFinite(tarih.getTime())) return tarih;
    }
  }
  throw uygulamaHatasi(400, 'Geçerlilik tarihi geçersiz.');
}

// Yönetim formunun alanlarını doğrular.
async function alanlariHazirla(bolum, girdi, islem, kayit, dosya) {
  if (bolum === 'duraklar') {
    if (girdi.isim == null || (typeof girdi.isim === 'string' && !girdi.isim.trim())) {
      throw uygulamaHatasi(400, 'İsim boş olamaz');
    }
    const isim = metin(girdi.isim, 'İsim');
    const koordinat = girdi.konum;
    if (koordinat !== undefined && (!Array.isArray(koordinat) || koordinat.length !== 2 ||
        !koordinat.every(deger => typeof deger === 'number'))) {
      throw uygulamaHatasi(400, 'Konum [enlem, boylam] biçiminde olmalı.');
    }
    const enlem = sayi(koordinat?.[0] ?? girdi.enlem, 'Enlem', -90, 90);
    const boylam = sayi(koordinat?.[1] ?? girdi.boylam, 'Boylam', -180, 180);
    return { isim, slug: kisaAdres(isim), enlem, boylam, konum: { enlem, boylam },
      kategorisi: metin(girdi.kategorisi, 'Kategori'),
      bolge: girdi.bolge === undefined ? 'İstanbul' : metin(girdi.bolge, 'Bölge'),
      aciklama: metin(girdi.aciklama, 'Açıklama', 16000),
      kaynak: girdi.kaynak ? adres(girdi.kaynak) : null,
      veri_gecerlilik_tarihi: gecerlilikTarihi(girdi.veri_gecerlilik_tarihi) };
  }
  if (bolum === 'duyurular') {
    const durak_id = [null, undefined, ''].includes(girdi.durak_id) ? null : await ziyaretNoktasi(girdi.durak_id, islem);
    return { ...icerikAlanlari(girdi), durak_id, icerik: metin(girdi.icerik, 'İçerik', 16000) };
  }
  if (bolum === 'gorseller') {
    const alanlar = { ...icerikAlanlari(girdi, true), durak_id: await ziyaretNoktasi(girdi.durak_id, islem),
      alternatif_metin: metin(girdi.alternatif_metin, 'Alternatif metin') };
    if (dosya) {
      const tur = gorselTuru(dosya.buffer);
      if (!tur) throw uygulamaHatasi(400, 'PNG, JPEG veya WebP dosyası yükleyin.');
      return { ...alanlar, resim_url: '/medya/' + randomUUID(), atif: null, dosya_turu: tur, dosya_verisi: dosya.buffer };
    }
    if (kayit && girdi.resim_url === kayit.resim_url) return alanlar;
    if (girdi.resim_url == null || (typeof girdi.resim_url === 'string' && !girdi.resim_url.trim())) {
      throw uygulamaHatasi(400, "Resim URL'si boş olamaz");
    }
    return { ...alanlar, resim_url: adres(girdi.resim_url, true), atif: null, dosya_turu: null, dosya_verisi: null };
  }

  if (bolum === 'ulasim_araclari') {
    const kaynak_durak_id = kimlik(girdi.kaynak_durak_id);
    const hedef_durak_id = kimlik(girdi.hedef_durak_id);
    if (kaynak_durak_id === hedef_durak_id) throw uygulamaHatasi(400, 'Biniş ve iniş durakları farklı olmalı.');
    if (await Durak.count({ where: { id: [kaynak_durak_id, hedef_durak_id] }, transaction: islem }) !== 2) {
      throw uygulamaHatasi(400, 'Biniş veya iniş durağı bulunamadı.');
    }
    const suresi = sayi(girdi.suresi, 'Süre', 1, 1440);
    if (!Number.isInteger(suresi)) throw uygulamaHatasi(400, 'Süre tam dakika olmalı.');
    const duraklarDegisti = kayit && (kayit.kaynak_durak_id !== kaynak_durak_id || kayit.hedef_durak_id !== hedef_durak_id);
    if (duraklarDegisti && await Sefer.count({ where: { ulasim_baglanti_id: kayit.id }, transaction: islem })) {
      throw uygulamaHatasi(409, 'Durakları değiştirmeden önce bağlantının seferlerini kaldırın.');
    }
    // Eski güzergâh yeni biniş ve iniş noktalarına ait olamaz.
    return { kaynak_durak_id, hedef_durak_id, suresi, ulasim_turu: metin(girdi.ulasim_turu, 'Araç'),
      kaynak: girdi.kaynak ? adres(girdi.kaynak) : null, ...(duraklarDegisti ? { geometri: null } : {}) };
  }
  if (!['admin', 'editor', 'visitor'].includes(girdi.rol)) throw uygulamaHatasi(400, 'Rol geçersiz.');
  const rol = await Rol.findOne({ where: { adi: girdi.rol }, transaction: islem });
  if (!rol) throw uygulamaHatasi(400, 'Rol bulunamadı.');
  return { isim: metin(girdi.isim, 'İsim'), email: metin(girdi.email, 'E-posta').toLowerCase(), rol_id: rol.id };
}

// Geçerli şifrenin bcrypt özetini üretir.
export async function parolaOzeti(sifre) {
  if (typeof sifre !== 'string' || [...sifre].length < 8 || [...sifre].length > 100 || Buffer.byteLength(sifre) > 72) {
    throw uygulamaHatasi(400, 'Şifre en az 8 karakter ve bcrypt için en fazla 72 bayt olmalı.');
  }
  return bcrypt.hash(sifre, 10);
}

// Kullanıcı değişiklikleri aynı rol satırında sıralanır ve yapan kişinin yetkisi işlem içinde tekrar okunur.
// İşlem sırasında yönetici yetkisini yeniden denetler.
async function yoneticiyiDogrula(yapanId, islem) {
  const rol = await Rol.findOne({ where: { adi: 'admin' }, transaction: islem, lock: islem.LOCK.UPDATE });
  const yapan = await Kullanici.findByPk(yapanId, { transaction: islem, lock: islem.LOCK.UPDATE });
  if (!rol || yapan?.rol_id !== rol.id) throw uygulamaHatasi(403, 'Yönetici yetkisi gerekli.');
}

// İçerik türüne uygun hata mesajını seçer.
function bulunamadiMesaji(bolum) {
  return ({ gorseller: 'Görsel bulunamadı', duyurular: 'Duyuru bulunamadı' })[bolum] ?? 'Kayıt bulunamadı.';
}

// Yeni noktaya istenirse seçilen bir durağa şematik yürüyüş bağlantısı eklenir.
// Duraklar arasına tahmini yürüyüş bağlantısı ekler.
async function yuruyusBaglantisiEkle(kayit, hedefId, islem) {
  const hedef = await Durak.findByPk(await ziyaretNoktasi(hedefId, islem), { transaction: islem });
  // Açıyı dereceden radyana dönüştürür.
  const radyan = derece => derece * Math.PI / 180;
  const ilk = radyan(kayit.enlem), son = radyan(hedef.enlem);
  const boylam = radyan(hedef.boylam - kayit.boylam);
  const oran = Math.sin((son - ilk) / 2) ** 2 + Math.cos(ilk) * Math.cos(son) * Math.sin(boylam / 2) ** 2;
  const km = 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, oran)));
  if (km > 5) throw uygulamaHatasi(400, 'Yürüyüş bağlantısı için en fazla 5 km uzaktaki bir durak seçin.');
  await UlasimBaglanti.create({ aktarim_anahtari: 'yonetim-yuruyus-' + kayit.id + '-' + hedef.id,
    kaynak_durak_id: kayit.id, hedef_durak_id: hedef.id, ulasim_turu: 'Yürüyüş',
    suresi: Math.max(1, Math.ceil(km * 12)), tarifeli_mi: false }, { transaction: islem });
}

// Yönetim kaydını ekler veya günceller.
export async function kaydet(bolum, girdi, kayitId, yapanId, dosya, { googleMekanId } = {}) {
  const { model } = bolumler[bolum];
  // Yönetim işlemlerinde parola yalnızca yeni hesap oluşturulurken belirlenir.
  if (bolum === 'kullanici' && kayitId && Object.hasOwn(girdi ?? {}, 'sifre')) {
    throw uygulamaHatasi(400, 'Kullanıcı şifresi yönetim panelinden değiştirilemez.');
  }
  const sifre = bolum === 'kullanici' && !kayitId ? await parolaOzeti(girdi.sifre) : undefined;
  return veritabani.transaction(async islem => {
    if (bolum === 'kullanici') await yoneticiyiDogrula(yapanId, islem);
    const secenek = { transaction: islem };
    let kayit = kayitId ? await model.findByPk(kimlik(kayitId), { ...secenek, lock: islem.LOCK.UPDATE }) : null;
    if (kayitId && !kayit) throw uygulamaHatasi(404, bulunamadiMesaji(bolum));
    // İçerik güncellemesinde gönderilmeyen alanlar korunur. Gönderilen boş alanlar doğrulanır.
    const guncelGirdi = kayit && ['duraklar', 'duyurular', 'gorseller', 'ulasim_araclari', 'kullanici'].includes(bolum)
      ? { ...(bolum === 'kullanici' ? { ...kayit.toJSON(), rol: (await Rol.findByPk(kayit.rol_id, secenek))?.adi } : kayit.toJSON()), ...(bolum === 'duraklar' ? { konum: undefined } : {}), ...girdi } : girdi;
    const alanlar = await alanlariHazirla(bolum, guncelGirdi, islem, kayit, dosya);
    if (bolum === 'duraklar' && googleMekanId !== undefined) alanlar.google_place_id = googleMekanId;
    if (kayit) {
      if (bolum === 'kullanici' && kayit.id === yapanId && kayit.rol_id !== alanlar.rol_id) {
        throw uygulamaHatasi(409, 'Kendi rolünüzü değiştiremezsiniz.');
      }
      await kayit.update(alanlar, secenek);
    } else {
      if (sifre) alanlar.sifre = sifre;
      if (bolum === 'duraklar') alanlar.kimlik = randomUUID();
      if (bolum === 'ulasim_araclari') alanlar.aktarim_anahtari = randomUUID();
      kayit = await model.create(alanlar, secenek);
      if (bolum === 'duraklar' && ![undefined, null, ''].includes(girdi.baglanti_durak_id)) {
        await yuruyusBaglantisiEkle(kayit, girdi.baglanti_durak_id, islem);
      }
    }
    if (bolum === 'kullanici') return kullaniciVerisi(await model.findByPk(kayit.id, { ...secenek, include: 'Rol' }));
    if (bolum === 'gorseller') return model.findByPk(kayit.id, secenek);
    return kayit;
  });
}

// Yönetim kaydını ve bağlı verilerini siler.
export async function sil(bolum, kayitId, yapanId) {
  const id = kimlik(kayitId);
  const { model } = bolumler[bolum];
  if (bolum === 'kullanici' && id === yapanId) throw uygulamaHatasi(409, 'Kendi hesabınızı silemezsiniz.');
  await veritabani.transaction(async islem => {
    if (bolum === 'kullanici') await yoneticiyiDogrula(yapanId, islem);
    const secenek = { transaction: islem };
    const kayit = await model.findByPk(id, { ...secenek, lock: islem.LOCK.UPDATE });
    if (!kayit) throw uygulamaHatasi(404, bulunamadiMesaji(bolum));
    if (bolum === 'duraklar') {
      const baglantiFiltresi = { [Op.or]: [{ kaynak_durak_id: id }, { hedef_durak_id: id }] };
      const baglantilar = await UlasimBaglanti.findAll({ where: baglantiFiltresi, ...secenek, lock: islem.LOCK.UPDATE });
      if (baglantilar.length) {
        await Sefer.destroy({ where: { ulasim_baglanti_id: baglantilar.map(baglanti => baglanti.id) }, ...secenek });
        await UlasimBaglanti.destroy({ where: baglantiFiltresi, ...secenek });
      }
      await ZiyaretKurali.destroy({ where: { durak_id: id }, ...secenek });
      await Gorsel.destroy({ where: { durak_id: id }, ...secenek });
      // Durağı silmek, ona bağlı duyuruyu yanlışlıkla genel yayına dönüştürmemeli.
      await Duyuru.destroy({ where: { durak_id: id }, ...secenek });
    }
    if (bolum === 'kullanici') await Oturum.destroy({ where: { kullaniciId: id }, ...secenek });
    if (bolum === 'ulasim_araclari') await Sefer.destroy({ where: { ulasim_baglanti_id: id }, ...secenek });
    await kayit.destroy(secenek);
  });
}
