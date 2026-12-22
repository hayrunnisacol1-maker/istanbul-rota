import { yorumlariListele, yorumEkle, yorumSil, yorumYazariGerekli } from '../controller/yorumDenetleyicisi.js';
import { ibbTurizmListele, ibbUlasimListele } from '../controller/ibbDenetleyicisi.js';
import { googleMekanGetir } from '../controller/googleMekanDenetleyicisi.js';
import { osmKonumuGetir } from '../controller/osmDenetleyicisi.js';
import { saglayiciSeferleriniGetir } from '../hizmetler/moovitHizmeti.js';
import { apiGecidi, apiIslemi } from '../hizmetler/apiGecidi.js';
import { durakRaporu, enCokZiyaretEdilen } from '../controller/raporDenetleyicisi.js';
import { duraklariGetir, duyurulariGetir, gorselleriGetir, gorselleriListele, seferleriGetir, kisaAdresleDurakGetir, kisaAdresleDuyuruGetir, ulasimiGetir, ziyaretKuraliniGetir } from '../controller/apiDenetleyicisi.js';

apiGecidi.get('/veri/ibb/turizm', apiIslemi(ibbTurizmListele));
apiGecidi.get('/veri/ibb/ulasim', apiIslemi(ibbUlasimListele));
apiGecidi.get('/duraklar/veri', apiIslemi(googleMekanGetir));
apiGecidi.get('/duraklar/otomatik', apiIslemi(osmKonumuGetir));
apiGecidi.get('/duraklar', apiIslemi(duraklariGetir));
apiGecidi.get('/duraklar/slug/:slug', apiIslemi(kisaAdresleDurakGetir));
apiGecidi.get('/duyurular', apiIslemi(duyurulariGetir));
apiGecidi.get('/duyurular/slug/:slug', apiIslemi(kisaAdresleDuyuruGetir));
apiGecidi.get(['/gorseller', '/gorsellers'], apiIslemi(gorselleriListele));
apiGecidi.get('/gorsel', apiIslemi(gorselleriGetir));
apiGecidi.get('/ulasim', apiIslemi(ulasimiGetir));
apiGecidi.get('/seferler', apiIslemi(seferleriGetir));
apiGecidi.get('/ziyaret_kurali', apiIslemi(ziyaretKuraliniGetir));

// Sağlayıcı seferlerini JSON olarak sunar.
apiGecidi.get('/moovit/seferler', apiIslemi(async (istek, yanit) => {
  yanit.set('Cache-Control', 'no-store').json(await saglayiciSeferleriniGetir(istek.query));
}));

apiGecidi.get('/rapor', apiIslemi(durakRaporu));
apiGecidi.get('/rapor/en_cok_ziyaret_edilen', apiIslemi(enCokZiyaretEdilen));

apiGecidi.get('/yorumlar', apiIslemi(yorumlariListele));
apiGecidi.post('/yorumlar', yorumYazariGerekli, apiIslemi(yorumEkle));
apiGecidi.delete('/yorumlar/:id', yorumYazariGerekli, apiIslemi(yorumSil));
apiGecidi.post('/yorumlar/:id/sil', yorumYazariGerekli, apiIslemi(yorumSil));
