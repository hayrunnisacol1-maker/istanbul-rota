import { haritayiKur } from './istanbul-haritasi.js';

// Kimliğine göre HTML öğesini bulur.
const oge = kimlik => document.getElementById(kimlik);
const planlayici = oge('planlayici');
// Bölge iki seçenekli bir anahtardır. Değeri seçili düğmeden okunur.
const kapsamAlani = oge('kapsam');
const kapsam = {
  get value() { return kapsamAlani.querySelector('input:checked').value; },
  set value(deger) { kapsamAlani.querySelector(`input[value="${deger}"]`).checked = true; },
};
const tarih = oge('tarih');
const saat = oge('saat');
const durakListesi = oge('durak-listesi');
const sonuc = oge('rota-sonucu');
const oynat = oge('rota-oynat');
const durum = oge('uygulama-durumu');
const konumDugmesi = oge('konumu-kullan');
const konumuKaldir = oge('konumu-kaldir');
const konumDurumu = oge('konum-durumu');

const karakter = planlayici.dataset.karakter;
const gecis = oge('rota-gecisi');
let harita;
let katalog;
let durakDizini;
let rotaNoktalari = [];
let rotaAdimSayisi = 0;
let baslangicKonumu;
const secilenDuraklar = new Map();

// Hedefe metin içeren HTML öğesi ekler.
function metinEkle(hedef, etiket, metin) {
  const yeniOge = document.createElement(etiket);
  yeniOge.textContent = metin;
  hedef.append(yeniOge);
  return yeniOge;
}

// Varsa kaynak bağlantısını ekrana ekler.
function kaynakEkle(hedef, adres) {
  if (!adres) return;
  const baglanti = metinEkle(hedef, 'a', ' Kaynak');
  baglanti.href = adres;
  baglanti.target = '_blank';
  baglanti.rel = 'noopener noreferrer';
}

// Önceki rota sonucunu ve çizimini temizler.
function rotayiSifirla() {
  rotaNoktalari = [];
  sonuc.replaceChildren();
  harita?.rotayiTemizle();
  oynat.disabled = true;
  durum.textContent = '';
}

// Durağı rotaya ekler veya rotadan çıkarır.
function secimiDegistir(kimlik) {
  if (secilenDuraklar.has(kimlik)) secilenDuraklar.delete(kimlik);
  else secilenDuraklar.set(kimlik, 0);
  rotayiSifirla();
  duraklariListele();
  harita?.secimiGoster(secilenDuraklar, secilenDuraklar.has(kimlik) ? kimlik : undefined);
}

// Kapsamdaki ve aramaya uyan durakları seçer.
function gorunenDuraklar() {
  return kapsam.value === 'istanbul' ? katalog.duraklar :
    katalog.duraklar.filter(durak => durak.bolge === 'Tarihi Yarımada');
}

const turAdlari = { cami: 'Cami', saray: 'Saray', muze: 'Müze', kule: 'Kule', semt: 'Semt', park: 'Park', sahil: 'Sahil', meydan: 'Meydan' };
const kartlar = new Map();
let seciliTur = '';

// Durak türünün görünen adını seçer.
function turAdi(tur) {
  return turAdlari[tur] ?? tur.charAt(0).toLocaleUpperCase('tr') + tur.slice(1);
}

// Durağın çalışma saatlerini biçimler.
function calismaSaatleri(durak) {
  const [acilis, kapanis, sonGiris] = durak.saatler?.normal ?? [];
  return { kisa: acilis ? `${acilis}–${kapanis}` : '', sonGiris };
}

