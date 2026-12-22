// Önce Türkçeye özgü i dönüşümünü yapıp ardından aksanları ve ayraçları temizler.
// Başlıktan kısa bağlantı adresi üretir.
export function adresKisalt(baslik) {
  return baslik.toLocaleLowerCase('tr').replaceAll('ı', 'i').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
