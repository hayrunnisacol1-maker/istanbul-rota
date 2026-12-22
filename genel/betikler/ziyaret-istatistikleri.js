const bicim = new Intl.NumberFormat('tr-TR');
const sayaclar = [
  ['/api/ziyaretci-sayaci', { toplam: 'toplam-ziyaret', goruntuleme_toplam: 'toplam-goruntuleme' }],
  ['/api/cevrimici-kullanicilar', { sayi: 'cevrimici-kullanici' }],
];

// İlgili sayaç değerlerini ekranda yeniler.
async function sayaciGuncelle([yol, alanlar]) {
  try {
    const yanit = await fetch(yol, { credentials: 'omit' });
    if (!yanit.ok) return;
    const veri = await yanit.json();
    for (const [alan, kimlik] of Object.entries(alanlar)) {
      document.getElementById(kimlik).textContent = bicim.format(veri[alan]);
    }
  } catch {
    // Geçici bağlantı hatasında ekranda son başarılı sayı kalır.
  }
}

// Ziyaret sayaçlarını eşzamanlı yeniler.
function guncelle() {
  sayaclar.forEach(sayaciGuncelle);
}

guncelle();
setInterval(guncelle, 5 * 60 * 1000);
