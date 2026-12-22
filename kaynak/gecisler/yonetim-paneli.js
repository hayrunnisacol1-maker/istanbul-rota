import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { UlasimKullanimi } from '../modeller/UlasimKullanimi.js';
import '../modeller/Yorum.js';

try {
  const sorgu = veritabani.getQueryInterface();
  // Geçişten önce yayımlanmış yorumları koru. Yeni yorumlar modelde onay bekler.
  const sutunlar = await sorgu.describeTable('yorum');
  if (!sutunlar.onayli_mi) {
    await sorgu.addColumn('yorum', 'onayli_mi', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true });
  }
  if (sutunlar.onayli_mi?.defaultValue !== '0') {
    await sorgu.changeColumn('yorum', 'onayli_mi', { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false });
  }
  await UlasimKullanimi.sync();
} finally {
  await veritabani.close();
}
