import { createHash } from 'node:crypto';
import { veritabani } from '../ayarlar/veritabani.js';
import { Durak, Sefer, UlasimBaglanti } from '../modeller/modeller.js';
import { uygulamaHatasi } from './yonetim.js';
import { saatMetni } from './rota-hizmeti.js';
import { saatGecerliMi, tarihGecerliMi } from './veri-dogrulama.js';

const gunAdlari = ['pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi', 'pazar'];
// Tarihi haftanın gün numarasına çevirir.
export const hizmetGunu = tarih => new Date(tarih + 'T12:00:00Z').getUTCDay() || 7;

// Boş bırakılamayan metni doğrular.
function zorunluMetin(deger, ad) {
  if (deger == null || (typeof deger === 'string' && !deger.trim())) throw uygulamaHatasi(400, ad + ' boş olamaz');
  if (typeof deger !== 'string') throw uygulamaHatasi(400, ad + ' geçersiz.');
  return deger.trim();
}

// Kayıt kimliğini doğrulayıp sayıya çevirir.
function kimlik(deger) {
  if (!['number', 'string'].includes(typeof deger) || !/^[1-9]\d{0,9}$/.test(String(deger)) || Number(deger) > 4294967295) {
    throw uygulamaHatasi(400, 'Durak veya sefer kimliği geçersiz.');
  }
  return Number(deger);
}

// Türkçe gün adlarını diğer rota ve sefer sorgularının kullandığı ISO 1–7 biçimine çeviririz.
// Hizmet günlerini sayısal sıraya çevirir.
function gunleriCoz(deger) {
  const liste = zorunluMetin(deger, 'Hizmet günü').split(',').map(gun => {
    gun = gun.trim().toLocaleLowerCase('tr');
    return /^[1-7]$/.test(gun) ? Number(gun) : gunAdlari.indexOf(gun) + 1;
  });
  if (liste.includes(0)) throw uygulamaHatasi(400, 'Hizmet günü geçersiz.');
  return [...new Set(liste)].sort((a, b) => a - b);
}

// Sefer girdisini doğrulayıp düzenler.
function dogrula(girdi) {
  const kalkis = zorunluMetin(girdi.kalkis, 'Kalkış');
  const varis = zorunluMetin(girdi.varis, 'Varış');
  const sefer_tarihi = zorunluMetin(girdi.sefer_tarihi, 'Sefer tarihi');
  const gunler = gunleriCoz(girdi.hizmet_gunu);
  const ulasim_turu = zorunluMetin(girdi.ulasim_turu, 'Ulaşım türü');
  const kaynak_durak_id = kimlik(girdi.kaynak_durak_id);
  const hedef_durak_id = kimlik(girdi.hedef_durak_id);
  if (!saatGecerliMi(kalkis) || !saatGecerliMi(varis) || kalkis === varis) throw uygulamaHatasi(400, 'Kalkış ve varış saatleri geçersiz.');
  if (!tarihGecerliMi(sefer_tarihi) || !gunler.includes(hizmetGunu(sefer_tarihi))) {
    throw uygulamaHatasi(400, 'Sefer tarihi hizmet günlerinden biri olmalı.');
  }
  if (ulasim_turu.length > 100 || kaynak_durak_id === hedef_durak_id) throw uygulamaHatasi(400, 'Ulaşım türü veya durak çifti geçersiz.');
  return { kalkis, varis, sefer_tarihi, hizmet_gunu: gunler.join(','), ulasim_turu, kaynak_durak_id, hedef_durak_id };
}

// Sefer kaydını API biçimine dönüştürür.
export function seferVerisi(sefer, baglanti = sefer.UlasimBaglanti) {
  const { aktarim_anahtari, UlasimBaglanti: _baglanti, ...alanlar } = sefer.toJSON();
  return { ...alanlar, kalkis: saatMetni(sefer.kalkis), varis: saatMetni(sefer.varis),
    kaynak_durak_id: baglanti?.kaynak_durak_id, hedef_durak_id: baglanti?.hedef_durak_id,
    ulasim_turu: baglanti?.ulasim_turu, kaynak: baglanti?.kaynak ?? null,
    saglayici: aktarim_anahtari.startsWith('sehir-hatlari:') ? 'Şehir Hatları' :
      aktarim_anahtari.startsWith('manuel:') ? 'Elle girilen sefer' : 'Başlangıç kataloğu' };
}

// Seferi kalmayan elle eklenmiş hattı kaldırır.
async function bossaKaldir(id, islem) {
  const secenek = { transaction: islem };
  const baglanti = await UlasimBaglanti.findByPk(id, { ...secenek, lock: islem.LOCK.UPDATE });
  if (baglanti?.aktarim_anahtari.startsWith('manuel-hat:') &&
      !await Sefer.count({ where: { ulasim_baglanti_id: id }, ...secenek })) await baglanti.destroy(secenek);
}

// Seferi doğrulayıp ekler veya günceller.
export async function seferKaydet(girdi, id) {
  return veritabani.transaction(async islem => {
    const secenek = { transaction: islem };
    const sefer = id ? await Sefer.findByPk(kimlik(id), { ...secenek, lock: islem.LOCK.UPDATE }) : null;
    if (id && !sefer) throw uygulamaHatasi(404, 'Sefer bulunamadı.');
    const onceki = sefer ? await UlasimBaglanti.findByPk(sefer.ulasim_baglanti_id, secenek) : null;
    const veri = dogrula(sefer ? { ...seferVerisi(sefer, onceki), ...girdi } : girdi);
    const { kaynak_durak_id, hedef_durak_id, ulasim_turu, ...alanlar } = veri;
    if (await Durak.count({ where: { id: [kaynak_durak_id, hedef_durak_id] }, ...secenek }) !== 2) {
      throw uygulamaHatasi(404, 'Durak bulunamadı.');
    }
    const imza = [kaynak_durak_id, hedef_durak_id, ulasim_turu.toLocaleLowerCase('tr')].join('|');
    const [baglanti] = await UlasimBaglanti.findOrCreate({ where: { aktarim_anahtari: 'manuel-hat:' + imza },
      defaults: { kaynak_durak_id, hedef_durak_id, ulasim_turu, tarifeli_mi: true }, ...secenek });
    const ozet = createHash('sha256').update([imza, alanlar.sefer_tarihi, alanlar.kalkis].join('|')).digest('hex');
    const kayit = { ...alanlar, ulasim_baglanti_id: baglanti.id, aktarim_anahtari: 'manuel:' + ozet };
    if (!sefer) return seferVerisi(await Sefer.create(kayit, secenek), baglanti);
    await sefer.update(kayit, secenek);
    if (onceki.id !== baglanti.id) await bossaKaldir(onceki.id, islem);
    return seferVerisi(sefer, baglanti);
  });
}

// Seferi siler ve boş kalan elle eklenmiş hattı temizler.
export async function seferSil(id) {
  await veritabani.transaction(async islem => {
    const sefer = await Sefer.findByPk(kimlik(id), { transaction: islem, lock: islem.LOCK.UPDATE });
    if (!sefer) throw uygulamaHatasi(404, 'Sefer bulunamadı.');
    const baglantiId = sefer.ulasim_baglanti_id;
    await sefer.destroy({ transaction: islem });
    await bossaKaldir(baglantiId, islem);
  });
}
