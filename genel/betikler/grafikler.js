// İpucu kutusu fareyi izler. Dokunmatik ekranda dokunulan işaretin değerini gösterir.
const ipucu = document.getElementById('grafik-ipucu');
const izgara = document.querySelector('.analiz-izgara');

// Grafikte seçilen değerin ipucunu gösterir.
function goster(olay) {
  const isaret = olay.target.closest('[data-ipucu]');
  ipucu.hidden = !isaret;
  if (!isaret) return;
  ipucu.textContent = isaret.dataset.ipucu;
  const kenar = ipucu.offsetWidth / 2 + 8;
  const x = Math.min(innerWidth - kenar, Math.max(kenar, olay.clientX));
  const y = olay.clientY < 80 ? olay.clientY + 28 : olay.clientY - ipucu.offsetHeight - 14;
  ipucu.style.transform = `translate(${x}px, ${y}px) translateX(-50%)`;
}

for (const tur of ['pointermove', 'pointerdown']) izgara?.addEventListener(tur, goster);
izgara?.addEventListener('pointerleave', () => { ipucu.hidden = true; });
addEventListener('scroll', () => { ipucu.hidden = true; }, { passive: true });
