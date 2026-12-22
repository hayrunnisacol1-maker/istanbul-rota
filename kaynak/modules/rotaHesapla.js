import { ziyaretSureHesapla } from './ziyaretSureHesapla.js';
import { ziyaretKuraliDogrulama } from './ziyaretKuraliDogrulama.js';
import { veritabani } from '../ayarlar/veritabani.js';
import { durakVerisi, duraklariListele, baglantilariListele, saatMetni } from './rota-hizmeti.js';
import { tarihGecerliMi, saatGecerliMi } from './veri-dogrulama.js';
import { dakikayaCevir, saatBicimle } from '../../genel/betikler/rota-hesabi.js';

const gunDakikasi = 1440;
const aktarmaPayi = 3;
// HTTP durumlu uygulama hatası oluşturur.
const hata = (durum, mesaj) => Object.assign(new Error(mesaj), { durum });

// Takvim tarihine gün ekler.
function gunEkle(tarih, gun) {
  const zaman = new Date(tarih + 'T00:00:00Z');
  zaman.setUTCDate(zaman.getUTCDate() + gun);
  return zaman.toISOString().slice(0, 10);
}

// Dakika değerini tarih ve saate dönüştürür.
function zamanVerisi(tarih, dakika) {
  return { tarih: gunEkle(tarih, Math.floor(dakika / gunDakikasi)), saat: saatBicimle(dakika % gunDakikasi) };
}

// Seferin verilen günde çalışıp çalışmadığını denetler.
function servisGunuGecerli(sefer, tarih) {
  if (sefer.sefer_tarihi && sefer.sefer_tarihi !== tarih) return false;
  if (!sefer.hizmet_gunu) return true;
  const gun = new Date(tarih + 'T12:00:00Z').getUTCDay() || 7;
  return String(sefer.hizmet_gunu).split(',').some(deger => Number(deger) === gun);
}

// Geçerli GeoJSON çizgisini ayıklar.
function cizgi(geometri) {
  const cizim = geometri?.type === 'Feature' ? geometri.geometry : geometri;
  if (cizim?.type !== 'LineString' || !Array.isArray(cizim.coordinates) || cizim.coordinates.length < 2) return null;
  const noktalar = cizim.coordinates;
  return noktalar.every(nokta => Array.isArray(nokta) && Number.isFinite(nokta[0]) && Number.isFinite(nokta[1]) &&
    Math.abs(nokta[0]) <= 180 && Math.abs(nokta[1]) <= 90) ? { type: 'LineString', coordinates: noktalar } : null;
}

// İki koordinat arasındaki mesafeyi hesaplar.
function uzaklikKm(ilk, son) {
  // Açıyı dereceden radyana dönüştürür.
  const radyan = derece => derece * Math.PI / 180;
  const enlem = radyan(son[1] - ilk[1]);
  const boylam = radyan(son[0] - ilk[0]);
  const oran = Math.sin(enlem / 2) ** 2 + Math.cos(radyan(ilk[1])) * Math.cos(radyan(son[1])) * Math.sin(boylam / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, oran)));
}

// Mesafeden tahmini yürüyüş süresi hesaplar.
function yuruyusDakikasi(noktalar) {
  const km = noktalar.slice(1).reduce((toplam, nokta, sira) => toplam + uzaklikKm(noktalar[sira], nokta), 0);
  return Math.max(1, Math.ceil(km * 60 / 5));
}

// Gezi noktası ile aynı adı taşımayan biniş ve iniş istasyonlarını hat bazında eşleştirir.
const hatDuraklari = new Map([
  ['T1 tramvayı', { yerebatan: 'Sultanahmet', 'eminonu-iskele': 'Eminönü',
    'zeytinburnu-merkez': 'Merkezefendi', beyazit: 'Beyazıt–Kapalıçarşı' }],
  ['T5 tramvayı', { kiyilar: 'Eminönü', balat: 'Balat' }],
  ['F2 Tarihî Tünel', { 'karakoy-iskele': 'Karaköy', istiklal: 'Beyoğlu' }],
  ['T3 tramvayı', { 'kadikoy-iskele': 'İskele Camii', moda: 'Moda Caddesi' }],
  ['Marmaray ve yürüyüş', { 'pendik-sahil': 'Pendik', 'kartal-sahil': 'Kartal',
    'maltepe-sahil': 'Maltepe', 'bostanci-sahil': 'Bostancı', 'kadikoy-carsi': 'Söğütlüçeşme' }],
]);
const iskeleler = new Map([
  ['eminonu-iskele', 'Eminönü İskelesi'], ['karakoy-iskele', 'Karaköy İskelesi'],
  ['kadikoy-iskele', 'Kadıköy İskelesi'], ['uskudar-iskele', 'Üsküdar İskelesi'],
  ['salacak-kiz-kulesi-iskele', 'Salacak Kız Kulesi İskelesi'], ['kiz-kulesi', 'Kız Kulesi İskelesi'],
]);

