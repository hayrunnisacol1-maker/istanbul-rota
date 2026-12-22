import { DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';
import { veritabani } from '../ayarlar/veritabani.js';
import { Kullanici, Rol } from '../modeller/modeller.js';

// Faz 1 tablolarını yerinde genişletir. Yeniden çalıştırıldığında hesap parolasını sıfırlamaz.
try {
  const sorgu = veritabani.getQueryInterface();
  const sutunlar = await sorgu.describeTable('oturum');
  if (!sutunlar.kullanici_id.allowNull) {
    await sorgu.changeColumn('oturum', 'kullanici_id', { type: DataTypes.INTEGER.UNSIGNED, allowNull: true });
  }
  for (const [ad, tip] of Object.entries({ son_etkinlik: DataTypes.DATE, ip_adresi: DataTypes.STRING(45), veri: DataTypes.JSON })) {
    if (!sutunlar[ad]) await sorgu.addColumn('oturum', ad, tip);
  }

  await veritabani.transaction(async islem => {
    for (const [eski, yeni] of [['yonetici', 'admin'], ['ziyaretci', 'visitor']]) {
      const onceki = await Rol.findOne({ where: { adi: eski }, transaction: islem });
      if (!onceki) continue;
      const [hedef] = await Rol.findOrCreate({ where: { adi: yeni }, transaction: islem });
      await Kullanici.update({ rol_id: hedef.id }, { where: { rol_id: onceki.id }, transaction: islem });
      await onceki.destroy({ transaction: islem });
    }
    for (const adi of ['admin', 'editor', 'visitor']) await Rol.findOrCreate({ where: { adi }, transaction: islem });
    const eposta = 'admin@rota.provasi';
    if (!await Kullanici.findOne({ where: { email: eposta }, transaction: islem })) {
      if (process.env.NODE_ENV === 'production' && !process.env.ADMIN_SIFRESI) throw new Error('Üretimde ADMIN_SIFRESI zorunludur.');
      const rol = await Rol.findOne({ where: { adi: 'admin' }, transaction: islem });
      await Kullanici.create({ isim: 'Admin', email: eposta, sifre: await bcrypt.hash(process.env.ADMIN_SIFRESI || '123456', 10), rol_id: rol.id }, { transaction: islem });
    }
  });
  console.log('Faz 2 şeması ve roller hazır.');
} finally {
  await veritabani.close();
}
