import { Takip } from '../modeller/Takip.js';
import { AkisEki } from '../modeller/AkisEki.js';
import { Durak } from '../modeller/Durak.js';
import { populerRotalar } from '../modeller/PopulerRotalar.js';
import { oneCikanDuraklar } from '../modeller/OneCikanDuraklar.js';
import { apiGecidi } from '../hizmetler/apiGecidi.js';
import { veritabani } from '../ayarlar/veritabani.js';
import { Profil, BlogBegeni, BlogYaniti } from '../modeller/Sosyal.js';
import { sosyalAkis } from '../modules/sosyal-akis.js';
import { gorselTuru, profilFotografSiniri } from '../middleware/dosya-yukleme.js';
import { yorumSilebilir, yorumYazariGerekli } from './yorumDenetleyicisi.js';
import { apiIslemi } from '../hizmetler/apiGecidi.js';
import { uygulamaHatasi } from '../modules/yonetim.js';
import { Router } from 'express';
import { Op, fn, col } from 'sequelize';
import { Kullanici } from '../modeller/Kullanici.js';
import { BlogPaylasimi } from '../modeller/BlogPaylasimi.js';
import { Yorum } from '../modeller/Yorum.js';
import { csrfBelirteci } from '../middleware/yetkilendirme.js';

export const blogRotalari = Router();
const sayfaBoyutu = 12;

// Kullanıcı başına kayıt sayısını getirir.
function sayilariGetir(model, kimlikler) {
  return model.findAll({ attributes: ['kullaniciId', [fn('COUNT', col('id')), 'adet']],
    where: { kullaniciId: kimlikler }, group: ['kullanici_id'], raw: true });
}

// Kullanıcıların gezi paylaşımı seviyelerini hesaplar.
async function seviyeleriGetir(kimlikler) {
  const sonuc = new Map();
  if (!kimlikler.length) return sonuc;
  const [paylasimlar, yorumlar] = await Promise.all([sayilariGetir(BlogPaylasimi, kimlikler), sayilariGetir(Yorum, kimlikler)]);
  for (const id of kimlikler) {
    // Yayımdaki her paylaşım üç, her durak yorumu bir puan sayılır.
    const puan = 3 * Number(paylasimlar.find(s => s.kullaniciId === id)?.adet ?? 0)
      + Number(yorumlar.find(s => s.kullaniciId === id)?.adet ?? 0);
    sonuc.set(id, { puan, ad: puan >= 30 ? 'Rota Ustası' : puan >= 12 ? 'Kâşif' : puan >= 3 ? 'Gezgin' : 'Yeni Gezgin' });
  }
  return sonuc;
}

// Akış gönderilerini ve etkileşimlerini yükler.
async function akisiGetir(istek, profilId, sekme = '') {
  const kullaniciId = istek.kullanici?.id;
  let ekFiltre = profilId ? { kullaniciId: profilId } : {};
  if (sekme === 'takip') {
    ekFiltre = { kullaniciId: await takipEdilenKimlikler(profilId ?? kullaniciId) };
  } else if (sekme === 'favoriler') {
    const begeniler = await BlogBegeni.findAll({ where: { kullaniciId: profilId }, attributes: ['paylasimId'] });
    ekFiltre = { id: { [Op.in]: begeniler.map(b => b.paylasimId) } };
  } else if (sekme === 'rotalar') {
    const rotalar = await AkisEki.findAll({ where: { rotas: { [Op.ne]: null } }, attributes: ['paylasimId'] });
    ekFiltre.id = { [Op.in]: rotalar.map(r => r.paylasimId) };
  }

  const once = istek.query.once;
  const filtre = typeof once === 'string' && /^[1-9]\d{0,9}$/.test(once) ? { id: { [Op.lt]: Number(once) } } : {};
  const kayitlar = await BlogPaylasimi.findAll({ where: { [Op.and]: [filtre, ekFiltre] }, include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] }],
    order: [['id', 'DESC']], limit: sayfaBoyutu + 1 });
  const paylasimlar = kayitlar.slice(0, sayfaBoyutu);
  const kimlikler = [...new Set([...paylasimlar.map(p => p.kullaniciId), ...(istek.kullanici ? [istek.kullanici.id] : [])])];
  const seviyeler = await seviyeleriGetir(kimlikler);
  return { paylasimlar, seviyeler, ...await sosyalAkis(paylasimlar, istek.kullanici), ekler: await ekleriGetir(paylasimlar), sekme,
    kullanici: istek.kullanici, csrf: istek.kullanici ? csrfBelirteci(istek) : null,
    akisAdresi: profilId ? '/profil/' + profilId : '/blog', dahaEski: kayitlar.length > sayfaBoyutu ? paylasimlar.at(-1).id : null };
}

