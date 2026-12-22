# Rota Provası

İstanbul’daki ziyaret noktalarını, ulaşım bağlantılarını ve ziyaret saatlerini bir araya getiren web programlama final projesi.

## Yerel çalıştırma

```sh
npm ci
test -f .env || cp .env.example .env
# .env dosyasına yerel MySQL bağlantını yaz.
node aktar.js
npm run migrate:faz2
npm run migrate:faz3
npm run migrate:faz4
npm run migrate:faz5
npm run migrate:konumlar
npm start
```

Varsayılan adres http://localhost:3000. Gezi karakterini seç, bölgeyi belirle ve noktaları ziyaret sırasıyla işaretle. Harita Leaflet ve OpenStreetMap kullanır. Harita ağına erişilemediğinde planlayıcının metin çıktısı kullanılabilir.

## Dosya yapısı

| Konum | Görevi |
| --- | --- |
| `kaynak/sunucu.js`, `kaynak/uygulama.js` | Sunucuyu başlatır, EJS’yi ve statik dosyaları bağlar. |
| `kaynak/ayarlar/` | Uygulama ve İstanbul harita ayarlarını tutar. |
| `kaynak/controller/` | Sayfa ve durak kataloğu isteklerini karşılar. |
| `kaynak/modules/` | Kataloğa erişimi sunar. |
| `kaynak/veri/` | İlk MySQL aktarımı için sabit JSON kaynağını tutar. |
| `kaynak/views/` | Sayfa ve ortak EJS parçalarını barındırır. |
| `genel/betikler/` | Kullanıcı etkileşimi, harita ve rota hesabını ayrı modüllerde tutar. |
| `genel/bicimler/` | Sayfa düzeni, durak çizimleri ve karakter görünümünü tanımlar. |

## Veri kapsamı

İlk katalog 20 ziyaret noktasıyla başlar. Konum genişletmesi uygulandığında İstanbul görünümüne 27 nokta eklenir. Tarihi Yarımada görünümü aynı kataloğu bölgeye göre süzer. Tarihi Balat tek ziyaret noktasıdır. Kadıköy–Moda ayrı bir noktadır.

Rota çizgisi kayıtlı GeoJSON geometrisini kullanır. Geometri olmayan adımlar kesikli ve şematiktir. Yürüyüş ve çoğu taşıt adımı tahmini süre kullanır. Saat bazlı hesap örnek Kadıköy–Karaköy vapur seferleri için kalkış ve varış saatlerini kullanır. Örnek seferler tam tarife veya canlı Moovit verisi kapsamı sağlamaz. Girilen ziyaret süresi sonraki adımın başlangıcını kaydırır. Kesinleştirilemeyen açılış saatleri bilinmiyor olarak gösterilir. Ulaşım ve ziyaret sürelerinin kaynakları MySQL kayıtlarında ve ilgili ekran çıktılarında görülebilir.

Kalan işler tam sefer verisi entegrasyonu, kalan ziyaret kurallarının içerik doğrulaması ve değerlendirme belgesindeki yönetim, duyuru, galeri, site haritası, sayaç ve güvenlik modülleridir.


## MySQL ve API

`node aktar.js` erişim bilgilerini `.env` dosyasından okur, belirtilen MySQL veritabanını ve dokuz tabloyu gerektiğinde oluşturur, başlangıç kataloğunu işlem içinde aktarır. İlk kurulum kullanıcısının veritabanı ve tablo oluşturma yetkisi gerekir. Komut var olan kayıtları aktarım anahtarlarıyla günceller ve durakları `SELECT * FROM durak` ile doğrular. `kaynak/gecisler/baslangic/faz1-aktarim.json` başlangıç aktarımı içindir. Uygulamanın API'leri MySQL'i sorgular.

