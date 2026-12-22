import session from 'express-session';
import { Op } from 'sequelize';
import { Oturum } from '../modeller/modeller.js';

export const oturumSuresi = 5 * 60 * 1000;

export class MysqlOturumDeposu extends session.Store {
  // Geçerli oturumu veritabanından okur.
  get(anahtar, sonuc) {
    Oturum.findOne({ where: { oturum_anahtari: anahtar, bitis_zamani: { [Op.gt]: new Date() }, son_etkinlik: { [Op.gt]: new Date(Date.now() - oturumSuresi) } } })
      .then(kayit => {
        const veri = kayit?.veri;
        if (veri?.cookie) {
          veri.cookie.originalMaxAge = oturumSuresi;
          veri.cookie.expires = new Date(Math.min(kayit.bitis_zamani.getTime(), kayit.son_etkinlik.getTime() + oturumSuresi));
        }
        sonuc(null, veri ?? null);
      }, sonuc);
  }

  // Oturum verisini ve son etkinliği kaydeder.
  set(anahtar, veri, sonuc) {
    // Süresi geçmiş satırları yeni oturum yazılırken temizleriz.
    Oturum.destroy({ where: { bitis_zamani: { [Op.lte]: new Date() } } })
      .then(() => Oturum.upsert({
        oturum_anahtari: anahtar, kullaniciId: veri.kullaniciId ?? null,
        ip_adresi: veri.ipAdresi ?? null, son_etkinlik: new Date(),
        bitis_zamani: veri.cookie.expires ?? new Date(Date.now() + oturumSuresi), veri,
      }, { fields: ['oturum_anahtari', 'kullaniciId', 'ip_adresi', 'son_etkinlik', 'bitis_zamani', 'veri'] }))
      .then(() => sonuc(), sonuc);
  }

  // Oturumun son etkinlik ve bitiş zamanını yeniler.
  touch(anahtar, veri, sonuc) {
    Oturum.update({ son_etkinlik: new Date(), bitis_zamani: veri.cookie.expires ?? new Date(Date.now() + oturumSuresi) },
      { where: { oturum_anahtari: anahtar } }).then(() => sonuc(), sonuc);
  }

  // Oturumu veritabanından kaldırır.
  destroy(anahtar, sonuc) {
    Oturum.destroy({ where: { oturum_anahtari: anahtar } }).then(() => sonuc(), sonuc);
  }
}
