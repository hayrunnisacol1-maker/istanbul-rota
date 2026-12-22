import { Durak, Sefer, UlasimBaglanti } from '../modeller/modeller.js';

// Veritabanı saatini kısa biçimde gösterir.
export function saatMetni(saat) {
  return saat?.slice(0, 5) ?? undefined;
}

// Ziyaret kuralını istemci biçimine dönüştürür.
export function kuralVerisi(kural) {
  if (!kural) return {};
  return {
    saatler: kural.saatler ?? undefined,
    sonGiris: saatMetni(kural.son_giris),
    giseAcilisi: saatMetni(kural.gise_acilisi),
    giseKapanisi: saatMetni(kural.gise_kapanisi),
    kapaliGunler: kural.kapali_gunler ?? [],
    hizmetGunu: kural.hizmet_gunu ?? undefined,
    kapaliTarihler: kural.kapali_tarihler ?? [],
    acikTarihler: kural.acik_tarihler ?? [],
    kapanisTarihi: kural.kapanis_tarihi ?? undefined,
  };
}

// Veritabanı alanlarını harita ve rota planlayıcısının mevcut sözleşmesine dönüştürür.
// Durak kaydını istemci biçimine dönüştürür.
export function durakVerisi(durak) {
  return {
    id: durak.id, kimlik: durak.kimlik, ad: durak.isim, isim: durak.isim, slug: durak.slug,
    konum: durak.konum, enlem: durak.enlem, boylam: durak.boylam, bolge: durak.bolge,
    tur: durak.kategorisi, kategorisi: durak.kategorisi, not: durak.aciklama,
    aciklama: durak.aciklama, veri_gecerlilik_tarihi: durak.veri_gecerlilik_tarihi ?? null, kaynak: durak.kaynak, ...kuralVerisi(durak.ziyaretKurali),
  };
}

// Durak kayıtlarını ziyaret kurallarıyla getirir.
export function duraklariListele(islem, filtre) {
  return Durak.findAll({ include: 'ziyaretKurali', where: filtre, order: [['id', 'ASC']], transaction: islem });
}

// Duraklarıyla birlikte bağlantıları getirir.
export function baglantilariListele(islem) {
  return UlasimBaglanti.findAll({
    include: ['kaynakDurak', 'hedefDurak', 'seferler'], transaction: islem,
    order: [['id', 'ASC'], [{ model: Sefer, as: 'seferler' }, 'kalkis', 'ASC']],
  });
}

// Ulaşım bağlantısını API biçimine dönüştürür.
export function baglantiVerisi(baglanti) {
  const sonuc = {
    id: baglanti.id, baslangic: baglanti.kaynakDurak.kimlik, hedef: baglanti.hedefDurak.kimlik,
    kaynak_durak_id: baglanti.kaynak_durak_id, hedef_durak_id: baglanti.hedef_durak_id,
    arac: baglanti.ulasim_turu, ulasim_turu: baglanti.ulasim_turu,
    dakika: baglanti.suresi, suresi: baglanti.suresi, kaynak: baglanti.kaynak,
    tarifeli_mi: baglanti.tarifeli_mi,
  };
  if (baglanti.tarifeli_mi) {
    sonuc.seferler = baglanti.seferler.map(sefer => [saatMetni(sefer.kalkis), saatMetni(sefer.varis)]);
  }
  return sonuc;
}
