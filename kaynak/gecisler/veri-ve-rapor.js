import { DataTypes as Tur } from 'sequelize';
import { veritabani } from '../ayarlar/veritabani.js';
import { Rapor } from '../modeller/Rapor.js';

try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('durak');
  // Tarih atanmayan mevcut durakların bir sona erme tarihi yoktur.
  if (!sutunlar.veri_gecerlilik_tarihi) await sorgu.addColumn('durak', 'veri_gecerlilik_tarihi', Tur.DATE);
  await Rapor.sync();
  const baglantilar = await sorgu.getForeignKeyReferencesForTable('rapor');
  if (!baglantilar.some(kayit => kayit.columnName === 'durak_id' && kayit.referencedTableName === 'durak')) {
    await sorgu.addConstraint('rapor', { name: 'rapor_durak_fk', type: 'foreign key', fields: ['durak_id'],
      references: { table: 'durak', field: 'id' }, onDelete: 'CASCADE' });
  }
} finally {
  await veritabani.close();
}