// Sayfanın verilerini hazırlayıp görünümünü sunar.
async function sayfayiSun(istek, yanit, durum = 200, hata = null, girdi = {}) {
  const kullanici = istek.kullanici;
  yanit.status(durum).set('Cache-Control', 'private, no-store').render('akis', {
    ...await akisiGetir(istek, null, istek.query.sekme === 'takip' ? 'takip' : ''),
    duraklar: await Durak.findAll({ attributes: ['id', 'isim'], where: { aktarma_mi: false }, order: [['isim', 'ASC']] }),
    populer: await populerRotalar(), trendler: await oneCikanDuraklar(), etkinSayfa: '/blog', kullanici, csrf: kullanici ? csrfBelirteci(istek) : null,
    hata, girdi, eskiSayfa: Boolean(istek.query.once),
  });
}

blogRotalari.get('/blog', (istek, yanit, sonraki) => sayfayiSun(istek, yanit).catch(sonraki));
// Gezi akışının yeniden yüklenen bölümünü sunar.
blogRotalari.get('/blog/akis', async (istek, yanit, sonraki) => {
  try {
    yanit.set('Cache-Control', 'no-store').render('parcalar/blog-akisi', await akisiGetir(istek, null, istek.query.sekme === 'takip' ? 'takip' : ''));
  } catch (hata) { sonraki(hata); }
});
// Gezi notu paylaşımını işler.
blogRotalari.post('/blog', async (istek, yanit, sonraki) => {
  try {
    if (!istek.kullanici) return yanit.redirect(303, '/login?donus=%2Fblog');
    const baslik = typeof istek.body?.baslik === 'string' ? istek.body.baslik.trim() : '';
    const metin = typeof istek.body?.metin === 'string' ? istek.body.metin.trim() : '';
    if (baslik.length < 3 || baslik.length > 100 || metin.length < 10 || metin.length > 3000) {
      return await sayfayiSun(istek, yanit, 400, 'Başlık 3–100, paylaşım metni 10–3000 karakter olmalı.',
        { baslik: baslik.slice(0, 100), metin: metin.slice(0, 3000) });
    }
    await BlogPaylasimi.create({ baslik, metin, kullaniciId: istek.kullanici.id });
    yanit.redirect(303, '/blog#akis');
  } catch (hata) { sonraki(hata); }
});

// URL'deki kayıt kimliğini doğrular.
function kimligiAl(deger) {
  if (!/^[1-9]\d{0,9}$/.test(deger) || Number(deger) > 4294967295) throw uygulamaHatasi(404, 'Kayıt bulunamadı.');
  return Number(deger);
}

// Kullanıcıyı kendi profil adresine yönlendirir.
blogRotalari.get('/profil', (istek, yanit) => {
  yanit.redirect(istek.kullanici ? '/profil/' + istek.kullanici.id : '/login?donus=%2Fprofil');
});