// Kartlar bölge değişince bir kez kurulur. Arama ve seçim yalnızca görünümlerini günceller.
// Durak seçim kartlarını oluşturur.
function kartlariKur() {
  durakListesi.replaceChildren();
  kartlar.clear();
  for (const durak of gorunenDuraklar()) {
    const kart = document.createElement('div');
    kart.className = 'durak-karti';
    const etiket = metinEkle(kart, 'label', '');
    const kutu = document.createElement('input');
    kutu.type = 'checkbox';
    kutu.addEventListener('change', () => secimiDegistir(durak.kimlik));
    const kapak = document.createElement('span');
    kapak.className = 'durak-kapagi';
    metinEkle(kapak, 'span', '').className = 'durak-cizimi ' + durak.tur;
    if (durak.onizleme) {
      const resim = document.createElement('img');
      Object.assign(resim, { src: durak.onizleme, alt: '', loading: 'lazy', referrerPolicy: 'no-referrer' });
      resim.addEventListener('error', () => resim.remove(), { once: true });
      kapak.append(resim);
    }
    const rozet = metinEkle(kapak, 'span', '');
    rozet.className = 'sira-rozeti';
    rozet.setAttribute('aria-hidden', 'true');
    etiket.append(kutu, kapak);
    metinEkle(etiket, 'strong', durak.ad);
    metinEkle(etiket, 'small', [durak.bolge, calismaSaatleri(durak).kisa].filter(Boolean).join(', '));
    if (durak.slug) {
      const ayrinti = metinEkle(kart, 'a', 'Ayrıntılar');
      ayrinti.href = '/durak/' + encodeURIComponent(durak.slug);
      ayrinti.setAttribute('aria-label', durak.ad + ' ayrıntıları');
    }
    durakListesi.append(kart);
    kartlar.set(durak.kimlik, { durak, kart, kutu, rozet });
  }
  metinEkle(durakListesi, 'p', 'Aramana uygun durak bulunamadı.').id = 'durak-yok';
  turleriListele();
}

// Durak türü filtrelerini oluşturur.
function turleriListele() {
  const alan = oge('tur-suzgeci');
  const turler = [...new Set(gorunenDuraklar().map(durak => durak.tur).filter(Boolean))];
  alan.replaceChildren();
  alan.hidden = turler.length < 2;
  for (const tur of ['', ...turler]) {
    const dugme = metinEkle(alan, 'button', tur ? turAdi(tur) : 'Tümü');
    dugme.type = 'button';
    dugme.setAttribute('aria-pressed', String(tur === seciliTur));
    dugme.addEventListener('click', () => {
      seciliTur = tur;
      durakListesi.scrollTop = 0;
      for (const diger of alan.children) diger.setAttribute('aria-pressed', String(diger === dugme));
      duraklariListele();
    });
  }
}

// Durak seçim kartlarını filtreye göre gösterir.
function duraklariListele() {
  const secimSirasi = [...secilenDuraklar.keys()];
  const aranan = oge('durak-ara').value.trim().toLocaleLowerCase('tr');
  let gorunen = 0;
  for (const [kimlik, { durak, kart, kutu, rozet }] of kartlar) {
    const uygun = (!seciliTur || durak.tur === seciliTur) &&
      `${durak.ad} ${durak.bolge}`.toLocaleLowerCase('tr').includes(aranan);
    kart.hidden = !uygun;
    if (uygun) gorunen += 1;
    const sira = secimSirasi.indexOf(kimlik) + 1;
    kutu.checked = sira > 0;
    kutu.setAttribute('aria-label', sira ? `${durak.ad}, ${sira}. sırada` : durak.ad);
    kart.classList.toggle('secili', sira > 0);
    rozet.textContent = sira || '';
  }
  oge('durak-yok').hidden = gorunen > 0;
  araligiGuncelle();
  rotamiListele();
}

// Liste dört kart gösterir. Oklar bir ekran dolusu ilerler, metin hangi kartların göründüğünü söyler.
// Durak listesinin görünür aralığını günceller.
function araligiGuncelle() {
  const gorunen = [...durakListesi.querySelectorAll('.durak-karti:not([hidden])')];
  oge('durak-yok').parentElement.nextElementSibling.hidden = !gorunen.length;
  if (!gorunen.length) return;
  const satir = gorunen[0].offsetHeight + parseFloat(getComputedStyle(durakListesi).rowGap);
  const ilk = Math.round(durakListesi.scrollTop / satir) * 2;
  const son = Math.min(ilk + 4, gorunen.length);
  oge('durak-araligi').textContent = `${gorunen.length} duraktan ${ilk + 1}–${son} arası`;
  oge('durak-yukari').disabled = ilk === 0;
  oge('durak-asagi').disabled = son >= gorunen.length;
}

