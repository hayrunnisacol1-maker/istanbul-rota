import { rotaKullaniminiKaydet } from '../modules/yonetim-istatistikleri.js';
import { Router } from 'express';
import { Durak } from '../modeller/modeller.js';
import { rotaHesapla } from '../modules/rotaHesapla.js';
import { rotaOptimizasyon } from '../modules/rotaOptimizasyon.js';
import { tahminiSureHesapla } from '../modules/tahminiSureHesapla.js';
import { apiIslemi } from '../hizmetler/apiGecidi.js';

export const rotaApiRotalari = Router();
// Virgüllü durak listesini diziye çevirir.
const durakDizisi = duraklar => typeof duraklar === 'string' ? duraklar.split(',') : duraklar;
// Rota girdisini sorgudan veya gövdeden okur.
const girdiAl = istek => istek.method === 'GET' ? istek.query : istek.body ?? {};
// HTTP durumlu uygulama hatası oluşturur.
const hata = (durum, mesaj) => Object.assign(new Error(mesaj), { durum });

// Rota planını hesaplayıp JSON olarak sunar.
async function hesapla(istek, yanit) {
  const girdi = girdiAl(istek);
  const { tarih, baslangicSaati, tarifeKullan, durakta_geciren_sure, baslangicKonumu } = girdi;
  const tarife = tarifeKullan === 'true' ? true : tarifeKullan === 'false' ? false : tarifeKullan;
  const plan = await rotaHesapla(durakDizisi(girdi.duraklar), baslangicSaati, tarih,
    { tarifeKullan: tarife, varsayilanSure: durakta_geciren_sure, baslangicKonumu });
  if (istek.method === 'POST' && plan.tamamlandi && plan.duraklar.length >= 2) {
    await rotaKullaniminiKaydet(plan);
  }
  yanit.set('Cache-Control', 'no-store').json(plan);
}

// Seçili durakları en kısa sıra için düzenler.
async function optimizeEt(istek, yanit) {
  const secim = durakDizisi(girdiAl(istek).duraklar);
  if (!Array.isArray(secim) || secim.length < 2 || secim.length > 30 ||
      secim.some(id => !['number', 'string'].includes(typeof id) || !/^[1-9]\d{0,9}$/.test(String(id)) || Number(id) > 4294967295)) {
    throw hata(400, 'Optimizasyon için 2–30 durak kimliği gerekli.');
  }
  const kimlikler = secim.map(Number);
  if (new Set(kimlikler).size !== kimlikler.length) throw hata(400, 'Duraklar benzersiz olmalı.');
  const duraklar = await Durak.findAll({ where: { id: kimlikler, aktarma_mi: false } });
  if (duraklar.length !== kimlikler.length) throw hata(404, 'Ziyaret noktası bulunamadı.');
  const dizin = new Map(duraklar.map(durak => [durak.id, durak]));
  yanit.json(rotaOptimizasyon(kimlikler.map(id => dizin.get(id))));
}

rotaApiRotalari.get('/rota', apiIslemi(hesapla));
rotaApiRotalari.post('/rota', apiIslemi(hesapla));
rotaApiRotalari.get('/rota/optimizasyon', apiIslemi(optimizeEt));
rotaApiRotalari.post('/rota/optimizasyon', apiIslemi(optimizeEt));
// Rotanın tahmini toplam süresini döndürür.
rotaApiRotalari.get('/rota/tahmini', apiIslemi(async (istek, yanit) => {
  const { duraklar, baslangicSaati, tarih } = istek.query;
  yanit.json(await tahminiSureHesapla(durakDizisi(duraklar), baslangicSaati, tarih));
}));