// Seçili profili ve akış sekmesini sunar.
blogRotalari.get('/profil/:id', apiIslemi(async (istek, yanit) => {
  const id = kimligiAl(istek.params.id);
  const [yazar, profil] = await Promise.all([Kullanici.findByPk(id, { attributes: ['id', 'isim'] }), Profil.findByPk(id)]);
  if (!yazar) throw uygulamaHatasi(404, 'Profil bulunamadı.');
  const sekme = ['takip', 'rotalar', 'favoriler'].includes(istek.query.sekme) ? istek.query.sekme : '';
  const veriler = await akisiGetir(istek, id, sekme);
  const takipEdilenler = sekme === 'takip' ? await Kullanici.findAll({
    attributes: ['id', 'isim'], where: { id: await takipEdilenKimlikler(id) }, order: [['isim', 'ASC']],
  }) : [];
  const takipte = istek.kullanici && await Takip.count({ where: {
    takip_eden_kullaniciId: istek.kullanici.id, takip_edilen_kullaniciId: id,
  } });
  const seviye = veriler.seviyeler.get(id) ?? (await seviyeleriGetir([id])).get(id);
  const [takipEdilen, takipci, gonderi] = await Promise.all([
    Takip.count({ where: { takip_eden_kullaniciId: id } }),
    Takip.count({ where: { takip_edilen_kullaniciId: id } }),
    BlogPaylasimi.count({ where: { kullaniciId: id } }),
  ]);
  yanit.set('Cache-Control', 'private, no-store').render('profil', { ...veriler, yazar, profil, seviye, istatistik: { takipEdilen, takipci, gonderi },
    takipEdilenler, takipte, profilFotografSiniri, kendiProfili: istek.kullanici?.id === id, etkinSayfa: '/profil' });
}));

// Profil bilgilerini ve fotoğrafını günceller.
blogRotalari.post('/profil', yorumYazariGerekli, apiIslemi(async (istek, yanit) => {
  const isim = typeof istek.body?.isim === 'string' ? istek.body.isim.trim() : '';
  const hakkinda = typeof istek.body?.hakkinda === 'string' ? istek.body.hakkinda.trim() : '';
  if (!isim || isim.length > 100 || hakkinda.length > 300) throw uygulamaHatasi(400, 'Profil bilgileri geçersiz.');
  const dosya = istek.file?.buffer;
  const tur = dosya && gorselTuru(dosya);
  if (dosya && !tur) throw uygulamaHatasi(400, 'PNG, JPEG veya WebP fotoğraf yükleyin.');
  // Kimlik yalnızca oturumdan alınır. Fotoğraf ve görünen ad birlikte güncellenir.
  const id = istek.kullanici.id;
  await veritabani.transaction(async islem => {
    await Kullanici.update({ isim }, { where: { id }, transaction: islem });
    await Profil.upsert({ kullaniciId: id, hakkinda, ...(dosya ? { fotograf: dosya, fotograf_turu: tur } : {}) }, { transaction: islem });
  });
  yanit.redirect(303, '/profil/' + id);
}));

// Profil fotoğrafını sunar.
blogRotalari.get('/profil/:id/fotograf', apiIslemi(async (istek, yanit) => {
  const profil = await Profil.unscoped().findByPk(kimligiAl(istek.params.id));
  if (!profil?.fotograf) return yanit.sendStatus(404);
  yanit.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' })
    .type(profil.fotograf_turu).send(profil.fotograf);
}));

// Blog gönderisini yazarıyla birlikte bulur.
async function paylasimiBul(istek) {
  const paylasim = await BlogPaylasimi.findByPk(kimligiAl(istek.params.id),
    { include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] }] });
  if (!paylasim) throw uygulamaHatasi(404, 'Gönderi bulunamadı.');
  return paylasim;
}

// Gönderiyi ve yorumlarını gösterir.
blogRotalari.get('/blog/gonderi/:id', apiIslemi(async (istek, yanit) => {
  const paylasim = await paylasimiBul(istek);
  const kullanici = istek.kullanici;
  const [yorumlar, seviyeler, sosyal] = await Promise.all([
    BlogYaniti.findAll({ where: { paylasimId: paylasim.id }, order: [['id', 'ASC']],
      include: [{ model: Kullanici, as: 'yazar', attributes: ['isim'] }] }),
    seviyeleriGetir([paylasim.kullaniciId]), sosyalAkis([paylasim], kullanici),
  ]);
  yanit.set('Cache-Control', 'private, no-store').render('blog-gonderi', {
    ...sosyal, ekler: await ekleriGetir([paylasim]), paylasim, yorumlar, seviyeler, kullanici, csrf: kullanici ? csrfBelirteci(istek) : null, etkinSayfa: '/blog',
  });
}));

