// Projenin kendi EJS şablonlarından GitHub Pages için sabit sayfalar üretir.
// Kullanım: node uret.mjs <proje klasörü> <çıktı klasörü> <kök yol> <ejs paketi>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const [proje, cikti, kok, ejsYolu] = process.argv.slice(2);
const ejs = createRequire(import.meta.url)(path.resolve(ejsYolu));
const oku = y => fs.readFileSync(path.join(proje, y), 'utf8');
const yaz = (y, v) => { const h = path.join(cikti, y); fs.mkdirSync(path.dirname(h), { recursive: true }); fs.writeFileSync(h, v); };
const { adresKisalt } = await import(pathToFileURL(path.resolve(proje, 'kaynak/modules/kisa-adres.js')));
const f1 = JSON.parse(oku('kaynak/gecisler/baslangic/faz1-aktarim.json')), kg = JSON.parse(oku('kaynak/gecisler/baslangic/konum-genisletme.json')), commons = JSON.parse(oku('kaynak/gecisler/commons-gorselleri.json'));

// aktar.js ve konum-genisletme.js dosyalarının MySQL'e yazdığı alanlar.
const duraklar = [...f1.istanbulDuraklari.map(n => ({ ...n, aktarma_mi: false })), ...f1.aktarmaNoktalari.map(n => ({ ...n, aktarma_mi: true, tur: 'aktarma' })), ...kg.duraklar.map(n => ({ ...n, aktarma_mi: false }))]
  .map((n, i) => ({ id: i + 1, kimlik: n.kimlik, isim: n.ad, slug: adresKisalt(n.ad), konum: { enlem: n.enlem, boylam: n.boylam }, enlem: n.enlem, boylam: n.boylam,
    bolge: n.bolge ?? null, kategorisi: n.tur, aciklama: n.not ?? n.aciklama ?? null, kaynak: n.kaynak ?? null, aktarma_mi: n.aktarma_mi,
    onizleme: commons[n.kimlik] ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(commons[n.kimlik][0].slice(5)) + '?width=500' : null,
    ziyaretKurali: n.aktarma_mi ? null : { saatler: n.saatler ?? null, son_giris: n.saatler?.normal?.[2] ?? null, gise_acilisi: n.giseAcilisi ?? null, gise_kapanisi: n.giseKapanisi ?? null, kapali_gunler: n.kapaliGunler ?? [], kapali_tarihler: n.kapaliTarihler ?? [], acik_tarihler: n.acikTarihler ?? [] } }));
const dizin = new Map(duraklar.map(d => [d.kimlik, d])); const uc = d => ({ id: d.id, kimlik: d.kimlik, isim: d.isim, enlem: d.enlem, boylam: d.boylam });
const baglantilar = [...f1.ulasimBaglantilari, ...f1.tarifeliBaglantilar, ...kg.baglantilar].map((b, i) => { const a = dizin.get(b.baslangic), z = dizin.get(b.hedef);
  if (!a || !z) throw new Error('Bağlantı ucu yok: ' + b.baslangic + ' ' + b.hedef);
  return { id: i + 1, kaynak_durak_id: a.id, hedef_durak_id: z.id, kaynakDurak: uc(a), hedefDurak: uc(z), ulasim_turu: b.arac, suresi: b.dakika ?? null, kaynak: b.kaynak ?? null, geometri: null, tarifeli_mi: Boolean(b.seferler), seferler: (b.seferler ?? []).map(([kalkis, varis]) => ({ kalkis: kalkis + ':00', varis: varis + ':00' })) }; });
const gezi = duraklar.filter(d => !d.aktarma_mi).sort((a, b) => a.isim.localeCompare(b.isim, 'tr'));
const sayac = { toplam: 312, goruntuleme_toplam: 1842 };
const { istanbulHaritaAyarlari } = await import(pathToFileURL(path.resolve(proje, 'kaynak/ayarlar/uygulama.js')));
yaz('veri/katalog.js', 'export default ' + JSON.stringify({ duraklar, baglantilar, sayac, haritaAyarlari: istanbulHaritaAyarlari }) + ';\n');

