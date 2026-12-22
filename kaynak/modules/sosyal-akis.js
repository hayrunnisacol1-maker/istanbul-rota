import { col, fn } from 'sequelize';
import { BlogBegeni, BlogYaniti, Profil } from '../modeller/Sosyal.js';

// Gönderilerin beğeni ve yorum bilgilerini toplar.
export async function sosyalAkis(paylasimlar, kullanici) {
  const kimlikler = paylasimlar.map(p => p.id);
  const yazarlar = [...new Set(paylasimlar.map(p => p.kullaniciId))];
  // Gönderi başına etkileşim sayılarını getirir.
  const toplam = model => model.findAll({ attributes: ['paylasimId', [fn('COUNT', col('paylasim_id')), 'adet']],
    where: { paylasimId: kimlikler }, group: ['paylasim_id'], raw: true });
  if (!kimlikler.length) return { tepkiler: new Map(), fotograflar: new Set() };
  const [begeniler, yanitlar, benim, profiller] = await Promise.all([
    toplam(BlogBegeni), toplam(BlogYaniti),
    kullanici ? BlogBegeni.findAll({ where: { paylasimId: kimlikler, kullaniciId: kullanici.id } }) : [],
    Profil.findAll({ where: { kullaniciId: yazarlar } }),
  ]);
  const tepkiler = new Map(kimlikler.map(id => [id, {
    begeni: Number(begeniler.find(b => b.paylasimId === id)?.adet ?? 0),
    yorum: Number(yanitlar.find(y => y.paylasimId === id)?.adet ?? 0),
    begendim: benim.some(b => b.paylasimId === id),
  }]));
  return { tepkiler, fotograflar: new Set(profiller.filter(p => p.fotograf_turu).map(p => p.kullaniciId)) };
}
