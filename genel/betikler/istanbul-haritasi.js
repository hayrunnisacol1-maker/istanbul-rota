// Noktanın enlem ve boylam çiftini verir.
function koordinat(nokta) {
  return [nokta.enlem, nokta.boylam];
}

// Çizimler gerçek koordinatlara sabitlenir. Rota çizgisi ulaşım ağının şematik önizlemesidir.
// Leaflet haritasını ve katmanlarını kurar.
export function haritayiKur(oge, ayarlar) {
  const yaprak = window.L;
  if (!yaprak) return null;

  const harita = yaprak.map(oge).setView(koordinat(ayarlar.merkez), ayarlar.yakinlik);
  // Sokak ve kıyı verisi OpenStreetMap altlığından gelir. Ziyaret noktaları ayrı katmanda kalır.
  yaprak.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    className: 'sade-harita-altligi',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(harita);

  const durakKatmani = yaprak.layerGroup().addTo(harita);
  const rotaKatmani = yaprak.layerGroup().addTo(harita);
  const durakIsaretcileri = new Map();
  let animasyon = 0;
  let baslangicIsaretcisi;

  // Rota çizgisini ve animasyonunu kaldırır.
  function rotayiTemizle() {
    cancelAnimationFrame(animasyon);
    rotaKatmani.clearLayers();
  }

  return {
    // Leaflet haritasının ekran boyutunu yeniler.
    boyutuYenile() {
      harita.invalidateSize();
    },
    // Fotoğraflı durak işaretçilerini haritaya ekler.
    duraklariGoster(duraklar, sec) {
      durakKatmani.clearLayers();
      durakIsaretcileri.clear();
      if (!duraklar.length) return;
      for (const durak of duraklar) {
        const cizim = document.createElement('span');
        cizim.className = 'durak-cizimi ' + durak.tur;
        if (durak.onizleme) {
          const resim = document.createElement('img');
          resim.src = durak.onizleme;
          resim.alt = '';
          resim.loading = 'lazy';
          resim.referrerPolicy = 'no-referrer';
          resim.addEventListener('error', () => resim.remove(), { once: true });
          cizim.classList.add('durak-fotografli');
          cizim.append(resim);
        }
        const ipucu = document.createElement('span');
        ipucu.textContent = durak.ad;
        const simge = yaprak.divIcon({ html: cizim, className: '', iconSize: [30, 30], iconAnchor: [15, 15] });
        // Kart galeriye gider. Rota seçimi kartın dışındaki ayrı düğmeden yapılır.
        const kart = document.createElement('div');
        const galeri = document.createElement('a');
        galeri.className = 'harita-galeri-karti';
        galeri.href = '/durak/' + encodeURIComponent(durak.slug) + '/galeri';
        if (durak.onizleme) {
          const onizleme = document.createElement('img');
          onizleme.src = durak.onizleme;
          onizleme.alt = '';
          onizleme.referrerPolicy = 'no-referrer';
          onizleme.addEventListener('error', () => onizleme.remove(), { once: true });
          galeri.append(onizleme);
        }
        const ad = document.createElement('strong');
        ad.textContent = durak.ad;
        galeri.append(ad, document.createTextNode('Fotoğrafları aç'));
        const secim = document.createElement('button');
        secim.type = 'button';
        secim.textContent = 'Rota seçimini değiştir';
        secim.addEventListener('click', () => sec(durak.kimlik));
        kart.append(galeri, secim);
        const isaretci = yaprak.marker(koordinat(durak), { icon: simge, title: durak.ad, alt: durak.ad })
          .addTo(durakKatmani).bindTooltip(ipucu).bindPopup(kart, { minWidth: 190 });
        durakIsaretcileri.set(durak.kimlik, { isaretci, secim });

      }
      harita.fitBounds(duraklar.map(koordinat), { padding: [24, 24], maxZoom: 15 });
    },
    // Seçili durakları haritada vurgular.
    secimiGoster(secilenDuraklar, yeniSecim) {
      // Mevcut fotoğraf imlecini işaretle. Galeri açılır penceresi aynı imleçte kalır.
      for (const [kimlik, { isaretci, secim }] of durakIsaretcileri) {
        const secili = secilenDuraklar.has(kimlik);
        isaretci.getElement()?.classList.toggle('secili-durak-isaretcisi', secili);
        isaretci.setZIndexOffset(secili ? 1000 : 0);
        secim.textContent = secili ? 'Rotadan çıkar' : 'Rotaya ekle';
      }
      const hedef = durakIsaretcileri.get(yeniSecim)?.isaretci.getLatLng();
      if (hedef && !harita.getBounds().pad(-0.08).contains(hedef)) {
        harita.panTo(hedef, { animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
      }
    },
    // Kullanıcı konumunu haritada işaretler.
    baslangiciGoster(konum) {
      baslangicIsaretcisi?.remove();
      baslangicIsaretcisi = undefined;
      if (!konum) return;
      // Başlangıç noktası rota çizgisi yeniden hesaplanırken haritada kalır.
      const simge = yaprak.divIcon({ className: 'rota-konum-isaretcisi', iconSize: [20, 20], iconAnchor: [10, 10] });
      baslangicIsaretcisi = yaprak.marker(koordinat(konum), { icon: simge, title: 'Başlangıç konumun' })
        .addTo(harita).bindTooltip('Başlangıç konumun');
      harita.panTo(koordinat(konum), { animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches });
    },
    rotayiTemizle,
    // Rota adımlarının çizgilerini oluşturur.
    rotaCiz(adimlar) {
      rotayiTemizle();
      const konumlar = [];
      for (const adim of adimlar) {
        const parca = adim.noktalar.map(([boylam, enlem]) => [enlem, boylam]);
        konumlar.push(...parca);
        const stil = { color: '#2563eb', weight: 6, className: 'istanbul-rota-cizgisi' };
        if (adim.geometri) yaprak.geoJSON(adim.geometri, { style: stil }).addTo(rotaKatmani);
        else yaprak.polyline(parca, { ...stil, dashArray: '7 6' }).addTo(rotaKatmani);
      }
      if (konumlar.length) harita.fitBounds(konumlar, { padding: [32, 32], maxZoom: 16 });
    },
    // Karakteri hesaplanan güzergâhta hareket ettirir.
    karakteriOynat(noktalar, karakter, adimSayisi) {
      cancelAnimationFrame(animasyon);
      rotaKatmani.eachLayer(katman => {
        if (katman instanceof yaprak.Marker) rotaKatmani.removeLayer(katman);
      });
      const konumlar = noktalar.map(koordinat);
      const cizim = document.createElement('span');
      cizim.className = 'karakter ' + karakter;
      // Harita koordinatı görselin merkezine değil, ayakların bastığı noktaya bağlanır.
      const boyut = karakter === 'kadin' ? 64 : 68;
      const simge = yaprak.divIcon({
        html: cizim,
        className: 'harita-karakter',
        iconSize: [boyut, boyut],
        iconAnchor: [boyut / 2, Math.round(boyut * 0.96)],
      });
      const isaretci = yaprak.marker(konumlar[0], { icon: simge, interactive: false }).addTo(rotaKatmani);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        isaretci.setLatLng(konumlar.at(-1));
        return;
      }

      // En yakın sekiz çizim yönü enlem ve boylam farkından seçilir.
      // Hareket yönüne uygun karakter çizimini seçer.
      function yonuGoster(ilk, son) {
        const dogu = (son[1] - ilk[1]) * Math.cos(ilk[0] * Math.PI / 180);
        const guney = ilk[0] - son[0];
        cizim.dataset.yon = String((Math.round(Math.atan2(dogu, guney) / (Math.PI / 4)) + 8) % 8);
      }
      yonuGoster(konumlar[0], konumlar[1]);
      // Ayrıntılı geometride çok sayıda köşe olabilir. Toplam süre ulaşım adımına bağlı kalır.
      const parcaSuresi = (1800 * adimSayisi) / (konumlar.length - 1);
      const baslangicAni = performance.now();
      // Karakteri bir animasyon karesi ilerletir.
      function kare(an) {
        const ilerleme = Math.min((an - baslangicAni) / parcaSuresi, konumlar.length - 1);
        const sira = Math.min(Math.floor(ilerleme), konumlar.length - 2);
        const oran = ilerleme - sira;
        const [ilk, son] = [konumlar[sira], konumlar[sira + 1]];
        yonuGoster(ilk, son);
        isaretci.setLatLng(ilk.map((deger, eksen) => deger + (son[eksen] - deger) * oran));
        if (ilerleme < konumlar.length - 1) animasyon = requestAnimationFrame(kare);
      }
      animasyon = requestAnimationFrame(kare);
    },
  };
}