// Gönderi beğenisini ekler veya kaldırır.
blogRotalari.post('/blog/gonderi/:id/begeni', yorumYazariGerekli, apiIslemi(async (istek, yanit) => {
  const paylasim = await paylasimiBul(istek);
  const sorguFiltresi = { paylasimId: paylasim.id, kullaniciId: istek.kullanici.id };
  // İstenen durum gönderilir. Tekrarlanan istek ikinci bir beğeni oluşturmaz.
  if (istek.body?.begen === 'true') await BlogBegeni.findOrCreate({ where: sorguFiltresi });
  else if (istek.body?.begen === 'false') await BlogBegeni.destroy({ where: sorguFiltresi });
  else throw uygulamaHatasi(400, 'Beğeni durumu geçersiz.');
  if (istek.body?.donus === 'profil') return yanit.redirect(303, '/profil/' + paylasim.kullaniciId + '#gonderi-' + paylasim.id);
  if (istek.body?.donus === 'blog') return yanit.redirect(303, '/blog#gonderi-' + paylasim.id);
  yanit.redirect(303, '/blog/gonderi/' + paylasim.id);
}));

// Gönderiye yeni yorum ekler.
blogRotalari.post('/blog/gonderi/:id/yorum', yorumYazariGerekli, apiIslemi(async (istek, yanit) => {
  const paylasim = await paylasimiBul(istek);
  const metin = typeof istek.body?.metin === 'string' ? istek.body.metin.trim() : '';
  if (!metin || metin.length > 1000) throw uygulamaHatasi(400, 'Yorum 1–1000 karakter olmalı.');
  await BlogYaniti.create({ paylasimId: paylasim.id, kullaniciId: istek.kullanici.id, metin });
  yanit.redirect(303, '/blog/gonderi/' + paylasim.id + '#gonderi-yorumlari');
}));

// Yetkili kullanıcının blog kaydını siler.
async function blogKaydiniSil(model, kimlik, istek, ekFiltre = {}) {
  // Yetki, formdaki bir kullanıcı kimliği yerine oturum ve kayıt sahibiyle doğrulanır.
  const sorguFiltresi = { id: kimlik, ...ekFiltre };
  const kayit = await model.findOne({ where: sorguFiltresi, attributes: ['id', 'kullaniciId'] });
  if (!kayit) throw uygulamaHatasi(404, 'Kayıt bulunamadı.');
  if (!yorumSilebilir(istek.kullanici, kayit)) throw uygulamaHatasi(403, 'Bu kaydı silme yetkiniz yok.');
  // Gönderinin eklerini, beğenilerini ve yanıtlarını MySQL yabancı anahtarları temizler.
  const silinen = await model.destroy({ where: { ...sorguFiltresi, kullaniciId: kayit.kullaniciId } });
  if (!silinen) throw uygulamaHatasi(404, 'Kayıt bulunamadı.');
  return kayit;
}

// Yetkili kullanıcının gönderisini siler.
blogRotalari.post('/blog/gonderi/:id/sil', yorumYazariGerekli, apiIslemi(async (istek, yanit) => {
  const kayit = await blogKaydiniSil(BlogPaylasimi, kimligiAl(istek.params.id), istek);
  const hedef = istek.body?.donus === 'profil' ? '/profil/' + kayit.kullaniciId + '#akis' : '/blog';
  yanit.redirect(303, hedef);
}));

// Yetkili kullanıcının yorumunu siler.
blogRotalari.post('/blog/gonderi/:id/yorum/:yorumId/sil', yorumYazariGerekli, apiIslemi(async (istek, yanit) => {
  const paylasimId = kimligiAl(istek.params.id);
  await blogKaydiniSil(BlogYaniti, kimligiAl(istek.params.yorumId), istek, { paylasimId });
  yanit.redirect(303, '/blog/gonderi/' + paylasimId + '#gonderi-yorumlari');
}));