// Tarayıcıda çalışan asıl dosyalar olduğu gibi kopyalanır. Yalnızca veritabanı katmanı değişir.
fs.cpSync(path.join(proje, 'genel'), path.join(cikti, 'genel'), { recursive: true, filter: y => !y.endsWith('karakter-yonleri.png') && !y.endsWith('.gitkeep') });
yaz('genel/bicimler/yonetim.css', oku('kaynak/bicimler/yonetim.css'));
for (const f of ['rotaHesapla', 'rota-hizmeti', 'ziyaretSureHesapla', 'ziyaretKuraliDogrulama', 'veri-dogrulama']) yaz(`kaynak/modules/${f}.js`, oku(`kaynak/modules/${f}.js`));
const ek = f => fs.readFileSync(new URL('./ek/' + f, import.meta.url), 'utf8');
yaz('kaynak/ayarlar/veritabani.js', ek('veritabani.js')); yaz('kaynak/modeller/modeller.js', ek('modeller.js')); yaz('tanitim.js', ek('tanitim.js')); yaz('tanitim.css', ek('tanitim.css')); yaz('.nojekyll', '');
for (const f of ['genel/bicimler', 'genel/betikler']) for (const d of fs.readdirSync(path.join(cikti, f))) { const y = path.join(cikti, f, d); const t = fs.readFileSync(y, 'utf8'); fs.writeFileSync(y, t.replaceAll('/dosyalar/', kok + 'genel/')); }

// Ulaşım hatları projenin kendi gruplamasıyla hazırlanır. İşletmeci sitesine istek atan modül yerine adres sabiti verilir.
const gecici = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'tanitim-')); fs.mkdirSync(gecici + '/modules'); fs.mkdirSync(gecici + '/hizmetler'); fs.writeFileSync(gecici + '/package.json', '{"type":"module"}');
for (const f of ['ulasimHatlari', 'kisa-adres']) fs.copyFileSync(path.join(proje, `kaynak/modules/${f}.js`), `${gecici}/modules/${f}.js`);
fs.writeFileSync(gecici + '/hizmetler/sehirHatlariHizmeti.js', oku('kaynak/hizmetler/sehirHatlariHizmeti.js').match(/export const sehirHatlariAdresi = .*;/)[0]);
const { ulasimHatlariniGrupla } = await import(pathToFileURL(gecici + '/modules/ulasimHatlari.js'));
const hatlar = ulasimHatlariniGrupla(baglantilar.filter(b => !b.ulasim_turu.startsWith('Yürüyüş')).sort((a, b) => b.tarifeli_mi - a.tarifeli_mi), { tur: '', baslangic: '', hedef: '' });

// Aşağıdaki kişi, yorum, gönderi ve sayılar örnektir.
const kullanici = { id: 1, isim: 'Misafir', Rol: { adi: 'visitor' } }, u = { kullanici, csrf: 'tanitim' };
const bul = k => dizin.get(k); const an = g => new Date(`2026-12-${g}T09:00:00Z`);
const duyurular = [['Tanıtım sürümü yayında', '22', 'Bu sayfa İstanbul Rota uygulamasının tanıtım sürümüdür. Durakları inceleyebilir, haritayı gezebilir ve rota hesaplayabilirsin. Üyelik, yorum ve paylaşım kayıtları asıl uygulamada çalışır.'],
  ['Durak kataloğu genişledi', '15', `Katalogda artık ${gezi.length} ziyaret noktası var. Tüm İstanbul seçeneğiyle Tarihi Yarımada dışındaki duraklar da rotana eklenebilir.`],
  ['Ada ve Kaan yola çıktı', '10', 'Ana sayfadan yol arkadaşını seçebilirsin. Rotan hazır olunca karakterin haritadaki çizgi üzerinde yürür.']].map(([baslik, g, icerik]) => ({ baslik, slug: adresKisalt(baslik), tarih: '2026-12-' + g, icerik }));
