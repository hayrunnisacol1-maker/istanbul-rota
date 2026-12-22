import { Durak } from '../modeller/modeller.js';
import { durakVerisi } from '../modules/rota-hizmeti.js';
import { adresKisalt } from '../modules/kisa-adres.js';
import { kaydet, uygulamaHatasi } from '../modules/yonetim.js';
import { ibbTurizmVerisi, ibbUlasimVerisi, muzeKaynagi, ulasimKaynagi } from '../hizmetler/ibbHizmeti.js';
import { osmAramaAdi, osmDuragiBul } from '../hizmetler/osmHizmeti.js';
import { kayitliDuragiBul } from './osmDenetleyicisi.js';

// Adı karşılaştırılabilir anahtara dönüştürür.
const adAnahtari = ad => adresKisalt(ad).replaceAll('-', '');
// Yerel gezi duraklarını alfabetik getirir.
const yerelDuraklar = () => Durak.findAll({ where: { aktarma_mi: false }, order: [['isim', 'ASC']] });

// İBB turizm verisini sunar.
export async function ibbTurizmListele(_istek, yanit) {
  const [veriler, duraklar] = await Promise.all([ibbTurizmVerisi(), yerelDuraklar()]);
  const yerel = new Map(duraklar.map(durak => [adAnahtari(durak.isim), durak]));
  yanit.json({ kaynak: muzeKaynagi, veriler: veriler.map(veri => {
    const durak = yerel.get(adAnahtari(veri.isim));
    // Müze dosyasında koordinat yok. Eşleşen yerel koordinatın kaynağını ayrıca gösteririz.
    return durak ? { ...veri, konum: [durak.enlem, durak.boylam],
      konum_kaynagi: durak.kaynak ?? 'Rota Provası kataloğu' } : veri;
  }), kayitli_duraklar: duraklar.map(durakVerisi) });
}

// İBB ulaşım verisini sunar.
export async function ibbUlasimListele(_istek, yanit) {
  const istasyonlar = await ibbUlasimVerisi();
  yanit.json({ kaynak: ulasimKaynagi, istasyonlar });
}

// İBB verisiyle durak kaydeder.
export async function ibbTurizmKaydet(istek, yanit) {
  const girdi = istek.body ?? {};
  const { id } = istek.params;
  const onceki = id ? await kayitliDuragiBul(id) : null;
  if (id && !onceki) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  const isim = osmAramaAdi(girdi.isim === undefined && onceki ? onceki.isim : girdi.isim);
  if (girdi.konum !== undefined && (!Array.isArray(girdi.konum) || girdi.konum.length !== 2 ||
      !girdi.konum.every(Number.isFinite) || girdi.konum[0] < 40.78 || girdi.konum[0] > 41.62 ||
      girdi.konum[1] < 27.95 || girdi.konum[1] > 30.02)) {
    throw uygulamaHatasi(400, 'İstanbul içinde geçerli bir konum [enlem, boylam] gerekli.');
  }
  for (const [alan, etiket] of [['aciklama', 'Açıklama'], ['kategorisi', 'Kategori']]) {
    if (girdi[alan] !== undefined && (typeof girdi[alan] !== 'string' || !girdi[alan].trim())) {
      throw uygulamaHatasi(400, etiket + ' boş olamaz');
    }
  }

  const anahtar = adAnahtari(isim);
  if (!id) {
    const mevcut = (await yerelDuraklar()).find(durak => adAnahtari(durak.isim) === anahtar);
    // Örneğin Sultan Ahmet Camii müze dosyasının kapsamına girmez. Mevcut durak doğru kaynağıyla döner.
    if (mevcut) return yanit.json({ durak: durakVerisi(mevcut), yeni_mi: false });
  }
  const ayniDurak = onceki && adAnahtari(onceki.isim) === anahtar;
  let muze;
  if (!ayniDurak && (!girdi.konum || !girdi.aciklama || !girdi.kategorisi)) {
    const adaylar = (await ibbTurizmVerisi()).filter(veri => adAnahtari(veri.isim) === anahtar);
    if (adaylar.length > 1) throw uygulamaHatasi(409, 'İBB verisinde aynı isimli birden fazla mekân var.');
    [muze] = adaylar;
    if (!muze) throw uygulamaHatasi(404, 'İBB müze veri kümesinde bu isimle eşleşen bir mekân bulunamadı.');
  }

  const osm = !ayniDurak && !girdi.konum ? await osmDuragiBul(isim) : null;
  const konum = girdi.konum ?? (ayniDurak ? [onceki.enlem, onceki.boylam] : osm?.konum);
  const durak = await kaydet('duraklar', {
    isim, konum, aciklama: girdi.aciklama ?? muze?.aciklama ?? onceki?.aciklama,
    kategorisi: girdi.kategorisi ?? muze?.kategorisi ?? onceki?.kategorisi,
    bolge: girdi.bolge ?? onceki?.bolge ?? 'İstanbul',
    kaynak: girdi.kaynak ?? (ayniDurak ? onceki.kaynak : osm?.kaynak ?? muze?.kaynak) ?? null,
    baglanti_durak_id: girdi.baglanti_durak_id,
  }, id, istek.kullanici.id);
  return yanit.status(id ? 200 : 201).json({
    durak: durakVerisi(durak), ...(muze ? { ibb_verisi: muze } : {}),
    ...(osm ? { konum_kaynagi: osm.kaynak } : {}), yeni_mi: !id,
  });
}
