import { DataTypes } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('ulasim_baglanti');
  // Kaynağı doğrulanan çizgiler geldikçe GeoJSON burada saklanabilir.
  if (!sutunlar.geometri) await sorgu.addColumn('ulasim_baglanti', 'geometri', DataTypes.JSON);
  console.log('Faz 5 rota şeması hazır.');
} finally {
  await veritabani.close();
}