// Durak listesini istenen yönde kaydırır.
function duraklariKaydir(yon) {
  durakListesi.scrollBy({ top: yon * durakListesi.clientHeight,
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// Seçili rota duraklarının özetini yeniler.
function ozetiGuncelle() {
  const sureler = [...secilenDuraklar.values()];
  const toplam = sureler.reduce((ara, sure) => ara + (sure ?? 0), 0);
  oge('rotam-sayisi').textContent = sureler.length;
  oge('rota-ozeti').textContent = sureler.length
    ? `${sureler.length} durak, ${toplam ? toplam + ' dk ziyaret' : 'ziyaret süresi girilmedi'}` : 'Henüz durak seçilmedi';
}

// Durağı ziyaret sırasında yukarı veya aşağı alır.
function sirayiDegistir(kimlik, yon) {
  const kayitlar = [...secilenDuraklar];
  const sira = kayitlar.findIndex(([anahtar]) => anahtar === kimlik);
  [kayitlar[sira], kayitlar[sira + yon]] = [kayitlar[sira + yon], kayitlar[sira]];
  secilenDuraklar.clear();
  for (const [anahtar, sure] of kayitlar) secilenDuraklar.set(anahtar, sure);
  rotayiSifirla();
  duraklariListele();
  // Düğme listenin ucunda kapanırsa odak aynı durağın diğer yön düğmesine geçer.
  const satir = oge('rotam-listesi').children[sira + yon];
  (satir.querySelector(`[data-yon="${yon}"]:not(:disabled)`) ?? satir.querySelector('[data-yon]:not(:disabled)'))?.focus();
}

// Erişilebilir simgeli düğme oluşturur.
function simgeDugmesi(hedef, simge, ad, islem) {
  const dugme = metinEkle(hedef, 'button', simge);
  dugme.type = 'button';
  dugme.setAttribute('aria-label', ad);
  dugme.addEventListener('click', islem);
  return dugme;
}

// Seçilen duraklar hat üzerindeki istasyonlar gibi sıralanır. Süre ve sıra buradan değişir.
// Seçilen durakları ziyaret sırasıyla gösterir.
function rotamiListele() {
  const liste = oge('rotam-listesi');
  liste.replaceChildren();
  oge('bos-rota').hidden = secilenDuraklar.size > 0;
  ozetiGuncelle();
  const kimlikler = [...secilenDuraklar.keys()];
  for (const [sira, kimlik] of kimlikler.entries()) {
    const durak = durakDizini.get(kimlik);
    const satir = metinEkle(liste, 'li', '');
    const ust = metinEkle(satir, 'div', '');
    ust.className = 'rotam-ust';
    metinEkle(ust, 'strong', durak.ad);
    const yukari = simgeDugmesi(ust, '↑', durak.ad + ' durağını öne al', () => sirayiDegistir(kimlik, -1));
    yukari.dataset.yon = -1;
    yukari.disabled = sira === 0;
    const asagi = simgeDugmesi(ust, '↓', durak.ad + ' durağını sona al', () => sirayiDegistir(kimlik, 1));
    asagi.dataset.yon = 1;
    asagi.disabled = sira === kimlikler.length - 1;
    simgeDugmesi(ust, '×', durak.ad + ' durağını rotadan çıkar', () => {
      secimiDegistir(kimlik);
      oge('sekme-rotam').focus();
    });
    const { kisa, sonGiris } = calismaSaatleri(durak);
    const saatler = [];
    if (kisa) saatler.push(`Standart saat ${kisa}`);
    if (sonGiris) saatler.push(`son giriş ${sonGiris}`);
    if (durak.giseKapanisi) {
      saatler.push(durak.giseAcilisi ? `gişe ${durak.giseAcilisi}–${durak.giseKapanisi}` : `gişe kapanışı ${durak.giseKapanisi}`);
    }
    if (saatler.length) metinEkle(satir, 'small', saatler.join(', '));
    const sureAlani = metinEkle(satir, 'div', '');
    sureAlani.className = 'ziyaret-suresi';
    metinEkle(sureAlani, 'span', 'Kalış');
    const sure = document.createElement('input');
    Object.assign(sure, { type: 'number', min: '0', max: '720', step: '1', required: true,
      value: secilenDuraklar.get(kimlik) ?? '' });
    sure.setAttribute('aria-label', durak.ad + ' ziyaret süresi (dakika)');
    // Girilen ziyaret süresini rota seçimine işler.
    const sureyiYaz = () => {
      secilenDuraklar.set(kimlik, sure.validity.valid ? Number(sure.value) : null);
      rotayiSifirla();
      ozetiGuncelle();
    };
    sure.addEventListener('input', sureyiYaz);
    // Seçili durağın sırasını değiştiren işlem üretir.
    const kaydir = fark => () => {
      sure.value = Math.min(720, Math.max(0, (Number(sure.value) || 0) + fark));
      sureyiYaz();
    };
    simgeDugmesi(sureAlani, '−', durak.ad + ' için 15 dakika azalt', kaydir(-15));
    sureAlani.append(sure);
    simgeDugmesi(sureAlani, '+', durak.ad + ' için 15 dakika ekle', kaydir(15));
    metinEkle(sureAlani, 'span', 'dk');
    kaynakEkle(satir, durak.kaynak);
  }
}

// Rota ekranındaki sekmeleri etkinleştirir.
function sekmeleriKur() {
  const sekmeler = [oge('sekme-duraklar'), oge('sekme-rotam')];
  // Seçilen rota sekmesini açar.
  function ac(secilen) {
    for (const sekme of sekmeler) {
      const acik = sekme === secilen;
      sekme.setAttribute('aria-selected', String(acik));
      sekme.tabIndex = acik ? 0 : -1;
      oge(sekme.getAttribute('aria-controls')).hidden = !acik;
    }
  }
  for (const [sira, sekme] of sekmeler.entries()) {
    sekme.addEventListener('click', () => ac(sekme));
    sekme.addEventListener('keydown', olay => {
      if (!['ArrowLeft', 'ArrowRight'].includes(olay.key)) return;
      ac(sekmeler[1 - sira]);
      sekmeler[1 - sira].focus();
    });
  }
  // Paylaşılan bir rota açıldıysa önce seçili duraklar gösterilir.
  if (secilenDuraklar.size > 1) ac(sekmeler[1]);
}

// Saat ve gerekirse tarihi birlikte gösterir.
function zamanMetni(zaman) {
  return zaman.tarih === tarih.value ? zaman.saat : zaman.tarih + ' ' + zaman.saat;
}

// Her adımın saati solda, bilgisi hat çizgisinin sağında durur.
// Plan listesine zamanlı bir adım ekler.
function adimEkle(sinif, zaman) {
  const satir = metinEkle(sonuc, 'li', '');
  satir.className = sinif;
  metinEkle(satir, 'span', zaman).className = 'adim-saati';
  const bilgi = metinEkle(satir, 'div', '');
  bilgi.className = 'adim-bilgisi';
  return bilgi;
}

// Durağın ziyaret bilgilerini plana ekler.
function ziyaretEkle(durak) {
  const satir = adimEkle('rota-ziyaret', zamanMetni(durak.varis));
  metinEkle(satir, 'strong', durak.ad);
  metinEkle(satir, 'div', durak.ziyaretDurumu);
  if (durak.durakta_geciren_sure) {
    metinEkle(satir, 'div', `Ziyaret ${durak.durakta_geciren_sure} dk, ayrılış ${zamanMetni(durak.ayrilis)}`);
  }
  if (durak.not) metinEkle(satir, 'div', durak.not);
  kaynakEkle(satir, durak.kaynak);
}

// Rota formunun doldurulmasını denetler.
function gecerliSecim() {
  if (!tarih.value || !saat.value) {
    durum.textContent = 'Tarih ve başlangıç saatini gir.';
    return false;
  }
  if (secilenDuraklar.size < (baslangicKonumu ? 1 : 2)) {
    durum.textContent = baslangicKonumu ? 'En az bir ziyaret noktası seç.' : 'En az iki ziyaret noktası seç.';
    return false;
  }
  if ([...secilenDuraklar.values()].includes(null)) {
    durum.textContent = 'Ziyaret süreleri 0–720 arasında tam dakika olmalı.';
    return false;
  }
  return true;
}

// Harita ve metin planı API'nin aynı hesaplama sonucunu kullanır.
// Rota planını alıp haritaya ve listeye işler.
async function rotayiHazirla() {
  rotayiSifirla();
  const duraklar = [...secilenDuraklar].map(([kimlik, durakta_geciren_sure]) =>
    ({ id: durakDizini.get(kimlik).id, durakta_geciren_sure }));
  const yanit = await fetch('/api/rota', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ duraklar, tarih: tarih.value, baslangicSaati: saat.value, baslangicKonumu, tarifeKullan: oge('tarife-kullan').checked }),
  });
  const plan = await yanit.json();
  if (!yanit.ok) throw new Error(plan.hata ?? 'Rota hesaplanamadı.');
  for (const durak of plan.duraklar) {
    for (const adim of plan.adimlar.slice(durak.adimBaslangici, durak.adimBitisi)) {
      const kip = adim.tahmini ? 'tahmini' : (adim.ornek_tarife ? 'örnek tarife' : 'tarifeli');
      const yuruyus = adim.yuruyus_suresi > 0;
      const satir = adimEkle(yuruyus ? 'rota-yuruyus-adimi' : 'rota-arac-adimi',
        `${zamanMetni(adim.kalkis)}–${zamanMetni(adim.varis)}`);
      metinEkle(satir, 'strong', `${adim.arac} (${kip})`);
      if (yuruyus) {
        metinEkle(satir, 'div', `${adim.baslangicAdi} → ${adim.hedefAdi}`);
      } else {
        // Yaklaşık ulaşım bağlantılarında gezi noktası adını gerçek istasyon gibi göstermeyiz.
        metinEkle(satir, 'div', `Biniş: ${adim.binisDuragi ?? 'Durak belirtilmemiş'}`);
        metinEkle(satir, 'div', `İniş: ${adim.inisDuragi ?? 'Durak belirtilmemiş'}`);
        if (adim.binisDuragi !== adim.baslangicAdi || adim.inisDuragi !== adim.hedefAdi) {
          metinEkle(satir, 'div', `Rota noktaları: ${adim.baslangicAdi} → ${adim.hedefAdi}`);
        }
      }
      if (adim.aktarma_suresi || adim.bekleme_suresi) {
        const sureler = [];
        if (adim.aktarma_suresi) sureler.push(`Aktarma ${adim.aktarma_suresi} dk`);
        if (adim.bekleme_suresi) sureler.push(`Bekleme ${adim.bekleme_suresi} dk`);
        metinEkle(satir, 'div', sureler.join(', '));
      }
      kaynakEkle(satir, adim.kaynak);
    }
    ziyaretEkle(durak);
  }
  if (plan.uyari) {
    const satir = metinEkle(sonuc, 'li', plan.uyari);
    satir.className = 'rota-uyari';
    for (const sefer of plan.uygunOlmayanSeferler ?? []) {
      if (sefer.son_sefer) metinEkle(satir, 'div', `${sefer.arac}, son sefer ${zamanMetni(sefer.son_sefer)}`);
    }
  }
  rotaAdimSayisi = plan.adimlar.length;
  rotaNoktalari = [];
  for (const adim of plan.adimlar) {
    for (const [boylam, enlem] of adim.noktalar) {
      const onceki = rotaNoktalari.at(-1);
      if (onceki?.enlem !== enlem || onceki.boylam !== boylam) rotaNoktalari.push({ enlem, boylam });
    }
  }
  if (plan.adimlar.some(adim => !adim.geometri)) durum.textContent = 'Kesikli çizgiler şematik güzergâhı gösterir.';
  if (harita && rotaNoktalari.length > 1) {
    harita.rotaCiz(plan.adimlar);
    oynat.disabled = false;
  }
}

