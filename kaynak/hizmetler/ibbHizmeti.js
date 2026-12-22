import axios from 'axios';
import excelOku from 'read-excel-file/node';
import { adresKisalt } from '../modules/kisa-adres.js';

const portal = 'https://data.ibb.gov.tr';
export const muzeKaynagi = portal + '/dataset/ibb-muzeleri-lokasyon-calisma-gun-ve-saatleri';
export const ulasimKaynagi = portal + '/dataset/rayli-sistem-istasyon-noktalari-verisi';
const muzeDosyasi = portal + '/dataset/408fb794-90e8-4672-94d1-54b9e1510c10/resource/016346da-e85d-4eda-b689-d6c4b6ad7fee/download/ibb-muzeleri-lokasyon-calma-gun-ve-saatleri_2025.xlsx';
const ulasimDosyasi = portal + '/dataset/04ec9805-2483-46c7-914f-30c50857a846/resource/3dc8203f-3613-48a8-85e9-24fffb7821ad/download/rayli_sistem_istasyon_poi_verisi.geojson';
// Metin değerini temizler veya doğrular.
const metin = deger => typeof deger === 'string' ? deger.trim() : '';
// HTTP durumlu uygulama hatası oluşturur.
const hata = (durum, mesaj) => Object.assign(new Error(mesaj), { durum });

// Uzak veri yüklemesini geçici olarak önbellekler.
function onbellekliVeri(yukle) {
  let kayit;
  return () => {
    if (kayit && kayit.son > Date.now()) return kayit.sonuc;
    // Paralel HTTP istekleri tek kaynak çağrısını paylaşır. Başarısız yanıt önbelleğe alınmaz.
    kayit = { son: Date.now() + 15 * 60 * 1000,
      sonuc: Promise.resolve().then(yukle).catch(() => {
        kayit = undefined;
        throw hata(502, 'İBB Açık Veri kaynağı şu anda okunamadı.');
      }) };
    return kayit.sonuc;
  };
}

const istekAyarlari = { timeout: 9000, maxRedirects: 0, maxContentLength: 2 * 1024 * 1024 };

// İBB ziyaret noktası tablosunu indirip düzenler.
export const ibbTurizmVerisi = onbellekliVeri(async () => {
  const { data: veri } = await axios.get(muzeDosyasi, { ...istekAyarlari, responseType: 'arraybuffer' });
  const [{ data: [basliklar, ...satirlar] }] = await excelOku(Buffer.from(veri));
  const sutunlar = new Map(basliklar.map((deger, sira) => [adresKisalt(metin(deger)), sira]));
  if (!sutunlar.has('muze-adi') || !sutunlar.has('ilce-adi') || !sutunlar.has('adres')) {
    throw new Error('Müze dosyası sütunları değişmiş.');
  }
  return satirlar.flatMap(satir => {
    // Tablo satırının ilgili sütununu okur.
    const oku = alan => metin(satir[sutunlar.get(alan)]);
    const isim = oku('muze-adi');
    if (!isim) return [];
    const ilce = oku('ilce-adi');
    const adres = oku('adres');
    return [{ isim, ilce, adres, konum: null, kategorisi: /galeri|sanat/i.test(isim) ? 'kultur-sanat' : 'muze',
      aciklama: adres || [isim, ilce, 'İstanbul'].filter(Boolean).join(', '),
      calisma_gunleri: oku('calisma-gunleri') || null, calisma_saatleri: oku('calisma-saatleri') || null,
      kaynak: muzeKaynagi }];
  });
});

// İBB ulaşım noktalarını indirip düzenler.
export const ibbUlasimVerisi = onbellekliVeri(async () => {
  const { data: veri } = await axios.get(ulasimDosyasi, istekAyarlari);
  if (!Array.isArray(veri?.features)) throw new Error('İstasyon verisi GeoJSON biçiminde değil.');
  return veri.features.flatMap(nokta => {
    const konum = nokta.geometry?.coordinates;
    if (nokta.geometry?.type !== 'Point' || !Array.isArray(konum) || konum.length < 2) return [];
    const [boylam, enlem] = konum;
    const bilgi = nokta.properties;
    const isim = metin(bilgi?.ISTASYON);
    if (!isim || !Number.isFinite(enlem) || !Number.isFinite(boylam) ||
        enlem < 40.78 || enlem > 41.62 || boylam < 27.95 || boylam > 30.02) return [];
    // Proje aşaması yayımlandığı gibi korunur. Planlanan istasyonlar açık hat gibi gösterilmez.
    return [{ isim, konum: [enlem, boylam], hat: metin(bilgi.PROJE_ADI), hat_turu: metin(bilgi.HAT_TURU),
      proje_asamasi: metin(bilgi.PROJE_ASAMA), kaynak: ulasimKaynagi }];
  });
});