const emojiler = ['📍', '🌿', '🚋', '⛴️', '📸', '✨'];

// Takip edilen hesapların kimliklerini getirir.
async function takipEdilenKimlikler(id) {
  if (!id) return [];
  const kayitlar = await Takip.findAll({ where: { takip_eden_kullaniciId: id },
    attributes: ['takip_edilen_kullaniciId'] });
  return kayitlar.map(k => k.takip_edilen_kullaniciId);
}

// Blog gönderilerinin eklerini yükler.
async function ekleriGetir(paylasimlar) {
  if (!paylasimlar.length) return new Map();
  return new Map((await AkisEki.findAll({
    where: { paylasimId: paylasimlar.map(p => p.id) },
    include: [{ model: Durak, as: 'durak', attributes: ['isim', 'slug'] }],
  })).map(e => [e.paylasimId, e]));
}

// İstekteki kayıt kimliğini doğrular.
function istekKimligi(deger, etiket) {
  if (deger == null || deger === '') throw uygulamaHatasi(400, etiket + ' ID boş olamaz');
  if (!['number', 'string'].includes(typeof deger) || !/^[1-9]\d{0,9}$/.test(String(deger)) ||
      Number(deger) > 4294967295) throw uygulamaHatasi(400, etiket + ' ID geçersiz.');
  return Number(deger);
}

// Kullanıcı takibini ekler veya kaldırır.
async function takipDegistir(istek, yanit) {
  const { takip_edilen_kullaniciId, takip_eden_kullaniciId } = istek.body ?? {};
  const hedef = istekKimligi(takip_edilen_kullaniciId, 'Takip edilen kullanıcı');
  const eden = istekKimligi(takip_eden_kullaniciId, 'Takip eden kullanıcı');
  if (eden !== istek.kullanici.id) throw uygulamaHatasi(403, 'Başka bir kullanıcı adına işlem yapılamaz.');
  if (eden === hedef) throw uygulamaHatasi(400, 'Kendinizi takip edemezsiniz.');
  if (!await Kullanici.findByPk(hedef, { attributes: ['id'] })) throw uygulamaHatasi(404, 'Kullanıcı bulunamadı.');
  const sorguFiltresi = { takip_edilen_kullaniciId: hedef, takip_eden_kullaniciId: eden };
  const takip = istek.method !== 'DELETE' && istek.body?.takip !== 'false';
  if (takip) await Takip.findOrCreate({ where: sorguFiltresi });
  else await Takip.destroy({ where: sorguFiltresi });
  if (istek.path === '/profil/takip') return yanit.redirect(303, '/profil/' + hedef);
  yanit.json({ takip });
}

