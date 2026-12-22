import { readFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { sunucuAyarlari, veritabaniAdi, veritabani } from './kaynak/ayarlar/veritabani.js';
import { Durak, UlasimBaglanti, Sefer, ZiyaretKurali, Duyuru, Gorsel, Rol } from './kaynak/modeller/modeller.js';
import { adresKisalt } from './kaynak/modules/kisa-adres.js';
import { metinDogrula, saatGecerliMi, tarihGecerliMi } from './kaynak/modules/veri-dogrulama.js';

// Eski katalog, yalnızca bu tek seferlik aktarım dosyası tarafından okunur.
const veriYolu = new URL('./kaynak/gecisler/baslangic/faz1-aktarim.json', import.meta.url);
const { istanbulDuraklari, aktarmaNoktalari, ulasimBaglantilari, tarifeliBaglantilar, duyurular, gorseller } =
  JSON.parse(await readFile(veriYolu, 'utf8'));
const noktalar = [
  ...istanbulDuraklari.map(nokta => ({ ...nokta, aktarma_mi: false })),
  ...aktarmaNoktalari.map(nokta => ({ ...nokta, aktarma_mi: true, tur: 'aktarma' })),
];
const baglantilar = [...ulasimBaglantilari, ...tarifeliBaglantilar];

// Başlangıç aktarım verilerinin biçimini doğrular.
function verileriDogrula() {
  const kimlikler = new Set();
  const adresler = new Set();
  for (const nokta of noktalar) {
    for (const alan of ['kimlik', 'ad', 'tur']) metinDogrula(nokta[alan], alan);
    const adres = adresKisalt(nokta.ad);
    if (!adres || adresler.has(adres) || kimlikler.has(nokta.kimlik)) throw new Error(`Yinelenen durak: ${nokta.kimlik}`);
    adresler.add(adres);
    kimlikler.add(nokta.kimlik);
    if (!Number.isFinite(nokta.enlem) || Math.abs(nokta.enlem) > 90 ||
        !Number.isFinite(nokta.boylam) || Math.abs(nokta.boylam) > 180) throw new Error(`Geçersiz konum: ${nokta.kimlik}`);
    if (nokta.kapaliGunler?.some(gun => !Number.isInteger(gun) || gun < 0 || gun > 6)) throw new Error(`Geçersiz gün: ${nokta.kimlik}`);
    for (const tarih of [...nokta.kapaliTarihler ?? [], ...nokta.acikTarihler ?? []]) {
      if (!tarihGecerliMi('2000-' + tarih)) throw new Error(`Geçersiz yıllık tarih: ${tarih}`);
    }
    for (const [acilis, kapanis, sonGiris] of Object.values(nokta.saatler ?? {})) {
      if (!saatGecerliMi(acilis) || !saatGecerliMi(kapanis) || acilis >= kapanis ||
          (sonGiris !== undefined && (!saatGecerliMi(sonGiris) || sonGiris < acilis || sonGiris > kapanis))) {
        throw new Error(`Geçersiz ziyaret aralığı: ${nokta.kimlik}`);
      }
    }
    for (const saat of [nokta.giseAcilisi, nokta.giseKapanisi]) {
      if (saat !== undefined && !saatGecerliMi(saat)) throw new Error(`Geçersiz gişe saati: ${nokta.kimlik}`);
    }
    if (nokta.giseAcilisi && nokta.giseKapanisi && nokta.giseAcilisi >= nokta.giseKapanisi) {
      throw new Error(`Geçersiz gişe aralığı: ${nokta.kimlik}`);
    }
  }
  for (const baglanti of baglantilar) {
    metinDogrula(baglanti.arac, 'ulaşım türü');
    if (!kimlikler.has(baglanti.baslangic) || !kimlikler.has(baglanti.hedef) || baglanti.baslangic === baglanti.hedef) {
      throw new Error(`Geçersiz bağlantı: ${baglanti.arac}`);
    }
    if (!baglanti.seferler && (!Number.isInteger(baglanti.dakika) || baglanti.dakika < 1)) throw new Error('Geçersiz bağlantı süresi.');
    for (const [kalkis, varis] of baglanti.seferler ?? []) {
      if (!saatGecerliMi(kalkis) || !saatGecerliMi(varis) || varis <= kalkis) throw new Error(`Geçersiz örnek sefer: ${baglanti.arac}`);
    }
  }
  for (const duyuru of duyurular) {
    metinDogrula(duyuru.baslik, 'duyuru başlığı');
    metinDogrula(duyuru.icerik, 'duyuru içeriği');
    if (!adresKisalt(duyuru.baslik) || !tarihGecerliMi(duyuru.tarih) || typeof duyuru.aktif_mi !== 'boolean') throw new Error('Geçersiz duyuru.');
  }
  for (const gorsel of gorseller) {
    for (const alan of ['resim_url', 'baslik', 'alternatif_metin']) metinDogrula(gorsel[alan], alan);
    if (!kimlikler.has(gorsel.durak_kimligi)) throw new Error('Görselin durağı bulunamadı.');
  }
}

// Başlangıç kataloğunu veritabanına aktarır.
async function aktar(islem) {
  const secenek = { transaction: islem };
  const duraklar = new Map();
  for (const nokta of noktalar) {
    await Durak.upsert({
      kimlik: nokta.kimlik, isim: nokta.ad, slug: adresKisalt(nokta.ad),
      konum: { enlem: nokta.enlem, boylam: nokta.boylam }, enlem: nokta.enlem, boylam: nokta.boylam,
      aciklama: nokta.not ?? null, kategorisi: nokta.tur, bolge: nokta.bolge ?? null,
      kaynak: nokta.kaynak ?? null, aktarma_mi: nokta.aktarma_mi,
    }, secenek);
    const durak = await Durak.findOne({ ...secenek, where: { kimlik: nokta.kimlik } });
    duraklar.set(nokta.kimlik, durak.id);
    if (nokta.aktarma_mi) continue;
    await ZiyaretKurali.upsert({
      durak_id: durak.id, saatler: nokta.saatler ?? null, son_giris: nokta.saatler?.normal?.[2] ?? null,
      gise_acilisi: nokta.giseAcilisi ?? null, gise_kapanisi: nokta.giseKapanisi ?? null,
      kapali_gunler: nokta.kapaliGunler ?? [], kapali_tarihler: nokta.kapaliTarihler ?? [],
      acik_tarihler: nokta.acikTarihler ?? [],
    }, secenek);
  }

  for (const baglanti of baglantilar) {
    const anahtar = [baglanti.baslangic, baglanti.hedef, baglanti.arac].join('|');
    await UlasimBaglanti.upsert({
      aktarim_anahtari: anahtar, kaynak_durak_id: duraklar.get(baglanti.baslangic),
      hedef_durak_id: duraklar.get(baglanti.hedef), ulasim_turu: baglanti.arac,
      suresi: baglanti.dakika ?? null, kaynak: baglanti.kaynak ?? null, tarifeli_mi: Boolean(baglanti.seferler),
    }, secenek);
    if (!baglanti.seferler?.length) continue;
    const kayit = await UlasimBaglanti.findOne({ ...secenek, where: { aktarim_anahtari: anahtar } });
    for (const [kalkis, varis] of baglanti.seferler) {
      await Sefer.upsert({ aktarim_anahtari: anahtar + '|' + kalkis, ulasim_baglanti_id: kayit.id, kalkis, varis }, secenek);
    }
  }

  for (const ad of ['admin', 'editor', 'visitor']) await Rol.upsert({ adi: ad }, secenek);
  for (const duyuru of duyurular) await Duyuru.upsert({ ...duyuru, slug: adresKisalt(duyuru.baslik) }, secenek);
  for (const gorsel of gorseller) {
    const { durak_kimligi, ...alanlar } = gorsel;
    await Gorsel.upsert({ ...alanlar, durak_id: duraklar.get(durak_kimligi) }, secenek);
  }

  // Gerçek MySQL kayıtları doğrulanmadan işlem kalıcı hâle gelmez.
  const [kayitlar] = await veritabani.query('SELECT * FROM durak', secenek);
  const kayitDizini = new Map(kayitlar.map(kayit => [kayit.kimlik, kayit]));
  for (const nokta of noktalar) {
    const kayit = kayitDizini.get(nokta.kimlik);
    if (kayit?.isim !== nokta.ad || kayit?.slug !== adresKisalt(nokta.ad) || kayit?.enlem !== nokta.enlem || kayit?.boylam !== nokta.boylam) {
      throw new Error(`MySQL durak doğrulaması başarısız: ${nokta.kimlik}`);
    }
  }
  const [baglantiSayisi, seferSayisi, kuralSayisi] = await Promise.all([
    UlasimBaglanti.count(secenek), Sefer.count(secenek), ZiyaretKurali.count(secenek),
  ]);
  const beklenenSefer = tarifeliBaglantilar.reduce((toplam, baglanti) => toplam + baglanti.seferler.length, 0);
  if (baglantiSayisi < baglantilar.length || seferSayisi < beklenenSefer || kuralSayisi < istanbulDuraklari.length) {
    throw new Error('MySQL aktarım sayıları beklenenin altında.');
  }
  return { ziyaretNoktasi: istanbulDuraklari.length, aktarmaNoktasi: aktarmaNoktalari.length, baglantiSayisi, seferSayisi, kuralSayisi };
}

try {
  verileriDogrula();
  console.log('Aktarım verileri doğrulandı.');
  const sunucu = await mysql.createConnection(sunucuAyarlari);
  try {
    await sunucu.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4', [veritabaniAdi]);
  } finally {
    await sunucu.end();
  }
  // İlk şemayı kurar. Mevcut tabloları değiştirmez veya silmez.
  await veritabani.sync();
  const sonuc = await veritabani.transaction(aktar);
  console.log('MySQL aktarımı ve SELECT doğrulaması tamamlandı.', sonuc);
} catch (hata) {
  console.log('Veri aktarımı başarısız:', hata.message);
  process.exitCode = 1;
} finally {
  await veritabani.close();
}
