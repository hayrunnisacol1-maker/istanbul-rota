import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('gorsel');
  // Mevcut yüklemelerde kaynak ve lisans bilgisi boş kalabilir.
  if (!sutunlar.atif) await sorgu.addColumn('gorsel', 'atif', DataTypes.JSON);
} finally {
  await veritabani.close();
}