// Gezi paylaşımını ve eklerini kaydeder.
async function akisPaylas(istek, yanit) {
  const girdi = istek.body ?? {};
  if (istekKimligi(girdi.kullaniciId, 'Kullanıcı') !== istek.kullanici.id) {
    throw uygulamaHatasi(403, 'Başka bir kullanıcı adına paylaşım yapılamaz.');
  }
  const metin = typeof girdi.yorum === 'string' ? girdi.yorum.trim() : '';
  if (!metin) throw uygulamaHatasi(400, 'Yorum boş olamaz');
  const baslik = typeof girdi.baslik === 'string' && girdi.baslik.trim() ? girdi.baslik.trim() : metin.slice(0, 80);
  if (metin.length > 3000 || baslik.length > 100) throw uygulamaHatasi(400, 'Başlık veya paylaşım metni çok uzun.');
  const rota = typeof girdi.rotas === 'string' ? (girdi.rotas.trim() ? girdi.rotas.split(',').map(x => x.trim()) : []) : girdi.rotas;
  const form = istek.path === '/akis/paylas';
  if ((!rota || Array.isArray(rota) && !rota.length) && !form) throw uygulamaHatasi(400, 'Rotayı boş olamaz');
  if (rota != null && (!Array.isArray(rota) || rota.length > 30 || rota.length === 1)) throw uygulamaHatasi(400, 'Rota 2–30 durak içermeli.');
  const rotas = rota?.length ? rota.map(id => istekKimligi(id, 'Durak')) : null;
  const durakId = girdi.durakId ? istekKimligi(girdi.durakId, 'Durak') : null;
  if (rotas && new Set(rotas).size !== rotas.length) throw uygulamaHatasi(400, 'Rota durakları tekrarlanamaz.');
  const duraklar = [...new Set([...(rotas ?? []), ...(durakId ? [durakId] : [])])];
  if (duraklar.length && await Durak.count({ where: { id: duraklar, aktarma_mi: false } }) !== duraklar.length) {
    throw uygulamaHatasi(404, 'Ziyaret noktası bulunamadı.');
  }
  const emoji = girdi.emoji || null;
  if (emoji && !emojiler.includes(emoji)) throw uygulamaHatasi(400, 'Emoji geçersiz.');
  const fotograf = istek.file?.buffer;
  const fotograf_turu = fotograf ? gorselTuru(fotograf) : null;
  if (fotograf && !fotograf_turu) throw uygulamaHatasi(400, 'PNG, JPEG veya WebP fotoğraf yükleyin.');
  const paylasim = await veritabani.transaction(async islem => {
    const kayit = await BlogPaylasimi.create({ kullaniciId: istek.kullanici.id, baslik, metin }, { transaction: islem });
    await AkisEki.create({ paylasimId: kayit.id, durakId, rotas, emoji, fotograf, fotograf_turu }, { transaction: islem });
    return kayit;
  });
  if (form) return yanit.redirect(303, '/blog#gonderi-' + paylasim.id);
  yanit.json({ ...paylasim.toJSON(), rotas, durakId, emoji, fotograf: fotograf ? '/blog/gonderi/' + paylasim.id + '/fotograf' : null });
}

// Akış kayıtlarını JSON olarak döndürür.
async function akisJson(istek, yanit, sekme = '') {
  const { paylasimlar, ekler, tepkiler, dahaEski } = await akisiGetir(istek, null, sekme);
  yanit.set('Cache-Control', 'private, no-store').json({ gonderiler: paylasimlar.map(p => {
    const e = ekler.get(p.id);
    return { ...p.toJSON(), rotas: e?.rotas ?? null, durakId: e?.durakId ?? null, emoji: e?.emoji ?? null,
      fotograf: e?.fotograf_turu ? '/blog/gonderi/' + p.id + '/fotograf' : null, ...tepkiler.get(p.id) };
  }), dahaEski });
}

apiGecidi.get('/akiss', apiIslemi(akisJson));
apiGecidi.get('/akiss/takip_edilenler', yorumYazariGerekli, apiIslemi((istek, yanit) => akisJson(istek, yanit, 'takip')));
apiGecidi.get('/akiss/populer_rotalar', apiIslemi(async (_istek, yanit) => yanit.json(await populerRotalar())));
apiGecidi.get('/akiss/trend_duraklar', apiIslemi(async (_istek, yanit) => yanit.json(await oneCikanDuraklar())));
apiGecidi.post('/akiss', yorumYazariGerekli, apiIslemi(akisPaylas));
apiGecidi.post('/takip', yorumYazariGerekli, apiIslemi(takipDegistir));
apiGecidi.delete('/takip', yorumYazariGerekli, apiIslemi(takipDegistir));
blogRotalari.get('/akiss', (istek, yanit, sonraki) => sayfayiSun(istek, yanit).catch(sonraki));
blogRotalari.post('/akis/paylas', yorumYazariGerekli, apiIslemi(akisPaylas));
blogRotalari.post('/profil/takip', yorumYazariGerekli, apiIslemi(takipDegistir));
// Gönderinin fotoğrafını sunar.
blogRotalari.get('/blog/gonderi/:id/fotograf', apiIslemi(async (istek, yanit) => {
  const ek = await AkisEki.unscoped().findByPk(kimligiAl(istek.params.id));
  if (!ek?.fotograf) return yanit.sendStatus(404);
  yanit.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' })
    .type(ek.fotograf_turu).send(ek.fotograf);
}));
