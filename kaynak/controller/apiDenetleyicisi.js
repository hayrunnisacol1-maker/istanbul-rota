import { seferVerisi, hizmetGunu } from '../modules/sefer-yonetimi.js';
import { istanbulHaritaAyarlari } from '../ayarlar/uygulama.js';
import { veritabani } from '../ayarlar/veritabani.js';
import { Op } from 'sequelize';
import { Durak, Duyuru, Gorsel, Sefer, UlasimBaglanti } from '../modeller/modeller.js';
import { baglantiVerisi, baglantilariListele, durakVerisi, duraklariListele, saatMetni } from '../modules/rota-hizmeti.js';
import { saatGecerliMi, tarihGecerliMi } from '../modules/veri-dogrulama.js';
import { ziyaretKuraliDogrulama } from '../modules/ziyaretKuraliDogrulama.js';

// Durak ve ulaşım kataloğunu sunar.
export async function duraklariGetir(istek, yanit) {
  const { gecerli } = istek.query;
  if (gecerli !== undefined && !['true', 'false'].includes(gecerli)) {
    return yanit.status(400).json({ hata: 'gecerli yalnızca true veya false olabilir.' });
  }
  const simdi = new Date();
  // Tarihi olmayan kayıtlar süresiz geçerlidir. Sınır zamanını bir kez hesaplarız.
  const filtre = gecerli === 'true' ? { [Op.or]: [
    { veri_gecerlilik_tarihi: null }, { veri_gecerlilik_tarihi: { [Op.gte]: simdi } },
  ] } : gecerli === 'false' ? { veri_gecerlilik_tarihi: { [Op.lt]: simdi } } : undefined;
  const katalog = await veritabani.transaction(async islem => {
    const noktalar = await duraklariListele(islem, filtre);
    const baglantilar = await baglantilariListele(islem);
    const gorseller = await Gorsel.findAll({ attributes: ['durak_id', 'resim_url'],
      where: { aktif_mi: true }, order: [['tarih', 'DESC'], ['id', 'DESC']], transaction: islem });
    const onizlemeler = new Map();
    for (const gorsel of gorseller) {
      if (!onizlemeler.has(gorsel.durak_id)) onizlemeler.set(gorsel.durak_id, gorsel.resim_url);
    }
    return {
      duraklar: noktalar.filter(durak => !durak.aktarma_mi).map(durak => ({
        ...durakVerisi(durak), onizleme: onizlemeler.get(durak.id) ?? null,
      })),
      aktarmaNoktalari: noktalar.filter(durak => durak.aktarma_mi).map(durakVerisi),
      ulasimBaglantilari: baglantilar.filter(baglanti => !baglanti.tarifeli_mi).map(baglantiVerisi),
      tarifeliBaglantilar: baglantilar.filter(baglanti => baglanti.tarifeli_mi).map(baglantiVerisi),
      haritaAyarlari: istanbulHaritaAyarlari,
    };
  });
  yanit.json(katalog);
}

// Ulaşım bağlantılarını JSON olarak sunar.
export async function ulasimiGetir(_istek, yanit) {
  yanit.json((await baglantilariListele()).map(baglantiVerisi));
}

// Durak kimliğinin geçerli aralıkta olduğunu denetler.
function durakKimligiGecerliMi(kimlik) {
  return typeof kimlik === 'string' && /^[1-9]\d{0,9}$/.test(kimlik) && Number(kimlik) <= 4294967295;
}

// Durak ve zamana göre seferleri listeler.
export async function seferleriGetir(istek, yanit) {
  const { durakId, tarih, saat } = istek.query;
  if ((durakId !== undefined && !durakKimligiGecerliMi(durakId)) ||
      (tarih !== undefined && !tarihGecerliMi(tarih)) ||
      (saat !== undefined && (!tarih || !saatGecerliMi(saat)))) {
    return yanit.status(400).json({ hata: 'Geçerli bir durakId, tarih ve saat kullanın. Saat için tarih de gerekir.' });
  }
  if (durakId && !await Durak.findByPk(Number(durakId))) {
    return yanit.status(404).json({ hata: 'Durak bulunamadı.' });
  }

  // Durak filtresi, hem kalkış hem varış noktası olarak durağa uğrayan bağlantıları kapsar.
  const sorgu = { order: [['kalkis', 'ASC'], ['id', 'ASC']], where: {}, include: [{ model: UlasimBaglanti }] };
  if (durakId) {
    sorgu.include = [{
      model: UlasimBaglanti, required: true,
      where: { [Op.or]: [{ kaynak_durak_id: Number(durakId) }, { hedef_durak_id: Number(durakId) }] },
    }];
  }
  if (tarih) sorgu.where.sefer_tarihi = { [Op.or]: [null, tarih] };
  if (saat) sorgu.where.kalkis = { [Op.gte]: saat + ':00' };
  const haftaGunu = tarih && hizmetGunu(tarih);
  const kayitlar = await Sefer.findAll(sorgu);
  // Tarihsiz örnekler gün sınırı olmadan listelenir. Haftalık günler ISO 1–7 olarak saklanır.
  const seferler = kayitlar.filter(sefer => !tarih || !sefer.hizmet_gunu ||
    sefer.hizmet_gunu.split(',').some(gun => Number(gun) === haftaGunu))
    .map(sefer => seferVerisi(sefer));
  if (!durakId && !tarih && !saat) return yanit.json(seferler);
  yanit.json({ seferler, ...(seferler.length === 0 ? { mesaj: 'Sefer bulunamadı' } : {}) });
}

