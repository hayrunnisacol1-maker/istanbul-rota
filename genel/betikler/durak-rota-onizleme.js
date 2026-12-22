const form = document.getElementById('durak-rota-formu');
if (form) {
  const tarih = document.getElementById('durak-rota-tarih');
  const sonuc = document.getElementById('durak-rota-sonuc');
  const dugme = form.querySelector('button');
  tarih.value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date());

  // Kısa önizleme, tam haritanın kullandığı rota API’sinden aynı varış kuralını alır.
  // Duraklar arasındaki rota önizlemesini getirir.
  form.addEventListener('submit', async olay => {
    olay.preventDefault();
    dugme.disabled = true;
    sonuc.textContent = 'Rota hesaplanıyor…';
    try {
      const sorgu = new URLSearchParams({
        duraklar: form.dataset.durakId + ',' + document.getElementById('durak-rota-hedef').value,
        baslangicSaati: document.getElementById('durak-rota-saat').value, tarih: tarih.value,
      });
      const yanit = await fetch('/api/rota?' + sorgu);
      const plan = await yanit.json();
      if (!yanit.ok) throw new Error(plan.hata ?? 'Rota hesaplanamadı.');
      if (!plan.tamamlandi) {
        sonuc.textContent = plan.uyari;
        return;
      }
      const hedef = plan.duraklar.at(-1);
      sonuc.textContent = `${hedef.ad} · ${hedef.varis.tarih} ${hedef.varis.saat} · ${hedef.ziyaretDurumu}`;
    } catch (hata) { sonuc.textContent = hata.message; }
    finally { dugme.disabled = false; }
  });
}