const yorum = (id, k, metin, g) => ({ id, kullaniciId: 0, yazar: { isim: 'Örnek kullanıcı' }, tarih: an(g), yorum: metin, metin, Durak: bul(k), silinebilir: false, onayli_mi: true });
const yorumlar = [yorum(1, 'sultanahmet', 'Bu bir örnek yorumdur. Asıl uygulamada yorumlar yönetici onayından sonra burada görünür.', '20'), yorum(2, 'galata', 'Bu da bir örnek yorum. Her yorum bir kullanıcıya ve bir durağa bağlıdır.', '18')];
const ornekler = [[2, 'Ada', 'Tarihi Yarımada’da kısa bir yürüyüş', 'Örnek gönderi: Sultanahmet’ten başlayan üç duraklı rotamı ekledim. Rotayı açıp saatleri kendi gününe göre hesaplayabilirsin.', ['sultanahmet', 'ayasofya', 'yerebatan']], [3, 'Kaan', 'Galata’dan Beyoğlu’na', 'Örnek gönderi: Bu rota karşı yakadaki durakları birbirine bağlıyor. Durak sırasını planlayıcıda değiştirebilirsin.', ['galata', 'pera', 'istiklal']]];
const paylasimlar = ornekler.map(([kullaniciId, isim, baslik, metin], i) => ({ id: i + 1, kullaniciId, yazar: { id: kullaniciId, isim }, baslik, metin, tarih: an(i ? '17' : '19') }));
const ekler = new Map(ornekler.map((o, i) => [i + 1, { emoji: '', durak: bul(o[4][0]), rotas: o[4].map(k => bul(k).id) }]));
const seviyeler = new Map([[1, { ad: 'Yeni Gezgin', puan: 0 }], [2, { ad: 'Gezgin', puan: 3 }], [3, { ad: 'Gezgin', puan: 3 }]]);
const blog = { paylasimlar, dahaEski: null, sekme: '', akisAdresi: '/blog', eskiSayfa: true, fotograflar: new Set(), seviyeler, ekler, tepkiler: new Map(paylasimlar.map(p => [p.id, { yorum: 0, begendim: false, begeni: 0 }])), girdi: {}, hata: null, populer: ornekler.map(o => ({ rotas: o[4].map(k => bul(k).id), paylasim_sayisi: 1 })), trendler: ornekler.map(o => ({ id: bul(o[4][0]).id, isim: bul(o[4][0]).isim, slug: bul(o[4][0]).slug, gonderi_sayisi: 1 })), duraklar: gezi };
const bos = { arama: '', kategori: '', bolge: '', tur: '', baslangic: '', hedef: '' };
const ilkler = ['sultanahmet', 'ayasofya', 'galata', 'yerebatan', 'topkapi', 'balat', 'moda', 'kiz-kulesi'].map(bul);
const dagilim = Object.entries(Object.groupBy(baglantilar, b => b.ulasim_turu)).map(([ulasim_turu, l]) => ({ ulasim_turu, adet: l.length }));
const profil = y => ({ ...u, ...blog, akisAdresi: '/profil/' + y.id, yazar: y, profil: null, seviye: seviyeler.get(y.id), paylasimlar: paylasimlar.filter(p => p.kullaniciId === y.id), istatistik: { gonderi: paylasimlar.filter(p => p.kullaniciId === y.id).length, takipEdilen: 0, takipci: 0 }, kendiProfili: y.id === 1, takipte: false, takipEdilenler: [], profilFotografSiniri: 10, etkinSayfa: y.id === 1 ? '/profil' : '' });
const rota = (karakter, haritaModu) => ['rota', { ...u, baslik: haritaModu ? 'Harita' : 'Rota Oluştur', karakter, haritaModu, etkinSayfa: haritaModu ? '/harita' : '/rota' }];
const S = {
  '': ['ana-sayfa', { ...u, baslik: 'İstanbul Rota', etkinSayfa: '/', yorumlar, duyurular }],
  rota: rota('kadin', false), 'rota/kaan': rota('erkek', false), harita: rota('kadin', true),
  duraklar: ['kesfet', { ...u, ...bos, baslik: 'Durakları keşfet', etkinSayfa: '/duraklar', duraklar: gezi, kapaklar: new Map(gezi.filter(d => d.onizleme).map(d => [d.id, d.onizleme])) }],
  ulasim: ['kesfet', { ...u, ...bos, baslik: 'Ulaşım araçları', etkinSayfa: '/ulasim', hatlar, moovit: { hatlar: [], mesaj: 'Canlı hat önerileri tanıtım sürümünde yer almaz.' }, moovitBaslangic: null, moovitHedef: null, vapurHatlari: [], vapurTarifesiHatasi: false }],
  istatistikler: ['kesfet', { ...u, ...bos, baslik: 'İstatistikler', etkinSayfa: '/istatistikler', duraklar: ilkler, adlar: new Map(ilkler.map(d => [d.id, d.isim])), raporlar: ilkler.map((d, i) => ({ durakId: d.id, ziyaret_sayisi: 60 - i * 6 })), ulasimDagilimi: dagilim, trafik: Array.from({ length: 22 }, (_, i) => ({ gun: '2026-12-' + String(i + 1).padStart(2, '0'), toplam: String(40 + (i * 37) % 53) })) }],
  duyurular: ['duyuru', { ...u, baslik: 'Duyurular', etkinSayfa: '/duyurular', listeGorunumu: true, duyurular }],
  blog: ['akis', { ...u, ...blog, etkinSayfa: '/blog' }], profil: ['profil', profil(kullanici)],
  login: ['giris', { csrf: 'tanitim', hata: null, donus: '', duyurular }], 'kayit-ol': ['kayit-ol', { csrf: 'tanitim', hata: null, isim: '', eposta: '' }],
  sitemap: ['site-haritasi', { ...u, etkinSayfa: '/sitemap', yonetim: [], sayfalar: [{ url: '/', ad: 'Ana sayfa' }, { url: '/harita', ad: 'İstanbul haritası' }, { url: '/blog', ad: 'Gezi Blogu' }, { url: '/duyurular', ad: 'Duyurular' }, ...gezi.map(d => ({ url: '/durak/' + d.slug, ad: d.isim })), ...duyurular.map(d => ({ url: '/duyuru/' + d.slug, ad: d.baslik }))] }],
};
for (const d of duyurular) S['duyuru/' + d.slug] = ['duyuru', { ...u, baslik: d.baslik, etkinSayfa: '/duyurular', listeGorunumu: false, duyurular: [d] }];
for (const p of paylasimlar) S['blog/gonderi/' + p.id] = ['blog-gonderi', { ...u, ...blog, paylasim: p, yorumlar: [], etkinSayfa: '/blog' }];
for (const y of [kullanici, ...paylasimlar.map(p => p.yazar)]) S['profil/' + y.id] = ['profil', profil(y)];
for (const d of gezi) S['durak/' + d.slug] = ['durak/durak', { ...u, durak: d, duyurular: [], hedefler: gezi.filter(h => h.id !== d.id), gorseller: [], yorumOnayBekliyor: false, yorumlar: yorumlar.filter(y => y.Durak.id === d.id).map(y => ({ ...y, yazar: y.yazar.isim })) }];

