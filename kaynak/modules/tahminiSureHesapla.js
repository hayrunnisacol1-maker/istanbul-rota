import { rotaHesapla } from './rotaHesapla.js';

// Rotanın tahmini ulaşım ve ziyaret sürelerini toplar.
export async function tahminiSureHesapla(duraklar, baslangicSaati, tarih) {
  const plan = await rotaHesapla(duraklar, baslangicSaati, tarih, { tarifeKullan: false });
  const ziyaret_suresi = plan.duraklar.reduce((toplam, durak) => toplam + durak.durakta_geciren_sure, 0);
  const ulasim_suresi = plan.adimlar.reduce((toplam, adim) => toplam + adim.ulasim_suresi, 0);
  const yuruyus_suresi = plan.adimlar.reduce((toplam, adim) => toplam + adim.yuruyus_suresi, 0);
  const aktarma_suresi = plan.adimlar.reduce((toplam, adim) => toplam + adim.aktarma_suresi, 0);
  const bekleme_suresi = plan.adimlar.reduce((toplam, adim) => toplam + adim.bekleme_suresi, 0);
  return { ...plan, tahmini: true, ziyaret_suresi, ulasim_suresi, yuruyus_suresi, aktarma_suresi, bekleme_suresi,
    toplam_sure: plan.tamamlandi ? ziyaret_suresi + ulasim_suresi + aktarma_suresi + bekleme_suresi : null };
}
