import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { ZiyaretciSayaci } from '../modeller/ZiyaretciSayaci.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('oturum');
  if (!sutunlar.ziyaret_sayildi) {
    await sorgu.addColumn('oturum', 'ziyaret_sayildi', { type: Tur.BOOLEAN, allowNull: false, defaultValue: false });
  }
  const indeksler = await sorgu.showIndex('oturum');
  if (!indeksler.some(indeks => indeks.name === 'oturum_etkinlik_bitis')) {
    await sorgu.addIndex('oturum', ['son_etkinlik', 'bitis_zamani'], { name: 'oturum_etkinlik_bitis' });
  }
  await ZiyaretciSayaci.sync();
  console.log('Faz 4 sayaç şeması hazır.');
} finally {
  await veritabani.close();
}