// Araç hattındaki istasyon adını bulur.
function aracDuragi(arac, nokta) {
  if (/(?:vapur|tekne)/i.test(arac)) return iskeleler.get(nokta.kimlik) ?? null;
  return hatDuraklari.get(arac)?.[nokta.kimlik] ?? null;
}

// Ulaşım bağlantılarından rota ağı kurar.
function agiKur(baglantilar, tarifeKullan) {
  const ag = new Map();
  // Yönlü ulaşım bağlantısına anahtar üretir.
  const yonAnahtari = (ilk, son, arac) => JSON.stringify([ilk.id, son.id, arac]);
  const tarifeliYonler = new Set(baglantilar.filter(kayit => kayit.tarifeli_mi && kayit.seferler.length)
    .map(kayit => yonAnahtari(kayit.kaynakDurak, kayit.hedefDurak, kayit.ulasim_turu)));

  // Bağlantıyı rota ağına ekler.
  function ekle(kayit, ters) {
    const ilk = ters ? kayit.hedefDurak : kayit.kaynakDurak;
    const son = ters ? kayit.kaynakDurak : kayit.hedefDurak;
    const arac = kayit.ulasim_turu;
    const tarifeli = Boolean(kayit.tarifeli_mi && kayit.seferler.length);
    if (tarifeli && !tarifeKullan) return;
    if (!tarifeli && tarifeKullan && tarifeliYonler.has(yonAnahtari(ilk, son, arac))) return;
    const veri = cizgi(kayit.geometri);
    const geometri = veri && ters ? { ...veri, coordinates: [...veri.coordinates].reverse() } : veri;
    const noktalar = geometri?.coordinates ?? [[ilk.boylam, ilk.enlem], [son.boylam, son.enlem]];
    const yuruyus = arac === 'Yürüyüş';
    const sure = yuruyus ? yuruyusDakikasi(noktalar) : kayit.suresi;
    if (!tarifeli && (!Number.isFinite(sure) || sure <= 0)) return;
    const kenar = { baslangic: ilk.id, hedef: son.id, arac,
      kaynak: kayit.kaynak,
      binisDuragi: aracDuragi(arac, ilk), inisDuragi: aracDuragi(arac, son),
      geometri, noktalar, yuruyus, sure, tarifeli, seferler: tarifeli ? kayit.seferler : [] };
    if (!ag.has(ilk.id)) ag.set(ilk.id, []);
    ag.get(ilk.id).push(kenar);
  }
  for (const kayit of baglantilar) {
    ekle(kayit, false);
    if (!kayit.tarifeli_mi) ekle(kayit, true);
  }
  return ag;
}

// Hazır olma saatine uyan seferi seçer.
function uygunSefer(kenar, tarih, hazir) {
  const gun = Math.floor(hazir / gunDakikasi);
  const imza = gunEkle(tarih, gun);
  const taban = gun * gunDakikasi;
  const adaylar = kenar.seferler.filter(sefer => servisGunuGecerli(sefer, imza)).map(sefer => {
    const kalkis = dakikayaCevir(saatMetni(sefer.kalkis));
    const varis = dakikayaCevir(saatMetni(sefer.varis));
    return { kalkis: taban + kalkis, varis: taban + varis + (varis < kalkis ? gunDakikasi : 0),
      sefer_tarihi: sefer.sefer_tarihi ?? null, hizmet_gunu: sefer.hizmet_gunu ?? null };
  });
  const sonSefer = adaylar.length ? Math.max(...adaylar.map(aday => aday.kalkis)) : null;
  const secilen = adaylar.filter(aday => aday.kalkis >= hazir)
    .sort((ilk, son) => ilk.varis - son.varis || ilk.kalkis - son.kalkis)[0];
  return { secilen, sonSefer };
}