- `GET /api/duraklar` tüm ziyaret noktalarını ve rota ekranının ihtiyaç duyduğu bağlantı kataloğunu döndürür.
- `GET /api/ulasim` tahmini ve tarifeli ulaşım bağlantılarını döndürür.
- `GET /api/seferler` eldeki sefer kayıtlarını dizi olarak döndürür. `durakId` bağlantının kalkış veya varış noktasını süzer. İsteğe bağlı `tarih` ve `saat` filtrelerinde sonuç `seferler` dizisindedir. Eşleşme yoksa HTTP 200, boş dizi ve `Sefer bulunamadı` mesajı gelir. Haftalık hizmet günleri ISO 1–7 değerleriyle, virgülle ayrılarak saklanır. Tarihi ve hizmet günü belirsiz örnek seferler örnek katalogda kalır.
- `GET /api/duyurular` yalnızca etkin duyuruları döndürür.
- `GET /api/gorsel?durakId=1` ziyaret noktasının görsel kayıtlarını döndürür.
- `GET /api/duraklar/slug/sultan-ahmet-camii` durağı okunabilir adresiyle bulur.
- `GET /api/ziyaret_kurali?durakId=1&tarih=2026-12-05&saat=14:00` kuralı ve o andaki ziyaret durumunu döndürür. Özel kapanış tarihinde gişe kapanış saati verilmişse kapanış o saatten itibaren uygulanır. Gişe saati yoksa gün boyu kapanış uygulanır.

Eski katalogda duyuru, mekân galerisi, kullanıcı veya oturum kayıtları bulunmadığı için bunların tabloları boş başlar. Başlangıç rollerinde yönetici, editör ve ziyaretçi bulunur. Örnek seferlerin hizmet günü ve geçerlilik tarihi kaynak katalogda bulunmadığından bu alanlar boş kalır.


### Projeye özel macOS MySQL örneğini yeniden başlatma

Bu makinede Faz 1 için Homebrew MySQL 8.4 ve proje içindeki `mysql-verisi/` dizini kullanıldı. Bu kurulum zaten mevcutsa aşağıdaki komut veri dizinini yerel bağlantıya açar. MySQL çalışıyorsa doğrudan `npm start` kullanılabilir.

```sh
/opt/homebrew/opt/mysql@8.4/bin/mysqld --no-defaults \
  --datadir="$PWD/mysql-verisi" --lower-case-table-names=1 \
  --innodb-undo-log-truncate=OFF --skip-log-bin \
  --socket=/private/tmp/rota-provasi-mysql.sock --bind-address=127.0.0.1 \
  --port=3306 --mysqlx=OFF
```

Proje hesabı ve CA yolu yereldeki `.env` dosyasında hazır. Bu veri dizini ve `.env` Git dışında tutulur.

## Faz 2 yönetim paneli

İlk kurulumda `node aktar.js` sonrasında `npm run migrate:faz2` çalıştırılır. Mevcut Faz 1 veritabanı için yalnızca migrasyon gerekir. Migrasyon rol adlarını günceller, oturum tablosunu genişletir ve başlangıç yöneticisini bir kez oluşturur. Uygulama yeniden başlatıldıktan sonra `/admin` yönetim paneline, `/login` giriş ekranına gider.

- Yerel demo hesabı `admin@rota.provasi` ve ilk kurulumda `123456`. İlk kurulumda `ADMIN_SIFRESI` ile başka parola belirlenebilir. Mevcut hesaplar migrasyonla değiştirilmez.
- Yönetici durak, duyuru, görsel ve kullanıcı yönetebilir. Editör durak, duyuru ve görsel yönetebilir. Ziyaretçi yalnızca açık içeriği okur.
- JSON istemcisi önce `GET /login` ile form belirtecini ve çerezi alır, ardından `POST /login` isteğinde bunları gönderir. Giriş oturumunu yenilediği için yazma isteklerinden önce yeni çerezle `GET /api/csrf` çağrılır. Gelen belirteç `X-CSRF-Token` başlığıyla gönderilir.
- `GET /api/duyurular` imzasız istemciye ve ziyaretçiye yalnızca aktif kayıtları, yönetici ve editöre tüm kayıtları verir. Kullanıcı listesi ve roller yönetici erişimi ister. Parola özetleri API üzerinden yayımlanmaz.
- Bir durak silindiğinde ona bağlı ulaşım bağlantıları, seferler, ziyaret kuralları ve görseller aynı işlemde kaldırılır.
- Üretimde HTTPS, kalıcı `SESSION_SECRET` ve demo hesabı için güçlü parola kullanılmalıdır. MySQL oturumları son etkinlik ve IP bilgisiyle tutulur.


