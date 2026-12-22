import { test as sinama } from 'node:test';
import dogrula from 'node:assert/strict';
import { rotaOptimizasyon } from '../kaynak/modules/rotaOptimizasyon.js';
import { ziyaretSureHesapla } from '../kaynak/modules/ziyaretSureHesapla.js';
import { ziyaretKuraliDogrulama } from '../kaynak/modules/ziyaretKuraliDogrulama.js';
import { koordinatGecerliMi, kategoriGrubu } from '../kaynak/modules/durak-dogrulama.js';

sinama('Optimizasyon ilk durağı korur ve daha uzun bir sıra üretmez', () => {
  const duraklar = [{ id: 1, enlem: 41, boylam: 29 }, { id: 2, enlem: 41.3, boylam: 29 },
    { id: 3, enlem: 41.1, boylam: 29 }, { id: 4, enlem: 41.2, boylam: 29 }];
  const sonuc = rotaOptimizasyon(duraklar);
  dogrula.deepEqual(sonuc.duraklar, [1, 3, 4, 2]);
  dogrula.equal(sonuc.yontem, 'held-karp');
  dogrula(sonuc.mesafe_km < sonuc.ilk_mesafe_km);
  const buyuk = rotaOptimizasyon(Array.from({ length: 14 }, (_, sira) =>
    ({ id: sira + 1, enlem: 41 + (sira % 3) / 20, boylam: 29 + sira / 100 })));
  dogrula.equal(buyuk.yontem, 'en-yakin-ve-2-opt');
  dogrula.equal(buyuk.duraklar[0], 1);
  dogrula.equal(new Set(buyuk.duraklar).size, 14);
  dogrula(buyuk.mesafe_km <= buyuk.ilk_mesafe_km);
});

sinama('Ziyaret kuralı kapanışı, son girişi ve takvim hatalarını denetler', () => {
  const durak = { saatler: { normal: ['09:00', '18:00', '17:00'] }, kapaliGunler: [1] };
  dogrula.match(ziyaretKuraliDogrulama(durak, '2026-12-05', '14:00'), /Açık/);
  dogrula.match(ziyaretKuraliDogrulama(durak, '2026-12-05', '17:10'), /Son giriş geçmiş/);
  dogrula.match(ziyaretKuraliDogrulama(durak, '2026-12-07', '14:00'), /kapalı/);
  dogrula.throws(() => ziyaretKuraliDogrulama(durak, '2026-02-30', '14:00'));
});

sinama('Süreler, koordinatlar ve kategoriler doğru türde olmalı', () => {
  dogrula.equal(ziyaretSureHesapla(30), 30);
  for (const deger of [-1, 1.5, 721, '30']) dogrula.throws(() => ziyaretSureHesapla(deger));
  dogrula(koordinatGecerliMi([41.0075, 28.9758]));
  dogrula(!koordinatGecerliMi([41, 181]));
  dogrula.equal(kategoriGrubu('cami', { ayrintili: true }), 'tarihi');
  dogrula.equal(kategoriGrubu('cami'), null);
});
