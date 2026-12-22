import { promisify } from 'node:util';
import { veritabani } from '../ayarlar/veritabani.js';
import { Oturum } from '../modeller/modeller.js';
import { ZiyaretciSayaci } from '../modeller/ZiyaretciSayaci.js';
import { oturumSuresi } from './oturum-deposu.js';

const tarihBicimi = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });

// Sayfa görüntüleme sayacını artırır.
function goruntulemeyiSay(sayfa, tekil, islem) {
  return veritabani.query(
    'INSERT INTO goruntuleme (sayfa, tarih, sayi, tekil_sayi) VALUES (?, UTC_TIMESTAMP(), 1, ?) ' +
    'ON DUPLICATE KEY UPDATE sayi = sayi + 1, tekil_sayi = tekil_sayi + ?',
    { replacements: [sayfa, tekil, tekil], transaction: islem },
  );
}

// Oturumun ilk ziyaretini ve görüntülemeyi kaydeder.
async function ziyaretiSay(istek) {
  const sayfa = istek.path;
  if (istek.session.ziyaretSayildi) return goruntulemeyiSay(sayfa, 0);
  if (!istek.session.ipAdresi) istek.session.ipAdresi = istek.ip;
  await promisify(istek.session.save.bind(istek.session))();

  // Bir oturumun ilk sayfası tekil ziyarettir. Her başarılı HTML GET görüntüleme sayısına girer.
  await veritabani.transaction(async islem => {
    const [degisen] = await Oturum.update({ ziyaret_sayildi: true },
      { where: { oturum_anahtari: istek.sessionID, ziyaret_sayildi: false }, transaction: islem });
    if (degisen === 1) {
      await veritabani.query(
        'INSERT INTO ziyaretci_sayaci (tarih, sayi) VALUES (?, 1) ON DUPLICATE KEY UPDATE sayi = sayi + 1',
        { replacements: [tarihBicimi.format(new Date())], transaction: islem },
      );
    }
    await goruntulemeyiSay(sayfa, degisen, islem);
  });
  istek.session.ziyaretSayildi = true;
}

const sayilanGorunumler = new Set(['ana-sayfa', 'rota', 'durak/durak', 'durak/galeri', 'duyuru', 'site-haritasi',
  'yonetim/ana-sayfa', 'yonetim/duraklar', 'yonetim/duyurular', 'yonetim/gorseller', 'yonetim/kullanici', 'yonetim/yorumlar', 'yonetim/istatistikler', 'yonetim/ulasim_araclari', 'yonetim/giris', 'giris', 'kayit-ol', 'akis']);

// Başarılı sayfa görüntülemelerini kaydeder.
export function sayfaSayaci(istek, yanit, sonraki) {
  const render = yanit.render.bind(yanit);
  // Yönlendirme, dosya, API ve hata yanıtları ziyaret oluşturmaz.
  // Görünüm gönderilirken sayaç kaydını araya ekler.
  yanit.render = (gorunum, veri, geriBildirim) => {
    if (istek.method !== 'GET' || yanit.statusCode !== 200 || !sayilanGorunumler.has(gorunum)) {
      return render(gorunum, veri, geriBildirim);
    }
    return render(gorunum, veri, async (hata, html) => {
      if (hata) return sonraki(hata);
      try {
        await ziyaretiSay(istek);
        if (geriBildirim) return geriBildirim(null, html);
        yanit.set('Cache-Control', 'private, no-store').send(html);
      } catch (sayacHatasi) { sonraki(sayacHatasi); }
    });
  };
  sonraki();
}

// Toplam ve son beş dakikalık sayaçları getirir.
export async function ziyaretSayilari() {
  const [toplam, [sayilar], [sonSayilar]] = await Promise.all([
    ZiyaretciSayaci.sum('sayi'),
    veritabani.query('SELECT COALESCE(SUM(sayi), 0) AS sayi FROM goruntuleme'),
    veritabani.query('SELECT COALESCE(SUM(sayi), 0) AS sayi, COALESCE(SUM(tekil_sayi), 0) AS tekil ' +
      'FROM goruntuleme WHERE tarih > UTC_TIMESTAMP() - INTERVAL 5 MINUTE'),
  ]);
  return { toplam: Number(toplam ?? 0),
    goruntuleme_toplam: Number(sayilar[0].sayi),
    son_5_dakika: Number(sonSayilar[0].tekil), son_5_dakika_goruntuleme: Number(sonSayilar[0].sayi) };
}

// Ziyaret ve görüntüleme sayaçlarını sunar.
export async function toplamZiyaret(_istek, yanit) {
  yanit.set('Cache-Control', 'no-store').json(await ziyaretSayilari());
}

// Etkin oturum sayısını hesaplar.
export async function cevrimiciSayisi() {
  // Giriş yapan bir kişi birden çok tarayıcıda bir kez, anonim ziyaretçi oturum başına sayılır.
  const [sonuclar] = await veritabani.query(
    'SELECT COUNT(DISTINCT kullanici_id) + COUNT(CASE WHEN kullanici_id IS NULL THEN 1 END) AS sayi ' +
    'FROM oturum WHERE son_etkinlik > UTC_TIMESTAMP() - INTERVAL ? SECOND AND bitis_zamani > UTC_TIMESTAMP()',
    { replacements: [oturumSuresi / 1000] },
  );
  return Number(sonuclar[0].sayi);
}

// Çevrimiçi kullanıcı sayısını JSON olarak gönderir.
export async function cevrimiciKullanicilar(_istek, yanit) {
  yanit.set('Cache-Control', 'no-store').json({ sayi: await cevrimiciSayisi() });
}