## Faz 3 galeri ve duyurular

Mevcut veritabanına `npm run migrate:faz3` uygulandıktan sonra yönetim panelinden görsel ve duyuru düzenlenebilir. Bir duyuru belirli bir durağa atanabilir veya genel duyuru olarak kalabilir. Ziyaretçi, rota listesindeki **Durak ayrıntıları** bağlantısıyla galeri ve duyurulara ulaşır. Ziyaretçi görünümünde etkin kayıtlar gösterilir.

- Yönetim için `GET /api/gorsellers` kullanılır. `durakId` isteğe bağlı filtredir. Ziyaretçiye açık `GET /api/gorsel?durakId=...` durağın etkin görsellerini döndürür. `GET /api/duyurular?durakId=...` belirtilen durağa atanmış duyuruları döndürür. Filtresiz duyuru isteği ilgili rolün görebildiği tüm duyuruları listeler.
- `/api/gorsellers` ve `/api/duyurular` için POST, ayrıca `/:id` ile PUT ve DELETE kullanılabilir. Yazma işlemleri admin veya editör oturumu ve önceki fazda tanımlanan CSRF belirteci gerektirir.
- Görsel için HTTP(S) adresi veya `multipart/form-data` içinde `resim` alanı kabul edilir. Yüklenen PNG, JPEG ve WebP dosyaları en fazla 2 MB olabilir. Dosya MySQL’de saklanır ve etkinlik kontrolü yapılan bir medya adresinden sunulur.
- Görsel ve duyuru başlığı 2–100 karakterdir ve slug bu başlıktan üretilir. Tarih `YYYY-AA-GG` biçiminde bugün veya geçmişte, yayın durumu ise açıkça belirtilmiş olmalıdır. Yeni görsel isteğinde tarih alanı gönderilmezse İstanbul’daki yükleme günü kullanılır. Tarihli bir içerik güncellenirken gönderilmeyen alanlar korunur.


## Faz 4 site haritası ve sayaçlar

Mevcut veritabanında `npm run migrate:faz4` çalıştırılır. `/sitemap.xml` ana sayfayı, İstanbul haritasını, ziyaret noktalarını ve yayımlanmış duyuruları mutlak bağlantılarla listeler. Yayına alırken `SITE_URL` değerini sitenin HTTPS köküyle yapılandırın. `/robots.txt` XML adresini bildirir. `/sitemap` sayfası yönetim bağlantılarını oturumun yetkisine göre gösterir.

- `GET /api/ziyaretci-sayaci` toplamı `{ "toplam": sayı }` biçiminde döndürür. Başarılı HTML sayfası ilk açılışta oturum başına bir ziyaret sayılır. Aynı oturumdaki yenilemeler yeni ziyaret değildir. Günlük toplam İstanbul tarihiyle saklanır.
- `GET /api/cevrimici-kullanicilar` son beş dakikada etkin ve süresi geçmemiş oturumları `{ "sayi": sayı }` biçiminde döndürür. Giriş yapmış kullanıcılar hesap başına, anonim ziyaretçiler oturum başına sayılır. Oturumlar beş dakika hareketsizlikten sonra sona erer.
- Ana sayfa sayaçları açılışta ve ardından beş dakikada bir yeniler. Sayaç API istekleri oturumu etkin tutmaz.


## Faz 5 rota hesabı

