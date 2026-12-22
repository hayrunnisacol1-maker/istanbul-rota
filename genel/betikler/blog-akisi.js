const akis = document.querySelector('#akis[data-otomatik]');
if (akis) {
  let onceki;
  let bekleniyor = false;
  // Kullanıcı eski paylaşımları okuyorsa veya sekme açık değilse akış kendiliğinden değişmez.
  // Akışı güncel gönderilerle yeniler.
  async function akisiYenile() {
    if (document.hidden || bekleniyor || akis.contains(document.activeElement)) return;
    bekleniyor = true;
    try {
      const yanit = await fetch('/blog/akis?sekme=' + encodeURIComponent(akis.dataset.sekme ?? ''), { cache: 'no-store' });
      if (!yanit.ok) return;
      const icerik = await yanit.text();
      if (icerik !== onceki && !akis.contains(document.activeElement)) {
        akis.innerHTML = icerik; // Sunucu, kullanıcı girdilerini EJS ile kaçışlar.
        onceki = icerik;
      }
    } catch {
      // Bağlantı kesilirse son görülen akış ekranda kalır.
    } finally { bekleniyor = false; }
  }
  setInterval(akisiYenile, 15000);
}

const rotaFormu = document.getElementById('akis-formu');
if (rotaFormu) {
  const secim = document.getElementById('akis-rota-durak');
  const liste = document.getElementById('akis-rota-sirasi');
  const veri = document.getElementById('akis-rota-verisi');
  const ekle = document.getElementById('akis-rota-ekle');
  const sira = new Map();
  // Seçilen rota duraklarını arayüzde yeniler.
  function guncelle() {
    veri.value = [...sira.keys()].join(',');
    ekle.disabled = sira.size >= 30 || sira.has(secim.value);
    liste.replaceChildren();
    for (const [id, isim] of sira) {
      const satir = document.createElement('li');
      const cikar = document.createElement('button');
      cikar.type = 'button';
      cikar.className = 'ikincil';
      cikar.textContent = 'Çıkar';
      cikar.setAttribute('aria-label', isim + ' durağını çıkar');
      cikar.addEventListener('click', () => { sira.delete(id); guncelle(); });
      satir.append(isim + ' ', cikar);
      liste.append(satir);
    }
  }
  secim.addEventListener('change', guncelle);
  ekle.addEventListener('click', () => { sira.set(secim.value, secim.selectedOptions[0].text); guncelle(); });
  rotaFormu.addEventListener('submit', event => {
    if (sira.size === 1) {
      event.preventDefault();
      secim.setCustomValidity('Rota için ikinci durağı da ekleyin.');
      secim.reportValidity();
      secim.setCustomValidity('');
    }
  });
}

// Paylaşım formu ayrı pencerede açılır. Pencere kapanınca yazılanlar silinmez.
const pencere = document.getElementById('paylas');
if (pencere) {
  // Yeni gönderi penceresini açar.
  const ac = () => { if (!pencere.open) pencere.showModal(); };
  // Bağlantı istiyorsa paylaşım penceresini açar.
  const adrestenAc = () => { if (location.hash === '#paylas') ac(); };
  document.getElementById('gonderi-ac').addEventListener('click', ac);
  for (const kimlik of ['gonderi-kapat', 'gonderi-vazgec']) {
    document.getElementById(kimlik).addEventListener('click', () => pencere.close());
  }
  // Basma ve bırakma pencerenin dışında olmalı. Metin seçerken dışarı kaymak pencereyi kapatmaz.
  let disaridaBasildi = false;
  pencere.addEventListener('pointerdown', olay => { disaridaBasildi = olay.target === pencere; });
  pencere.addEventListener('click', olay => { if (disaridaBasildi && olay.target === pencere) pencere.close(); });
  pencere.addEventListener('close', () => {
    if (location.hash === '#paylas') history.replaceState(null, '', location.pathname + location.search);
  });
  window.addEventListener('hashchange', adrestenAc);
  if ('hemenAc' in pencere.dataset) ac();
  adrestenAc();

  const dosya = pencere.querySelector('input[type="file"]');
  const onizleme = document.getElementById('fotograf-onizleme');
  dosya.addEventListener('change', () => {
    if (onizleme.src) URL.revokeObjectURL(onizleme.src);
    const [fotograf] = dosya.files;
    onizleme.hidden = !fotograf;
    if (fotograf) onizleme.src = URL.createObjectURL(fotograf);
    else onizleme.removeAttribute('src');
    document.getElementById('fotograf-adi').textContent = fotograf ? fotograf.name : 'Fotoğraf ekle';
  });
}
