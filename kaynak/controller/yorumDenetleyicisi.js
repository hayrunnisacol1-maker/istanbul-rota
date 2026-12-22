import { Durak, Kullanici } from '../modeller/modeller.js';
import { Yorum } from '../modeller/Yorum.js';
import { uygulamaHatasi } from '../modules/yonetim.js';

// Kayıt kimliğini doğrulayıp sayıya çevirir.
function kimlik(deger, alan) {
  if (deger == null || (typeof deger === 'string' && !deger.trim())) throw uygulamaHatasi(400, alan + ' ID boş olamaz');
  if (!['number', 'string'].includes(typeof deger) || !/^[1-9]\d{0,9}$/.test(String(deger)) ||
      Number(deger) > 4294967295) throw uygulamaHatasi(400, alan + ' ID geçersiz');
  return Number(deger);
}

// Yorum işlemi için oturum gerektirir.
export function yorumYazariGerekli(istek, _yanit, sonraki) {
  if (!['admin', 'editor', 'visitor'].includes(istek.kullanici?.Rol?.adi)) {
    return sonraki(uygulamaHatasi(401, 'Yorum işlemi için giriş yapın.'));
  }
  sonraki();
}

// Yorumu silme yetkisini denetler.
export function yorumSilebilir(kullanici, yorum) {
  return Boolean(kullanici && (kullanici.id === yorum.kullaniciId || kullanici.Rol?.adi === 'admin'));
}

// Durağın onaylı yorumlarını getirir.
export async function durakYorumlari(durakId) {
  const kayitlar = await Yorum.findAll({
    where: { durakId, onayli_mi: true }, include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] }],
    order: [['tarih', 'DESC'], ['id', 'DESC']],
  });
  return kayitlar.map(kayit => ({ id: kayit.id, durakId: kayit.durakId, kullaniciId: kayit.kullaniciId,
    yazar: kayit.yazar?.isim, yorum: kayit.yorum, tarih: kayit.tarih }));
}

// Görünür yorumları listeler.
export async function yorumlariListele(istek, yanit) {
  if (istek.query.durakId === undefined) {
    if (istek.kullanici?.Rol?.adi !== 'admin') throw uygulamaHatasi(istek.kullanici ? 403 : 401, 'Yetkisiz erişim.');
    return yanit.set('Cache-Control', 'no-store').json(await yonetimYorumlari());
  }
  yanit.json(await durakYorumlari(kimlik(istek.query.durakId, 'Durak')));
}

// Panel için tüm durak yorumlarını listeler.
export function yonetimYorumlari() {
  return Yorum.findAll({ include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] },
    { model: Durak, attributes: ['isim'] }], order: [['onayli_mi', 'ASC'], ['id', 'DESC']] });
}

// Yorum metnini temizler ve uzunluğunu denetler.
function yorumMetni(yorum) {
  if (yorum == null || (typeof yorum === 'string' && !yorum.trim())) throw uygulamaHatasi(400, 'Yorum boş olamaz');
  if (typeof yorum !== 'string' || yorum.trim().length > 1000) throw uygulamaHatasi(400, 'Yorum en fazla 1000 karakter olabilir.');
  return yorum.trim();
}

// Yorum metnini veya yayın durumunu değiştirir.
export async function yorumGuncelle(istek, yanit) {
  const { yorum, onayli_mi } = istek.body ?? {};
  const kayit = await Yorum.findByPk(kimlik(istek.params.id, 'Yorum'));
  if (!kayit) throw uygulamaHatasi(404, 'Yorum bulunamadı');
  const alanlar = {};
  if (yorum !== undefined) alanlar.yorum = yorumMetni(yorum);
  if (onayli_mi !== undefined) {
    if (![true, false, 'true', 'false'].includes(onayli_mi)) throw uygulamaHatasi(400, 'Onay durumu geçersiz.');
    alanlar.onayli_mi = onayli_mi === true || onayli_mi === 'true';
  }
  if (!Object.keys(alanlar).length) throw uygulamaHatasi(400, 'Güncellenecek alan girin.');
  await kayit.update(alanlar);
  if (istek.method === 'POST') return yanit.redirect(303, '/admin/yorumlar');
  yanit.json(kayit);
}

// Giriş yapan kişinin durak yorumunu kaydeder.
export async function yorumEkle(istek, yanit) {
  const { kullaniciId, durakId, yorum } = istek.body ?? {};
  const yazarId = kimlik(kullaniciId, 'Kullanıcı');
  if (yazarId !== istek.kullanici.id) throw uygulamaHatasi(403, 'Başka bir kullanıcı adına yorum yapılamaz.');
  const ziyaretId = kimlik(durakId, 'Durak');
  const metin = yorumMetni(yorum);
  const durak = await Durak.findOne({ where: { id: ziyaretId, aktarma_mi: false } });
  if (!durak) throw uygulamaHatasi(404, 'Durak bulunamadı.');
  // İstemci kimliği yalnızca doğrulanır. Kayıt sahibi oturumdan alınır.
  const kayit = await Yorum.create({ kullaniciId: istek.kullanici.id, durakId: durak.id, yorum: metin, onayli_mi: istek.kullanici.Rol.adi === 'admin' });
  if (istek.is('application/x-www-form-urlencoded')) {
    if (!kayit.onayli_mi) istek.session.onayBekleyenYorumDuragi = durak.id;
    return yanit.redirect(303, '/durak/' + durak.slug + '#yorumlar');
  }
  yanit.json({ ...kayit.toJSON(), yazar: istek.kullanici.isim });
}

// Yetkili kullanıcının durak yorumunu siler.
export async function yorumSil(istek, yanit) {
  const id = kimlik(istek.params.id, 'Yorum');
  const kayit = await Yorum.findByPk(id);
  if (!kayit) throw uygulamaHatasi(404, 'Yorum bulunamadı');
  if (!yorumSilebilir(istek.kullanici, kayit)) throw uygulamaHatasi(403, 'Bu yorumu silme yetkiniz yok.');
  const silinen = await Yorum.destroy({ where: { id, kullaniciId: kayit.kullaniciId } });
  if (!silinen) throw uygulamaHatasi(404, 'Yorum bulunamadı');
  if (istek.baseUrl === '/admin') return yanit.redirect(303, '/admin/yorumlar');
  if (istek.method === 'POST') {
    const durak = await Durak.findByPk(kayit.durakId);
    return yanit.redirect(303, durak ? '/durak/' + durak.slug + '#yorumlar' : '/harita');
  }
  yanit.json({ silindi: true });
}
