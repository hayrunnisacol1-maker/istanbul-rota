import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('durak');
  // Kaynak kartının içeriği yerine yalnızca Google mekân kimliği saklanır.
  if (!sutunlar.google_place_id) {
    await sorgu.addColumn('durak', 'google_place_id', DataTypes.STRING(255));
  }
  const dizinler = await sorgu.showIndex('durak');
  if (!dizinler.some(dizin => dizin.name === 'durak_google_place_id')) {
    await sorgu.addIndex('durak', ['google_place_id'], { name: 'durak_google_place_id', unique: true });
  }
} finally {
  await veritabani.close();
}