// Aktarma payı önceki araca bağlı olduğu için arama durumu durak ve araç çiftiyle tanımlanır.
// Tarife ve aktarmalarla en erken varışı bulur.
function enErkenUlasim(ag, baslangic, hedef, dakika, tarih) {
  const ilk = { konum: baslangic, arac: null, varis: dakika, adimlar: [] };
  // Konum ve araç için arama anahtarı üretir.
  const anahtar = (konum, arac) => JSON.stringify([konum, arac]);
  const bekleyen = new Map([[anahtar(baslangic, null), ilk]]);
  const islenen = new Set();
  const atlananSeferler = new Map();

  while (bekleyen.size) {
    const [imza, plan] = [...bekleyen].reduce((iyi, aday) => aday[1].varis < iyi[1].varis ? aday : iyi);
    bekleyen.delete(imza);
    islenen.add(imza);
    if (plan.konum === hedef) return { plan, atlananSeferler: [] };
    for (const kenar of ag.get(plan.konum) ?? []) {
      const arac = kenar.yuruyus ? null : kenar.arac;
      const hedefAnahtari = anahtar(kenar.hedef, arac);
      if (islenen.has(hedefAnahtari)) continue;
      const aktarma = plan.arac && arac && plan.arac !== arac ? aktarmaPayi : 0;
      const hazir = plan.varis + aktarma;
      let kalkis = hazir, varis = hazir + kenar.sure, sonSefer = null;
      let sefer_tarihi = null, hizmet_gunu = null;
      if (kenar.tarifeli) {
        const sonuc = uygunSefer(kenar, tarih, hazir);
        sonSefer = sonuc.sonSefer;
        if (!sonuc.secilen) {
          atlananSeferler.set(JSON.stringify([kenar.baslangic, kenar.hedef, kenar.arac]), {
            baslangic: kenar.baslangic, hedef: kenar.hedef, arac: kenar.arac,
            son_sefer: sonSefer === null ? null : zamanVerisi(tarih, sonSefer),
          });
          continue;
        }
        ({ kalkis, varis, sefer_tarihi, hizmet_gunu } = sonuc.secilen);
      }
      if (varis >= (bekleyen.get(hedefAnahtari)?.varis ?? Infinity)) continue;
      bekleyen.set(hedefAnahtari, { konum: kenar.hedef, arac, varis, adimlar: [...plan.adimlar, {
        baslangic: kenar.baslangic, hedef: kenar.hedef, arac: kenar.arac, kaynak: kenar.kaynak,
        binisDuragi: kenar.binisDuragi, inisDuragi: kenar.inisDuragi,
        kalkis: zamanVerisi(tarih, kalkis), varis: zamanVerisi(tarih, varis),
        son_sefer: sonSefer === null ? null : zamanVerisi(tarih, sonSefer),
        ulasim_suresi: varis - kalkis, yuruyus_suresi: kenar.yuruyus ? varis - kalkis : 0,
        aktarma_suresi: aktarma, bekleme_suresi: kalkis - hazir,
        sefer_tarihi, hizmet_gunu, ornek_tarife: kenar.tarifeli && !sefer_tarihi && !hizmet_gunu,
        tahmini: !kenar.tarifeli, geometri: kenar.geometri, noktalar: kenar.noktalar,
      }] });
    }
  }
  return { plan: null, atlananSeferler: [...atlananSeferler.values()] };
}

// Rota duraklarını ve zamanını doğrular.
function girisiDogrula(duraklar, baslangicSaati, tarih, tarifeKullan, varsayilanSure) {
  if (!Array.isArray(duraklar) || duraklar.length < 1 || duraklar.length > 30 ||
      !saatGecerliMi(baslangicSaati) || !tarihGecerliMi(tarih) || typeof tarifeKullan !== 'boolean') {
    throw hata(400, '1–30 durak, geçerli tarih ve başlangıç saati gerekli.');
  }
  return duraklar.map(durak => {
    const id = typeof durak === 'object' ? durak?.id : durak;
    const sure = ziyaretSureHesapla(typeof durak === 'object' ? durak?.durakta_geciren_sure ?? varsayilanSure : varsayilanSure);
    if (!['number', 'string'].includes(typeof id) || !/^[1-9]\d{0,9}$/.test(String(id)) || Number(id) > 4294967295) throw hata(400, 'Durak kimliği veya ziyaret süresi geçersiz.');
    return { id: Number(id), durakta_geciren_sure: sure };
  });
}