// Yayın durumuna ve durağa göre filtre kurar.
async function icerikFiltresi(istek, yanit, olmayanDurakBos = true) {
  yanit.set('Cache-Control', 'private, no-store');
  const { durakId } = istek.query;
  const filtre = ['admin', 'editor'].includes(istek.kullanici?.Rol?.adi) ? {} : { aktif_mi: true };
  if (durakId === undefined) return filtre;
  if (!durakKimligiGecerliMi(durakId)) {
    yanit.status(400).json({ hata: 'Geçerli bir durakId kullanın.' });
    return null;
  }
  if (olmayanDurakBos) return { ...filtre, durak_id: Number(durakId) };
  const durak = await Durak.findByPk(Number(durakId));
  if (!durak || durak.aktarma_mi) {
    yanit.status(404).json({ hata: 'Ziyaret noktası bulunamadı.' });
    return null;
  }
  return { ...filtre, durak_id: durak.id };
}

// Görünür duyuruları JSON olarak döndürür.
export async function duyurulariGetir(istek, yanit) {
  const sorguFiltresi = await icerikFiltresi(istek, yanit);
  if (sorguFiltresi) yanit.json(await Duyuru.findAll({ where: sorguFiltresi, order: [['tarih', 'DESC'], ['id', 'DESC']] }));
}

// Filtreye uyan görselleri listeler.
export async function gorselleriListele(istek, yanit, olmayanDurakBos = true) {
  const sorguFiltresi = await icerikFiltresi(istek, yanit, olmayanDurakBos);
  if (sorguFiltresi) yanit.json(await Gorsel.findAll({ where: sorguFiltresi, order: [['tarih', 'DESC'], ['id', 'DESC']] }));
}

// Duyuruyu kısa adresine göre sunar.
export async function kisaAdresleDuyuruGetir(istek, yanit) {
  const taslaklariGorebilir = ['admin', 'editor'].includes(istek.kullanici?.Rol?.adi);
  yanit.set('Cache-Control', 'private, no-store');
  const duyuru = await Duyuru.findOne({
    where: { slug: istek.params.slug, ...(taslaklariGorebilir ? {} : { aktif_mi: true }) },
  });
  if (!duyuru) return yanit.status(404).json({ hata: 'Duyuru bulunamadı.' });
  yanit.json(duyuru);
}

// Seçili durağın görsellerini sunar.
export async function gorselleriGetir(istek, yanit) {
  if (istek.query.durakId === undefined) return yanit.status(400).json({ hata: 'durakId zorunludur.' });
  return gorselleriListele(istek, yanit, false);
}

// Durağı kısa adresine göre sunar.
export async function kisaAdresleDurakGetir(istek, yanit) {
  const { slug } = istek.params;
  const durak = await Durak.findOne({ where: { slug, aktarma_mi: false }, include: 'ziyaretKurali' });
  if (!durak) return yanit.status(404).json({ hata: 'Ziyaret noktası bulunamadı.' });
  yanit.json(durakVerisi(durak));
}

// Durağın ziyaret kuralını ve uygunluğunu sunar.
export async function ziyaretKuraliniGetir(istek, yanit) {
  const { durakId, tarih, saat } = istek.query;
  if (!durakKimligiGecerliMi(durakId) || !tarihGecerliMi(tarih) || !saatGecerliMi(saat)) {
    return yanit.status(400).json({ hata: 'durakId, tarih (YYYY-AA-GG) ve saat (SS:DD) geçerli olmalı.' });
  }
  const durak = await Durak.findByPk(Number(durakId), { include: 'ziyaretKurali' });
  if (!durak || durak.aktarma_mi) return yanit.status(404).json({ hata: 'Ziyaret noktası bulunamadı.' });

  const veri = durakVerisi(durak);
  yanit.json({
    durakId: durak.id, tarih, saat, kaynak: durak.kaynak,
    kural: durak.ziyaretKurali?.toJSON() ?? null,
    durum: ziyaretKuraliDogrulama(veri, tarih, saat),
  });
}
