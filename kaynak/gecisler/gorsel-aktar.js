import { readFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { veritabani } from '../ayarlar/veritabani.js';
import { Durak, Gorsel } from '../modeller/modeller.js';
import { commonsGorselleriniGetir } from '../hizmetler/gorselHizmeti.js';
import { adresKisalt } from '../modules/kisa-adres.js';

try {
  const katalog = JSON.parse(await readFile(new URL('./commons-gorselleri.json', import.meta.url), 'utf8'));
  const seciliKimlikler = new Set(process.argv.slice(2));
  const duraklar = await Durak.findAll({ where: { aktarma_mi: false } });
  const tarih = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());
  const oncekiGorseller = await Gorsel.findAll({ attributes: ['durak_id', 'atif'] });
  const aktarilmisDosyalar = new Set();
  for (const gorsel of oncekiGorseller) {
    if (!gorsel.atif?.kaynak?.startsWith('https://commons.wikimedia.org/wiki/File:')) continue;
    const dosyaAdi = decodeURIComponent(new URL(gorsel.atif.kaynak).pathname.slice('/wiki/'.length)).replaceAll('_', ' ');
    aktarilmisDosyalar.add(gorsel.durak_id + '|' + dosyaAdi);
  }
  const hedefSayi = 4;
  const aktarilacaklar = [];
  const kayitsizlar = [];
  for (const durak of duraklar) {
    if (seciliKimlikler.size && !seciliKimlikler.has(durak.kimlik)) continue;
    const dosyalar = [...new Set(katalog[durak.kimlik] ?? [])];
    if (dosyalar.length < hedefSayi) kayitsizlar.push(durak.isim);
    // Commons aynı dosya için sonradan farklı boyutta bir adres döndürebilir.
    for (const [sira, dosya] of dosyalar.entries()) {
      if (!aktarilmisDosyalar.has(durak.id + '|' + dosya.replaceAll('_', ' '))) {
        aktarilacaklar.push({ durak, dosya, sira });
      }
    }
  }
  let eklenen = 0;
  for (let sira = 0; sira < aktarilacaklar.length; sira += 8) {
    const grup = aktarilacaklar.slice(sira, sira + 8);
    let bilgiler;
    try {
      bilgiler = await commonsGorselleriniGetir([...new Set(grup.map(kayit => kayit.dosya))]);
    } catch (hata) {
      console.error('Commons sorgusu durdu:', hata.response?.status ?? hata.message);
      process.exitCode = 1;
      break;
    }
    for (const { durak, dosya, sira: fotoSira } of grup) {
      const gorsel = bilgiler.get(dosya);
      if (!gorsel) {
        console.error('Görsel veya lisans doğrulanamadı:', durak.isim, dosya);
        process.exitCode = 1;
        continue;
      }
      const baslik = durak.isim + ' · Fotoğraf ' + (fotoSira + 1);
      // Tekrar aktarım, editörün yayından kaldırdığı görseli yeniden etkinleştirmez.
      const [, yeni] = await Gorsel.findOrCreate({
        where: { durak_id: durak.id, resim_url: gorsel.resim_url },
        defaults: { ...gorsel, baslik, alternatif_metin: durak.isim + ' görünümü',
          slug: adresKisalt(baslik), tarih, aktif_mi: true },
      });
      eklenen += Number(yeni);
    }
    if (sira + 8 < aktarilacaklar.length) await setTimeout(750);
  }
  console.log(eklenen + ' kaynaklı fotoğraf eklendi.');
  if (kayitsizlar.length) {
    console.log('Dört aday bulunmayan duraklar:', kayitsizlar.join(', '));
    process.exitCode = 1;
  }
} finally {
  await veritabani.close();
}
