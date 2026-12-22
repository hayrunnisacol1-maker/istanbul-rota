import { adresKisalt } from './kisa-adres.js';
import { sehirHatlariAdresi } from '../hizmetler/sehirHatlariHizmeti.js';

// Metro İstanbul hat sayfasının adresini üretir.
const metroAdresi = hat => 'https://www.metro.istanbul/Hatlarimiz/HatDetay?hat=' + hat;

// İşletmecinin durak sırası, rota motorundaki kısa bağlantılardan ayrı tutulur.
const katalog = [
  { ad: 'Marmaray', tur: 'Banliyö treni', guzergah: 'Halkalı – Gebze', eslesmeler: ['Marmaray'],
    kaynak: 'https://www.tcddtasimacilik.gov.tr/marmaray/tr/neredennereye',
    duraklar: 'Halkalı|Mustafa Kemal|Küçükçekmece|Florya|Florya Akvaryum|Yeşilköy|Yeşilyurt|Ataköy|Bakırköy|Yenimahalle|Zeytinburnu|Kazlıçeşme|Yenikapı|Sirkeci|Üsküdar|Ayrılık Çeşmesi|Söğütlüçeşme|Feneryolu|Göztepe|Erenköy|Suadiye|Bostancı|Küçükyalı|İdealtepe|Süreyya Plajı|Maltepe|Cevizli|Atalar|Başak|Kartal|Yunus|Pendik|Kaynarca|Tersane|Güzelyalı|Aydıntepe|İçmeler|Tuzla|Çayırova|Fatih|Osmangazi|Darıca|Gebze'.split('|') },
  { ad: 'T1 Tramvayı', tur: 'Tramvay', guzergah: 'Kabataş – Bağcılar', eslesmeler: ['T1 tramvayı'], kaynak: metroAdresi('T1'),
    duraklar: 'Kabataş|Fındıklı-Mimar Sinan Ü.|Tophane|Karaköy|Eminönü|Sirkeci|Gülhane|Sultanahmet|Çemberlitaş|Beyazıt-Kapalıçarşı|Laleli-İstanbul Ü.|Aksaray|Yusufpaşa|Haseki|Fındıkzade|Çapa-Şehremini|Pazartekke|Topkapı|Cevizlibağ-AÖY|Merkezefendi|Seyitnizam-Akşemsettin|Mithatpaşa|Zeytinburnu|Mehmet Akif|Merter Tekstil Merkezi|Güngören|Akıncılar|Soğanlı|Yavuzselim|Güneştepe|Bağcılar'.split('|') },
  { ad: 'T3 Tramvayı', tur: 'Tramvay', guzergah: 'Kadıköy – Moda ring hattı', eslesmeler: ['T3 tramvayı'], kaynak: metroAdresi('T3'),
    duyuru: 'https://www.metro.istanbul/MetroIstanbulBuzPateni2024/duyuru/detay/t3-kadikoy-moda-tramvay-hattinda-sefer-duzenlemesi-250926',
    duraklar: 'Kadıköy İDO|İskele Camii|Çarşı|Altıyol|Bahariye|Kilise|Moda İlkokulu|Moda|Rızapaşa|Mühürdar|Damga Sokak'.split('|') },
  { ad: 'T5 Tramvayı', tur: 'Tramvay', guzergah: 'Eminönü – Alibeyköy Cep Otogarı', eslesmeler: ['T5 tramvayı'], kaynak: metroAdresi('T5'),
    duraklar: 'Eminönü|Küçükpazar|Cibali|Fener|Balat|Ayvansaray|Feshane|Eyüpsultan Teleferik|Eyüpsultan Devlet Hastanesi|Silahtarağa Mahallesi|Üniversite|Alibeyköy Merkez|Alibeyköy Metro|Alibeyköy Cep Otogarı'.split('|') },
  { ad: 'F2 Tarihî Tünel', tur: 'Füniküler', guzergah: 'Karaköy – Beyoğlu', eslesmeler: ['F2 Tarihî Tünel'],
    kaynak: 'https://www.metro.istanbul/Content/assets/uploaded/%C4%B0stanbul%20Rayl%C4%B1%20Sistemler%20Haritas%C4%B1.pdf',
    duraklar: ['Karaköy', 'Beyoğlu'] },
  { ad: 'Kadıköy – Karaköy – Eminönü', tur: 'Vapur', eslesmeler: ['Kadıköy–Karaköy vapuru', 'Kadıköy–Eminönü vapuru'],
    kaynak: sehirHatlariAdresi, duraklar: ['Kadıköy', 'Karaköy', 'Eminönü'], sehirHatlari: true },
  { ad: 'Üsküdar – Karaköy – Eminönü', tur: 'Vapur', eslesmeler: ['Üsküdar–Eminönü vapuru'],
    kaynak: 'https://sehirhatlari.istanbul/tr/seferler/ic-hatlar/istanbul-ici-hatlar/kadikoy-uskudar-164',
    duraklar: ['Üsküdar', 'Karaköy', 'Eminönü'] },
  { ad: 'Salacak – Kız Kulesi', tur: 'Tekne', eslesmeler: ['Salacak–Kız Kulesi teknesi'],
    kaynak: 'https://kizkulesi.gov.tr/ziyaret', duraklar: ['Salacak', 'Kız Kulesi'] },
  { ad: 'Karaköy – Kız Kulesi', tur: 'Tekne', eslesmeler: ['Karaköy–Kız Kulesi teknesi'],
    kaynak: 'https://kizkulesi.gov.tr/ziyaret', duraklar: ['Karaköy', 'Kız Kulesi'] },
];

// Ulaşım hattının eşleştirme anahtarını üretir.
const hatAnahtari = ad => adresKisalt(ad.replace(/ ve yürüyüş$/iu, ''));
const hatDizini = new Map(katalog.flatMap(hat => hat.eslesmeler.map(ad => [hatAnahtari(ad), hat])));

// Bağlantıları hatlara göre gruplar ve filtreler.
export function ulasimHatlariniGrupla(baglantilar, { tur, baslangic, hedef }) {
  const gruplanan = new Map(katalog.map(hat => [hat.ad, { ...hat, baglantilar: [] }]));
  for (const baglanti of baglantilar) {
    const ad = hatDizini.get(hatAnahtari(baglanti.ulasim_turu))?.ad ?? baglanti.ulasim_turu.replace(/ ve yürüyüş$/iu, '');
    if (!gruplanan.has(ad)) gruplanan.set(ad, { ad, duraklar: [], baglantilar: [] });
    gruplanan.get(ad).baglantilar.push(baglanti);
  }

  // Arama metnini aday adlarla karşılaştırır.
  const eslesir = (adaylar, arama) => !arama || adaylar.some(ad => ad && adresKisalt(ad).includes(adresKisalt(arama)));
  // Filtreler istasyon listesini budamaz. Bir istasyondan arandığında bütün hat açılabilir.
  return [...gruplanan.values()].filter(hat =>
    eslesir([hat.ad, hat.tur, hat.guzergah, ...(hat.eslesmeler ?? [])], tur) &&
    eslesir([...hat.duraklar, ...hat.baglantilar.map(b => b.kaynakDurak.isim)], baslangic) &&
    eslesir([...hat.duraklar, ...hat.baglantilar.map(b => b.hedefDurak.isim)], hedef));
}
