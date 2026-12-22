// İlk durağı sabit tutan açık TSP. Gezi, başlangıç noktasına geri dönmez.
// İki koordinat arasındaki mesafeyi hesaplar.
export function uzaklikKm(ilk, son) {
  // Açıyı dereceden radyana dönüştürür.
  const radyan = derece => derece * Math.PI / 180;
  const enlem = radyan(son.enlem - ilk.enlem);
  const boylam = radyan(son.boylam - ilk.boylam);
  const oran = Math.sin(enlem / 2) ** 2 +
    Math.cos(radyan(ilk.enlem)) * Math.cos(radyan(son.enlem)) * Math.sin(boylam / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, oran)));
}

// En kısa durak sırasını kesin olarak hesaplar.
function kesinSira(mesafeler) {
  const adet = mesafeler.length;
  const tumu = (1 << adet) - 1;
  const maliyet = new Float64Array((tumu + 1) * adet).fill(Infinity);
  const onceki = new Int16Array(maliyet.length).fill(-1);
  maliyet[adet] = 0;
  // Her bit maskesi ziyaret edilen durakları, ikinci indeks son durağı gösterir.
  for (let maske = 1; maske <= tumu; maske += 2) {
    for (let son = 0; son < adet; son++) {
      const hucre = maske * adet + son;
      if (!Number.isFinite(maliyet[hucre])) continue;
      for (let aday = 1; aday < adet; aday++) {
        if (maske & (1 << aday)) continue;
        const hedef = (maske | (1 << aday)) * adet + aday;
        const sure = maliyet[hucre] + mesafeler[son][aday];
        if (sure < maliyet[hedef]) {
          maliyet[hedef] = sure;
          onceki[hedef] = son;
        }
      }
    }
  }
  let son = 0;
  for (let aday = 1; aday < adet; aday++) {
    if (maliyet[tumu * adet + aday] < maliyet[tumu * adet + son]) son = aday;
  }
  const sira = [];
  let maske = tumu;
  while (son >= 0) {
    sira.push(son);
    const bas = onceki[maske * adet + son];
    maske ^= 1 << son;
    son = bas;
  }
  return sira.reverse();
}

// Büyük rota için kısa bir sıra tahmin eder.
function yaklasikSira(mesafeler, toplam) {
  const kalan = new Set(mesafeler.keys());
  kalan.delete(0);
  const sira = [0];
  while (kalan.size) {
    const uzaklik = mesafeler[sira.at(-1)];
    const enYakin = [...kalan].reduce((iyi, aday) => uzaklik[aday] < uzaklik[iyi] ? aday : iyi);
    sira.push(enYakin);
    kalan.delete(enYakin);
  }
  // Büyük listelerde komşu bağlantıları ters çevirerek daha kısa bir sıra ararız.
  for (let tur = 0; tur < 5; tur++) {
    let gelisti = false;
    for (let ilk = 1; ilk < sira.length - 1; ilk++) {
      for (let son = ilk + 1; son < sira.length; son++) {
        const aday = [...sira.slice(0, ilk), ...sira.slice(ilk, son + 1).reverse(), ...sira.slice(son + 1)];
        if (toplam(aday) + 1e-9 < toplam(sira)) {
          sira.splice(ilk, son - ilk + 1, ...aday.slice(ilk, son + 1));
          gelisti = true;
        }
      }
    }
    if (!gelisti) break;
  }
  return sira;
}

// Durakların daha kısa ziyaret sırasını bulur.
export function rotaOptimizasyon(duraklar) {
  const mesafeler = duraklar.map(ilk => duraklar.map(son => uzaklikKm(ilk, son)));
  const ilkSira = [...mesafeler.keys()];
  // Sıradaki duraklar arasındaki mesafeleri toplar.
  const toplam = sira => sira.slice(1).reduce((km, son, indis) => km + mesafeler[sira[indis]][son], 0);
  const kesin = duraklar.length <= 12;
  const aday = kesin ? kesinSira(mesafeler) : yaklasikSira(mesafeler, toplam);
  const sira = toplam(aday) <= toplam(ilkSira) ? aday : ilkSira;
  return { duraklar: sira.map(indis => duraklar[indis].id), mesafe_km: Number(toplam(sira).toFixed(3)),
    ilk_mesafe_km: Number(toplam(ilkSira).toFixed(3)), yontem: kesin ? 'held-karp' : 'en-yakin-ve-2-opt',
    olcut: 'kus-ucusu-mesafe', baslangic_sabit: true };
}