// İstanbul tarihini ve saatini forma yazar.
function baslangicZamaniniDoldur() {
  // Tarih ve saat tek bir andan okunur. Gece yarısında farklı günlere kaymaz.
  const bicim = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const parcalar = Object.fromEntries(bicim.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  if (!tarih.value) tarih.value = `${parcalar.year}-${parcalar.month}-${parcalar.day}`;
  if (!saat.value) saat.value = `${parcalar.hour}:${parcalar.minute}`;
}

// Konum alma ve kaldırma düğmelerini bağlar.
function konumSeceneginiKur() {
  konumDugmesi.addEventListener('click', () => {
    if (!navigator.geolocation) {
      konumDurumu.textContent = 'Bu tarayıcıda konum alınamıyor. Durak seçerek devam edebilirsin.';
      return;
    }
    konumDugmesi.disabled = true;
    konumuKaldir.disabled = true;
    konumDurumu.textContent = 'Konum alınıyor…';
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      baslangicKonumu = { enlem: coords.latitude, boylam: coords.longitude };
      rotayiSifirla();
      harita?.baslangiciGoster(baslangicKonumu);
      konumuKaldir.hidden = false;
      konumDugmesi.disabled = false;
      konumuKaldir.disabled = false;
      konumDurumu.textContent = 'Başlangıç konumun eklendi. İlk durağa yürüyüş süresi yaklaşık hesaplanır.';
    }, hata => {
      konumDugmesi.disabled = false;
      konumuKaldir.disabled = false;
      const mesaj = hata.code === 1 ? 'Konum izni verilmedi.' : 'Konum alınamadı.';
      konumDurumu.textContent = mesaj + (baslangicKonumu
        ? ' Önceki başlangıç konumun kullanılmaya devam ediyor.' : ' Durak seçerek devam edebilirsin.');
    }, { timeout: 10000, maximumAge: 0 });
  });
  konumuKaldir.addEventListener('click', () => {
    baslangicKonumu = undefined;
    harita?.baslangiciGoster();
    rotayiSifirla();
    konumuKaldir.hidden = true;
    konumDurumu.textContent = 'Başlangıç konumu kaldırıldı.';
    konumDugmesi.focus();
  });
}

