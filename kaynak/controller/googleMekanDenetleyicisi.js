import { Durak } from '../modeller/modeller.js';
import { durakVerisi } from '../modules/rota-hizmeti.js';
import { adresKisalt } from '../modules/kisa-adres.js';
import { kaydet, uygulamaHatasi } from '../modules/yonetim.js';
import { googleMekaniBul } from '../hizmetler/googleMekanHizmeti.js';
import { osmAramaAdi, osmDuragiBul } from '../hizmetler/osmHizmeti.js';
import { kayitliDuragiBul } from './osmDenetleyicisi.js';

// Google mekân sonucunu API'de sunar.
export async function googleMekanGetir(istek, yanit) {
  yanit.set('Cache-Control', 'no-store').json(await googleMekaniBul(istek.query.isim));
}

// Google mekân bilgisiyle durak kaydeder.
export async function googleDurakKaydet(istek, yanit) {
  yanit.set('Cache-Control', 'no-store');
  const girdi = istek.body ?? {};
  const { id } = istek.params;
  const onceki = id ? await kayitliDuragiBul(id) : null;
  if (id && !onceki) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  const isim = osmAramaAdi(girdi.isim === undefined && onceki ? onceki.isim : girdi.isim);
  if (girdi.konum !== undefined && (!Array.isArray(girdi.konum) || girdi.konum.length !== 2 ||
      !girdi.konum.every(Number.isFinite))) throw uygulamaHatasi(400, 'Konum [enlem, boylam] biçiminde olmalı.');
  for (const [alan, etiket] of [['aciklama', 'Açıklama'], ['kategorisi', 'Kategori']]) {
    if (girdi[alan] !== undefined && (typeof girdi[alan] !== 'string' || !girdi[alan].trim())) {
      throw uygulamaHatasi(400, etiket + ' boş olamaz');
    }
  }

  const mekan = await googleMekaniBul(isim);
  const googleMekanId = mekan.google_place_id;
  const yerel = await Durak.findOne({ where: { aktarma_mi: false, google_place_id: googleMekanId } }) ??
    await Durak.findOne({ where: { aktarma_mi: false, slug: [adresKisalt(isim), adresKisalt(mekan.isim)] } });
  if (id && yerel && yerel.id !== onceki.id) throw uygulamaHatasi(409, 'Bu mekân başka bir durakla eşleşiyor.');

  // Kaydedilen durak ve sağlayıcı sonucunu sunar.
  function sonuc(durak, durum) {
    yanit.status(durum).json({ mekan, durak: durakVerisi(durak), yeni_mi: durum === 201 });
  }
  if (!id && yerel) {
    if (yerel.google_place_id && yerel.google_place_id !== googleMekanId) {
      throw uygulamaHatasi(409, 'Aynı isimdeki durak farklı bir Google mekânına bağlı.');
    }
    if (!yerel.google_place_id) {
      const [degisen] = await Durak.update({ google_place_id: googleMekanId },
        { where: { id: yerel.id, google_place_id: null } });
      if (!degisen && (await yerel.reload()).google_place_id !== googleMekanId) {
        throw uygulamaHatasi(409, 'Durak başka bir Google mekânına bağlandı.');
      }
    }
    return sonuc(yerel, 200);
  }

  // Google koordinatları ve açıklamaları Google kartında kalır. Leaflet kataloğu kendi verisini saklar.
  const eskiKonum = onceki && adresKisalt(onceki.isim) === adresKisalt(isim) ? onceki : null;
  const konum = girdi.konum;
  const tamGirdi = konum && typeof girdi.aciklama === 'string' && typeof girdi.kategorisi === 'string';
  const acikVeri = eskiKonum || (tamGirdi ? {} : await osmDuragiBul(isim));
  if (eskiKonum && eskiKonum.google_place_id && eskiKonum.google_place_id !== googleMekanId) {
    throw uygulamaHatasi(409, 'Durak farklı bir Google mekânına bağlı.');
  }
  const durak = await kaydet('duraklar', {
    isim, konum: konum ?? [acikVeri.enlem, acikVeri.boylam],
    aciklama: girdi.aciklama ?? acikVeri.aciklama,
    kategorisi: girdi.kategorisi ?? acikVeri.kategorisi,
    bolge: girdi.bolge ?? acikVeri.bolge ?? 'İstanbul',
    kaynak: girdi.kaynak ?? acikVeri.kaynak,
    baglanti_durak_id: girdi.baglanti_durak_id,
  }, id, istek.kullanici.id, undefined, { googleMekanId });

  return sonuc(durak, id ? 200 : 201);
}
