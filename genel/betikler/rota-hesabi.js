// Planlayıcı İstanbul yerel saatini gün içindeki dakika olarak işler.
// Saat metnini gün içindeki dakikaya çevirir.
export function dakikayaCevir(saat) {
  const [saatKismi, dakikaKismi] = saat.split(':').map(Number);
  return saatKismi * 60 + dakikaKismi;
}

// Dakika sayısını saat metnine dönüştürür.
export function saatBicimle(dakika) {
  if (dakika >= 1440) return 'ertesi gün';
  return [Math.floor(dakika / 60), dakika % 60].map(deger => String(deger).padStart(2, '0')).join(':');
}

// Planlanan zamanda durağın ziyaret durumunu belirler.
export function ziyaretDurumu(durak, tarih, varis) {
  if (varis >= 1440) return 'Aynı gün içinde ulaşılamıyor.';
  const haftaGunu = new Date(tarih + 'T12:00:00Z').getUTCDay();
  // Özel açık tarihler haftalık kapanıştan önce, gişe saati ise müze kapanışından ayrı değerlendirilir.
  const ayGun = tarih.slice(5);
  const haftalikKapali = durak.kapaliGunler?.includes(haftaGunu) && !durak.acikTarihler?.includes(ayGun);
  // Özel kapanış tarihinde gişe saati varsa kapanış o saatte, yoksa gün başında uygulanır.
  const ozelKapali = durak.kapanisTarihi === tarih && (!durak.giseKapanisi || varis >= dakikayaCevir(durak.giseKapanisi));
  const hizmetGunleri = String(durak.hizmetGunu ?? '').split(',')
    .map(Number).filter(gun => gun >= 1 && gun <= 7);
  const hizmetDisi = hizmetGunleri.length && !hizmetGunleri.includes(haftaGunu || 7) && !durak.acikTarihler?.includes(ayGun);
  if (ozelKapali || haftalikKapali || hizmetDisi || durak.kapaliTarihler?.includes(ayGun)) {
    return 'Bu tarihte kapalı.';
  }

  if (durak.giseAcilisi && varis < dakikayaCevir(durak.giseAcilisi)) {
    return `Gişe açılışından önce varış (${durak.giseAcilisi}).`;
  }
  const saatler = (haftaGunu === 5 && durak.saatler?.cuma) || (haftaGunu === 0 && durak.saatler?.pazar) || durak.saatler?.normal;
  if (saatler && varis >= dakikayaCevir(saatler[1])) return `Varışta kapalı. Kapanış ${saatler[1]}.`;
  if (durak.giseKapanisi && varis >= dakikayaCevir(durak.giseKapanisi)) {
    return `Varışta gişe kapalı (${durak.giseKapanisi}).`;
  }
  if (!saatler && durak.sonGiris && varis > dakikayaCevir(durak.sonGiris)) {
    return `Son giriş geçmiş (${durak.sonGiris}).`;
  }
  if (!saatler && durak.kapanisTarihi === tarih && durak.giseKapanisi) {
    return `Ziyaret yapılabilir. Gişe kapanışı ${durak.giseKapanisi}.`;
  }
  if (!saatler && durak.giseAcilisi) return `Gişe saatleri ${durak.giseAcilisi}–${durak.giseKapanisi}.`;
  if (!saatler && durak.tur === 'sehir') return 'Şehir merkezi. Mekânların saatleri ayrı değerlendirilir.';
  if (!saatler) return durak.tur === 'semt' ? 'Açık alan. İşletme saatleri değişebilir.' : 'Ziyaret saati doğrulaması bekleniyor.';

  const [acilis, kapanis, sonGiris] = saatler;
  const saatMetni = `Açık ${acilis}–${kapanis}${sonGiris ? `, son giriş ${sonGiris}` : ''}.`;
  if (varis < dakikayaCevir(acilis)) return `Açılıştan önce varış. ${saatMetni}`;
  if ((sonGiris ?? durak.sonGiris) && varis > dakikayaCevir(sonGiris ?? durak.sonGiris)) return `Son giriş geçmiş. ${saatMetni}`;
  return saatMetni;
}

// Bağlantılardan komşuluk listesi kurar.
export function komsulukOlustur(baglantilar, tarifeler) {
  const komsuluk = new Map();
  // Bağlantıyı rota ağına ekler.
  function ekle(baglanti) {
    const kenarlar = komsuluk.get(baglanti.baslangic) ?? [];
    kenarlar.push(baglanti);
    komsuluk.set(baglanti.baslangic, kenarlar);
  }

  for (const baglanti of baglantilar) {
    ekle(baglanti);
    ekle({ ...baglanti, baslangic: baglanti.hedef, hedef: baglanti.baslangic });
  }
  tarifeler.forEach(ekle);
  return komsuluk;
}

// Her adımda en erken erişilen noktayı işler ve tarifeli seferde beklemeyi hesaba katar.
// En erken varış sağlayan rotayı arar.
export function enErkenRota(komsuluk, baslangic, hedef, dakika, tarifeKullan) {
  const bekleyenler = new Map([[baslangic, { varis: dakika, adimlar: [] }]]);
  const islenenler = new Set();

  while (bekleyenler.size > 0) {
    const [kimlik, plan] = [...bekleyenler].reduce((enIyi, aday) => aday[1].varis < enIyi[1].varis ? aday : enIyi);
    if (kimlik === hedef) return plan;

    bekleyenler.delete(kimlik);
    islenenler.add(kimlik);
    for (const baglanti of komsuluk.get(kimlik) ?? []) {
      if (islenenler.has(baglanti.hedef)) continue;
      let kalkis = plan.varis;
      let varis = kalkis + baglanti.dakika;
      if (baglanti.seferler) {
        if (!tarifeKullan) continue;
        const sefer = baglanti.seferler.find(([saat]) => dakikayaCevir(saat) >= kalkis);
        if (!sefer) continue;
        [kalkis, varis] = sefer.map(dakikayaCevir);
      }
      if (varis >= (bekleyenler.get(baglanti.hedef)?.varis ?? Infinity)) continue;
      const adim = { ...baglanti, kalkis, varis };
      bekleyenler.set(baglanti.hedef, { varis, adimlar: [...plan.adimlar, adim] });
    }
  }

  return null;
}