// Durak kataloğunu ve rota ekranını başlatır.
async function baslat() {
  const yanit = await fetch('/api/duraklar');
  if (!yanit.ok) throw new Error('Duraklar yüklenemedi.');
  katalog = await yanit.json();
  durakDizini = new Map(katalog.duraklar.map(nokta => [nokta.kimlik, nokta]));
  // Paylaşılan rota, durakları yazarın seçtiği sırada planlayıcıya aktarır.
  const parametreler = new URLSearchParams(location.search);
  const kimlikler = (parametreler.get('duraklar') ?? parametreler.get('durakId') ?? '').split(',').slice(0, 30);
  for (const id of kimlikler) {
    const aday = katalog.duraklar.find(durak => String(durak.id) === id);
    if (!aday) continue;
    if (aday.bolge !== 'Tarihi Yarımada') kapsam.value = 'istanbul';
    secilenDuraklar.set(aday.kimlik, 0);
  }
  baslangicZamaniniDoldur();
  harita = haritayiKur(oge('istanbul-haritasi'), katalog.haritaAyarlari);
  harita?.duraklariGoster(gorunenDuraklar(), secimiDegistir);
  harita?.secimiGoster(secilenDuraklar);
  if (!harita) oge('harita-durumu').textContent = 'Harita yüklenemedi. Rota listesini kullanabilirsin.';
  konumSeceneginiKur();
  sekmeleriKur();
  oge('durak-ara').addEventListener('input', () => { durakListesi.scrollTop = 0; duraklariListele(); });
  durakListesi.addEventListener('scroll', araligiGuncelle, { passive: true });
  new ResizeObserver(araligiGuncelle).observe(durakListesi);
  oge('durak-yukari').addEventListener('click', () => duraklariKaydir(-1));
  oge('durak-asagi').addEventListener('click', () => duraklariKaydir(1));
  kapsamAlani.addEventListener('change', () => {
    secilenDuraklar.clear();
    rotayiSifirla();
    seciliTur = '';
    kartlariKur();
    duraklariListele();
    harita?.duraklariGoster(gorunenDuraklar(), secimiDegistir);
    harita?.secimiGoster(secilenDuraklar);
  });
  for (const alan of [tarih, saat, oge('tarife-kullan')]) alan.addEventListener('change', rotayiSifirla);
  oge('rota-goster').addEventListener('click', async () => {
    if (!gecerliSecim()) return;
    try { await gecisleCalistir(rotayiHazirla); }
    catch (hata) { durum.textContent = hata.message || 'Rota hesaplanamadı.'; }
  });
  oynat.addEventListener('click', () => harita.karakteriOynat(rotaNoktalari, karakter, rotaAdimSayisi));
  kartlariKur();
  duraklariListele();
}

// Kısa hazırlık ekranı veri yüklemesini ve plan oluşumunu aynı karakterle gösterir.
// İşlem sürerken hazırlık ekranını gösterir.
async function gecisleCalistir(islem) {
  gecis.hidden = false;
  planlayici.inert = true;
  const animasyonSuresi = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1000;
  try {
    await Promise.all([Promise.resolve().then(islem), new Promise(coz => setTimeout(coz, animasyonSuresi))]);
  } finally {
    gecis.hidden = true;
    planlayici.inert = false;
  }
}

gecisleCalistir(baslat).catch(() => {
  durum.textContent = 'Ziyaret noktaları yüklenemedi. Sayfayı yeniden açmayı dene.';
});