const kac = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const serit = `<div class="tanitim-seridi">Tanıtım sürümü. Harita ve rota hesabı çalışır. Yorum, blog ve istatistikler örnektir, kayıt yapılmaz. <a href="https://github.com/${process.env.DEPO}">Kaynak kod</a></div>`;
for (const [adres, [gorunum, veri]] of Object.entries(S)) {
  let h = await ejs.renderFile(path.join(proje, 'kaynak/views', gorunum + '.ejs'), veri);
  if (adres === 'duraklar') { let i = 0; h = h.replace(/<article class="katalog-karti">/g, () => { const d = gezi[i++]; return `<article class="katalog-karti" data-suz="${kac(JSON.stringify({ q: d.isim, kategori: d.kategorisi, bolge: d.bolge }))}">`; }); i = 0; h = h.replace(/<img src="https:\/\/commons/g, () => `<img data-tur="${kac(gezi.filter(d => d.onizleme)[i++].kategorisi)}" src="https://commons`); }
  if (adres === 'ulasim') { let i = 0; h = h.replace(/<details class="hat-karti">/g, () => { const t = hatlar[i++]; const uclar = a => [...t.duraklar, ...t.baglantilar.map(b => b[a].isim)].join(' '); return `<details class="hat-karti" data-suz="${kac(JSON.stringify({ tur: [t.ad, t.tur, t.guzergah, ...(t.eslesmeler ?? [])].join(' '), baslangic: uclar('kaynakDurak'), hedef: uclar('hedefDurak') }))}">`; });
    h = h.replace('<p>Bu filtrelerle eşleşen ulaşım hattı bulunamadı.</p>', ''); }
  if (gorunum === 'durak/durak') { const l = commons[veri.durak.kimlik] ?? []; if (l.length) h = h.replace('<p>Bu durakta yayımlanmış görsel bulunmuyor.</p>', () => `<div class="carousel slide" id="durak-galerisi" aria-label="Durak görselleri" data-ad="${kac(veri.durak.isim)}" data-dosyalar="${kac(JSON.stringify(l))}"><p class="galeri-durumu" role="status">Fotoğraflar yükleniyor…</p><div class="carousel-inner"></div><div class="d-flex gap-2 mt-3 galeri-dugmeleri" hidden><button type="button" class="ikincil" data-bs-target="#durak-galerisi" data-bs-slide="prev">Önceki görsel</button><button type="button" class="ikincil" data-bs-target="#durak-galerisi" data-bs-slide="next">Sonraki görsel</button></div></div>`); }
  // Tanıtım sürümünde kimlik bilgisi istenmez.
  if (gorunum === 'giris' || gorunum === 'kayit-ol') h = h.replace(/<input class="form-control"/g, '<input disabled class="form-control"').replace(/<button class="btn btn-primary w-100">/g, '<button disabled class="btn btn-primary w-100">').replace(/(<h[12][^>]*>(?:Giriş yap|Kayıt ol|Hesap oluştur)<\/h[12]>)/, '$1<p>Üyelik tanıtım sürümünde kapalı. <a href="/">Ana sayfaya dön</a></p>');
  h = h.replaceAll('/dosyalar/', '/genel/').replace(/\/rota\?karakter=kadin/g, '/rota').replace(/\/rota\?karakter=erkek/g, '/rota/kaan').replace('<a href="/sitemap.xml">XML site haritası</a>', '');
  h = h.replace(/\b(href|src|action)="\/(?!\/)([^"]*)"/g, (_, a, y) => { const [, yol, kuyruk] = y.match(/^([^?#]*)(.*)$/); return `${a}="${kok}${yol && !/\.\w+$/.test(yol) ? yol + '/' : yol}${kuyruk}"`; });
  h = h.replace('</head>', `  <link rel="stylesheet" href="${kok}tanitim.css">\n</head>`).replace(/(<script type="module")/, `<script type="module" src="${kok}tanitim.js"></script>\n  $1`);
  if (!h.includes('tanitim.js')) h = h.replace('</head>', `  <script type="module" src="${kok}tanitim.js"></script>\n</head>`);
  h = h.replace(/<body[^>]*>/, m => m + '\n  ' + serit);
  yaz(path.join(adres, 'index.html'), h);
}
yaz('404.html', `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sayfa bulunamadı</title><link rel="stylesheet" href="${kok}genel/bicimler/tema.css"><link rel="stylesheet" href="${kok}genel/bicimler/sayfa.css"><main class="icerik-kutusu"><h1>Sayfa bulunamadı</h1><p>Bu bölüm tanıtım sürümünde yer almıyor olabilir.</p><p><a href="${kok}">Ana sayfaya dön</a></p></main></html>`);
console.log(Object.keys(S).length, 'sayfa,', gezi.length, 'durak,', baglantilar.length, 'bağlantı');