Mevcut MySQL şemasına `npm run migrate:faz5` uygulanır. Rota ekranında duraklar ziyaret sırasıyla seçilir ve her durak için 0–720 dakika kalış süresi girilebilir.

- `GET /api/rota?duraklar=1,2,3&baslangicSaati=10:00&tarih=2026-12-05` durak sırasını hesaplar. GET isteğinde kalış süreleri sıfırdır.
- `POST /api/rota` aynı hesabı JSON ile yapar. Örnek gövde `{"duraklar":[{"id":1,"durakta_geciren_sure":30},2],"baslangicSaati":"10:00","tarih":"2026-12-05","tarifeKullan":true}`. Hesap veritabanında kayıt oluşturmaz.
- Yürüyüş hızı 5 km/saattir. Mesafe, kayıt varsa yürüyüş geometrisinden, yoksa iki nokta arasındaki kuş uçuşu uzunluktan hesaplanır. Araç süresi, aktarma payı ve bekleme ayrı alanlarda döner. Ardışık iki farklı taşıt türü arasında üç dakika pay ayrılır.
- Tarihli sefer yalnızca kendi gününde geçerlidir. Haftalık hizmet günleri virgülle ayrılmış ISO 1–7 değerleridir. Tarihsiz örnek seferlerin kapsamı kaynak veride belirsizdir. Uygun kalkış yoksa aynı bağlantının ertesi günkü seferine otomatik geçilmez. Plan, ulaşılabilen durakları ve varsa kaçırılan son seferi döndürür.
- `ulasim_baglanti.geometri` geçerli bir GeoJSON LineString içerebilir. Rota kataloğundaki mevcut bağlantıların doğrulanmış güzergâh geometrisi bulunmadığından ekranda şematik çizgi görünür. Yeni gerçek geometri kaydedildiğinde aynı ekran onu kullanır.


## Genişletilmiş konum kataloğu

`npm run migrate:konumlar` İstanbul gezi kataloğunu günceller ve önceki genişletmede eklenen il merkezleri ile genel merkez kayıtlarını temizler. Rota ekranında **Tarihi Yarımada**, **Tüm İstanbul** ve durak araması bulunur. Yeni park, sahil ve kültür durakları yakın gezi noktalarına şematik yürüyüş bağlantılarıyla eklenir.

Admin ve editör, CSRF belirteciyle `POST /api/duraklar`, `PUT /api/duraklar/:id` ve `DELETE /api/duraklar/:id` kullanabilir. Yeni kayıt `isim`, `konum: [enlem, boylam]`, `aciklama` ve `kategorisi` alanlarını ister. Ayrı `enlem` ve `boylam` da kabul edilir. Yeni durağı rota ağına bağlamak için en fazla 5 km uzaktaki bir ziyaret noktası `baglanti_durak_id` ile seçilebilir. Başlangıç kataloğu JSON dosyasındadır, uygulamanın veri kaynağı MySQL’dir.

## Vapur tarifesi ve sefer yönetimi

- `GET /api/moovit/seferler?kaynak=Kadıköy&hedef=Karaköy` sağlayıcıyı, kaynak URL’sini ve sefer saatlerini döndürür. İsteğe bağlı `tarih` ve `saat` İstanbul saatine göre yorumlanır.
- Moovit erişimi için `.env` içinde `MOOVIT_API_KEY` ve `MOOVIT_API_SECRET` kullanılır. Anahtar yoksa veya Moovit uygun sefer sunmazsa Kadıköy ile Karaköy veya Eminönü arasındaki yönler için Şehir Hatları’nın yayımlanmış düzenli tarifesi okunur. Özel gün istisnalı satırlar ile kesin varış saati yayımlanmayan satırlar atlanır.
- `GET /api/seferler` MySQL kayıtlarını listeler. Yönetici ve editör `POST /api/seferler`, `PUT /api/seferler/:id` ve `DELETE /api/seferler/:id` ile kayıtları yönetebilir. Yazma isteklerinde `GET /api/csrf` ile alınan değer `X-CSRF-Token` başlığında kullanılır.
- Yeni seferde `kaynak_durak_id`, `hedef_durak_id`, `ulasim_turu`, `kalkis`, `varis`, `hizmet_gunu` ve `sefer_tarihi` gerekir. Saatler `SS:DD` ve tarih `YYYY-AA-GG` biçimindedir. Hizmet günleri Türkçe adlarla veya ISO 1–7 sayılarıyla, virgülle ayrılarak girilebilir.