// Başlangıç koordinatlarını doğrular.
function konumGecerliMi(konum) {
  return konum && Number.isFinite(konum.enlem) && Math.abs(konum.enlem) <= 90 &&
    Number.isFinite(konum.boylam) && Math.abs(konum.boylam) <= 180;
}

// İlk durağa tahmini yürüyüşü hesaplar.
function baslangicAdiminiHesapla(konum, hedef, tarih, kalkis) {
  const noktalar = [[konum.boylam, konum.enlem], [hedef.boylam, hedef.enlem]];
  if (noktalar[0][0] === noktalar[1][0] && noktalar[0][1] === noktalar[1][1]) return null;
  // Başlangıç için yaya ağı geometrisi olmadığında kuş uçuşu mesafeden süre tahmini yapılır.
  const sure = yuruyusDakikasi(noktalar);
  return {
    baslangic: null, hedef: hedef.id, baslangicAdi: 'Konumun', hedefAdi: hedef.isim, arac: 'Yürüyüş',
    kalkis: zamanVerisi(tarih, kalkis), varis: zamanVerisi(tarih, kalkis + sure),
    ulasim_suresi: sure, yuruyus_suresi: sure, aktarma_suresi: 0, bekleme_suresi: 0,
    tahmini: true, geometri: null, noktalar,
  };
}

// Duraklara varış saatleriyle rota planı oluşturur.
export async function rotaHesapla(duraklar, baslangicSaati, tarih, { tarifeKullan = true, varsayilanSure, baslangicKonumu } = {}) {
  if (baslangicKonumu !== undefined && !konumGecerliMi(baslangicKonumu)) {
    throw hata(400, 'Başlangıç konumu için geçerli enlem ve boylam girin.');
  }
  const secim = girisiDogrula(duraklar, baslangicSaati, tarih, tarifeKullan, ziyaretSureHesapla(varsayilanSure));
  const [kayitlar, baglantilar] = await veritabani.transaction(async islem =>
    [await duraklariListele(islem), await baglantilariListele(islem)]);
  const noktalar = new Map(kayitlar.map(kayit => [kayit.id, kayit]));
  if (secim.some(({ id }) => !noktalar.has(id) || noktalar.get(id).aktarma_mi)) throw hata(404, 'Ziyaret noktası bulunamadı.');
  const ag = agiKur(baglantilar, tarifeKullan);
  const plan = { tarih, baslangicSaati, tamamlandi: true, duraklar: [], adimlar: [] };
  let dakika = dakikayaCevir(baslangicSaati);

  for (const [sira, durak] of secim.entries()) {
    const adimBaslangici = plan.adimlar.length;
    if (sira === 0 && baslangicKonumu) {
      const adim = baslangicAdiminiHesapla(baslangicKonumu, noktalar.get(durak.id), tarih, dakika);
      if (adim) {
        plan.adimlar.push(adim);
        dakika += adim.yuruyus_suresi;
      }
    }
    if (sira) {
      const ulasim = enErkenUlasim(ag, secim[sira - 1].id, durak.id, dakika, tarih);
      if (!ulasim.plan) {
        plan.tamamlandi = false;
        plan.uyari = ulasim.atlananSeferler.length ? 'Uygun sefer bulunamadı.' : 'Duraklar arasında bağlantı bulunamadı.';
        plan.ulasilamayanDurakId = durak.id;
        plan.uygunOlmayanSeferler = ulasim.atlananSeferler;
        break;
      }
      dakika = ulasim.plan.varis;
      plan.adimlar.push(...ulasim.plan.adimlar.map(adim => ({ ...adim, baslangicAdi: noktalar.get(adim.baslangic).isim,
        hedefAdi: noktalar.get(adim.hedef).isim })));
    }

    const veri = durakVerisi(noktalar.get(durak.id));
    const varis = zamanVerisi(tarih, dakika);
    plan.duraklar.push({ ...durak, ad: veri.ad, kaynak: veri.kaynak, not: veri.not,
      enlem: veri.enlem, boylam: veri.boylam, varis, ayrilis: zamanVerisi(tarih, dakika + durak.durakta_geciren_sure),
      ziyaretDurumu: ziyaretKuraliDogrulama(veri, varis.tarih, varis.saat),
      adimBaslangici, adimBitisi: plan.adimlar.length });
    dakika += durak.durakta_geciren_sure;
  }
  return plan;
}
