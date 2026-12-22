import { Durak } from '../modeller/modeller.js';
import { durakVerisi } from '../modules/rota-hizmeti.js';
import { adresKisalt } from '../modules/kisa-adres.js';
import { uygulamaHatasi, kaydet, sil } from '../modules/yonetim.js';
import { osmAramaAdi, osmDuragiBul } from '../hizmetler/osmHizmeti.js';

// Kimliğine göre kayıtlı durağı bulur.
export function kayitliDuragiBul(id) {
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 4294967295) throw uygulamaHatasi(400, 'Durak kimliği geçersiz.');
  return Durak.findOne({ where: { id, aktarma_mi: false } });
}

// OpenStreetMap konum sonucunu sunar.
export async function osmKonumuGetir(istek, yanit) {
  yanit.json(await osmDuragiBul(istek.query.isim));
}

// Otomatik bulunan konumla durağı kaydeder.
export async function otomatikDurakKaydet(istek, yanit) {
  const { id } = istek.params;
  const girdi = istek.body ?? {};
  const onceki = id ? await kayitliDuragiBul(id) : null;
  if (id && !onceki) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  const isim = osmAramaAdi(girdi.isim === undefined && id ? onceki.isim : girdi.isim);
  const osm = await osmDuragiBul(isim);
  const ayniAd = onceki && adresKisalt(onceki.isim) === adresKisalt(isim);
  const konum = { ...osm, isim: id ? isim : osm.isim,
    aciklama: girdi.aciklama === undefined ? (ayniAd && onceki.aciklama || osm.aciklama) : girdi.aciklama,
    kategorisi: girdi.kategorisi === undefined ? (ayniAd ? onceki.kategorisi : osm.kategorisi) : girdi.kategorisi,
    bolge: girdi.bolge === undefined ? (ayniAd && onceki.bolge || osm.bolge) : girdi.bolge,
    baglanti_durak_id: girdi.baglanti_durak_id };

  // Aynı gezi noktası tekrar istendiğinde mevcut durağı, galeriyi ve rota bağlantılarını koruruz.
  // Mevcut veya eşleşen durak kaydını bulur.
  async function mevcutDurak() {
    if (id) return null;
    const adaylar = await Durak.findAll({ attributes: ['id', 'slug', 'kaynak'], where: { aktarma_mi: false } });
    // Karşılaştırma için ayraçsız anahtar üretir.
    const birlesik = ad => adresKisalt(ad).replaceAll('-', '');
    return adaylar.find(durak => durak.kaynak === osm.kaynak || birlesik(durak.slug) === birlesik(isim));
  }

  // Kaydedilen durak ve sağlayıcı sonucunu sunar.
  const sonuc = async (mevcut, durum) => yanit.status(durum).json({
    ...konum, durak: durakVerisi(await Durak.findByPk(mevcut.id)), yeni_mi: durum === 201,
  });
  const mevcut = await mevcutDurak();
  if (mevcut) return sonuc(mevcut, 200);
  try {
    const durak = await kaydet('duraklar', konum, id, istek.kullanici.id);
    return sonuc(durak, id ? 200 : 201);
  } catch (neden) {
    if (neden.name !== 'SequelizeUniqueConstraintError') throw neden;
    const eszamanli = await mevcutDurak();
    if (eszamanli) return sonuc(eszamanli, 200);
    throw neden;
  }
}

// Seçili durak kaydını siler.
export async function otomatikDurakSil(istek, yanit) {
  const durak = await kayitliDuragiBul(istek.params.id);
  if (!durak) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  await sil('duraklar', durak.id, istek.kullanici.id);
  yanit.status(204).end();
}