## Durak fotoğrafları

Mevcut MySQL veritabanında önce `npm run migrate:gorsel-kaynaklari`, ardından `npm run gorseller:aktar` çalıştırılır. Aktarım, katalogda seçilen Wikimedia Commons dosyalarının lisansını denetler ve görsel adresiyle birlikte fotoğrafçı, lisans ve kaynak bağlantısını kaydeder. Belirli durağı aktarmak için örneğin `npm run gorseller:aktar -- balat` kullanılabilir.

`GET /api/gorseller?durakId=1` ilgili durağın yayımlanmış görsellerini, filtresiz istek ise yayımlanmış galerilerin tamamını döndürür. Yönetici ve editör görüntülemesinde taslaklar da görünür. Görsel ekleme, düzenleme ve silme işlemleri oturum ve CSRF belirteci gerektirir. Haritada fotoğraf imlecine tıklanınca açılan kart, ilgili durağın `/durak/:slug/galeri` sayfasına gider.

## OpenStreetMap konum araması

`GET /api/duraklar/otomatik?isim=Sultan%20Ahmet%20Camii` İstanbul içindeki eşleşmeyi, `[enlem, boylam]` koordinatını, adresini, kategorisini ve OpenStreetMap kaynak bağlantısını döndürür. Arama için OpenStreetMap verisi kullanan Photon hizmeti kullanılır. Hizmet adresi `OSM_PHOTON_URL` ile değiştirilebilir. Arama sonuçları 15 dakika önbellekte tutulur ve sağlayıcıya saniyede en fazla bir yeni istek gönderilir. [Photon API](https://github.com/komoot/photon/blob/master/docs/api-v1.md)

Yönetici veya editör CSRF belirteciyle `POST /api/duraklar/otomatik` adresine `{"isim":"Sultan Ahmet Camii"}` gönderebilir. Yeni durak için HTTP 201, aynı durak zaten kayıtlıysa mevcut kayıtla HTTP 200 döner. `PUT /api/duraklar/:id/otomatik` konumu yeniden sorgular ve `DELETE /api/duraklar/:id/otomatik` durağı siler. Açıklama ve kategori gönderilmezse konum kaynağından doldurulur. İstenirse durak eklerken mevcut bir durağa yürüyüş bağlantısı kurmak için `baglanti_durak_id` verilebilir.

## Google Places mekân bilgileri

`npm run migrate:google-places` mevcut veritabanına isteğe bağlı Google mekân kimliği alanını ekler. Google Cloud projesinde Places API (New) etkinleştirildikten sonra sunucu anahtarı `.env` dosyasındaki `GOOGLE_PLACES_API_KEY` alanına yazılır. Anahtar olmadan Google araması HTTP 503 döner.

- `GET /api/duraklar/veri?isim=Sultan%20Ahmet%20Camii` İstanbul’daki eşleşmenin canlı Google kartını döndürür.
- Yönetici ve editör, CSRF belirteciyle `POST /api/duraklar/veri`, `PUT /api/duraklar/:id/veri` ve `DELETE /api/duraklar/:id/veri` ile durakları yönetir. Yeni kaydın harita verisi OpenStreetMap aramasından veya gövdede verilen `konum: [enlem, boylam]`, `aciklama` ve `kategorisi` alanlarından gelir. Aynı durak önceden kayıtlıysa mevcut kayıt korunur.
- API yanıtındaki `mekan` Google kartıdır. Kart depolanmaz ve Leaflet haritasına aktarılmaz. Kalıcı `durak` kendi konum ve içerik alanlarını kullanır. Google kartı arayüzde gösterilecekse haritadan ayrı gösterilir ve Google Maps ile sağlayıcı atıfları korunur. [Google Places kullanım koşulları](https://developers.google.com/maps/documentation/places/web-service/policies)

## İBB Açık Veri

- `GET /api/veri/ibb/turizm` İBB’nin müze ve kültür mekânı veri kümesini `veriler`, Rota Provası’nda kayıtlı ziyaret noktalarını `kayitli_duraklar` alanında döndürür. Müze dosyasındaki çalışma bilgileri kaynağın yayımladığı değerlerdir. Dosyada koordinat sütunu bulunmadığından, adresi bulunan ancak rota kataloğunda eşleşmeyen satırlarda `konum` boş döner. [İBB müze veri kümesi](https://data.ibb.gov.tr/dataset/ibb-muzeleri-lokasyon-calisma-gun-ve-saatleri)
- `GET /api/veri/ibb/ulasim` raylı sistem istasyonlarının koordinatını, hat adını ve yayımlanan proje aşamasını döndürür. [İBB raylı istasyon veri kümesi](https://data.ibb.gov.tr/dataset/rayli-sistem-istasyon-noktalari-verisi)
- Yönetici ve editör, CSRF belirteciyle `POST /api/veri/ibb/turizm`, `PUT /api/veri/ibb/turizm/:id` ve `DELETE /api/veri/ibb/turizm/:id` üzerinden yerel katalog kayıtlarını yönetebilir. İsimle yeni kayıt açılırken adres ve kategori İBB verisinden, koordinatlar OpenStreetMap’ten alınır. Editör üç alanı da sağlayabilir. Önceden kayıtlı durak gönderildiğinde HTTP 200 ile mevcut kayıt döner.

## Durak doğrulaması

`POST /api/duraklar/validasyon` verilen JSON’u kontrol eder ve kayıt oluşturmaz. Örnek gövde `{"isim":"Sultan Ahmet Camii","konum":[41.0075,28.9758]}`. `kategorisi` gönderilirse `tarihi`, `doğal`, `kültürel` veya `eğlence` değerlerinden biri olmalıdır.

`GET /api/duraklar/validasyon?durakId=1` MySQL kaydını kontrol eder ve ana kategoriyi döndürür. MySQL koordinatları JSON olarak saklar. Model, iki sayılık koordinatı ve kayıtlı enlem ve boylamla eşleşmesini denetler. Haritada kullanılan ayrıntılı türler dört ana kategoriye eşlenir.

## Geçerlilik, rota ve raporlama

`npm run migrate:veri-ve-rapor` mevcut MySQL şemasına geçerlilik alanını ve rapor tablosunu ekler. `GET /api/duraklar?gecerli=true` süresiz ve süresi dolmamış kayıtları, `gecerli=false` süresi dolmuş kayıtları verir. Parametresiz katalog tüm kayıtları gösterir. Yönetim panelinde tarih seçildiğinde İstanbul saatiyle o günün sonu esas alınır.

- `GET /api/rota/optimizasyon?duraklar=1,2,3` ve `POST /api/rota/optimizasyon` ilk durağı sabit tutar, kuş uçuşu mesafeyi en aza indirir ve başlangıca dönüş eklemez. 12 durağa kadar kesin arama, daha uzun listelerde en yakın komşu ve 2-opt kullanılır.
- `GET /api/rota/tahmini?duraklar=1,2,3&baslangicSaati=10:00&tarih=2026-12-05` tarifesiz yol, yürüme, aktarma, bekleme, ziyaret ve toplam süreyi dakika cinsinden döndürür. Yürüyüş süresi ulaşım süresinin içindedir.
- `POST /api/rota` gövdesinde `durakta_geciren_sure` varsayılan kalış süresidir. Durak nesnesindeki aynı alan, yalnızca o durak için varsayılanı geçersiz kılar. Rota ve ziyaret kuralı uçları aynı kapanış ve son giriş hesabını kullanır.
- `GET /api/rapor?durakId=1` durak sayfası açılışlarını ve başarıyla oluşturulan gezi planlarını ayrı sayaçlarda verir. `GET /api/rapor/en_cok_ziyaret_edilen` sayfa açılışlarına göre sıralanır. Sayaçlar bu sürümden itibaren çalışır.
- `GET /api/kullanici`, `POST /api/kullanici`, `GET /api/rol` ve `GET /api/log` yönetici erişimi gerektirir. Yeni parolalar en az sekiz karakter olmalıdır. Log uç noktası bu süreçteki son 100 sunucu hatasını gösterir. `ROTA_LOG_DOSYASI` ayarlanırsa Winston ayrıca dönen dosyalara yazar.

## CI ve dağıtım

`npm test` otomatik testleri, `npm run deploy -- --dry-run` dağıtım ön izlemesini çalıştırır. GitHub Actions push ve PR’da testleri çalıştırır. Canlı dağıtım, Actions üzerinden elle başlatılır ve başarılı test gerektirir.

Canlı dağıtım için GitHub `production` ortamına `DEPLOY_HOST`, `DEPLOY_PATH`, `DEPLOY_SERVICE` değişkenleri ile `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS` sırları eklenir. Sunucuda repo kökü olan `DEPLOY_PATH` altında Git kopyası, Node.js, hazırlanmış MySQL ve yeniden başlatılabilir bir systemd birimi gerekir. Dağıtım seçili Git commit’ine hızlı ileri sarımla geçer, bağımlılıkları ve yeni şema geçişini uygular, ardından hizmet durumunu denetler.

## Yorumlar ve görüntülemeler

`npm run migrate:yorum-ve-goruntuleme` yorum ve görüntüleme tablolarını oluşturur. Durak sayfasında yorumları herkes okuyabilir. Giriş yapan kullanıcı kendi adına yorum ekleyebilir ve kendi yorumunu silebilir. Yönetici ve editör diğer yorumları da kaldırabilir. Yazma ve silme isteklerinde oturumun CSRF belirteci gerekir.

- `GET /api/yorumlar?durakId=1` durak yorumlarını, `POST /api/yorumlar` yeni yorumu ve `DELETE /api/yorumlar/:id` silme sonucunu döndürür.
- `GET /api/ziyaretci-sayaci` tekil oturum ziyaretlerini `toplam`, sayfa açılışlarını `goruntuleme_toplam` alanında verir. `son_5_dakika` ve `son_5_dakika_goruntuleme` aynı ölçümlerin son beş dakikadaki değerleridir. Aynı oturumla sayfayı yenilemek yalnızca görüntülemeyi artırır.
- `GET /api/cevrimici-kullanicilar` etkin oturumları son beş dakika içinde sayar. Birden fazla aktif oturumu olan giriş yapmış kullanıcı bir kez sayılır.

## Sanal akış

Mevcut MySQL veritabanında `npm run migrate:akis` takip ve gönderi eki tablolarını oluşturur. `/blog` ve `/akiss` aynı akışı gösterir. Keşfet tüm gönderileri, Takip ettiklerim yalnızca takip edilen hesapların gönderilerini gösterir. Profilin Favoriler sekmesinde beğenilen gönderiler listelenir.

`/api/akiss` ve `/api/akiss/takip_edilenler` akışı sayfalar. `/api/akiss/populer_rotalar` aynı durak sırasına sahip rotaları paylaşım sayısıyla sıralar. `/api/akiss/trend_duraklar` son yedi günün etiket ve rota duraklarını sayar. Paylaşım ve takip yazma istekleri oturum ile CSRF belirteci gerektirir. Arayüz gezi notu ve rotalı gönderi paylaşır. JSON rota paylaşımı için `kullaniciId`, `rotas` ve `yorum` gönderilir.
