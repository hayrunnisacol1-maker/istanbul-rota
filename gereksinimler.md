# Rota Provası — Proje spesifikasyonu

**Proje:** MYAZ470 İnternet ve Web Programlama final projesi  
**Durum:** Çalışan rota prototipi, geliştirme sürümü 0.1.0  
**Tarih:** 4 Aralık 2026

## 1. Amaç ve kullanıcı

Rota Provası, İstanbul’u gezecek bir ziyaretçinin seçtiği yerleri belirli bir tarih ve saat için tek planda birleştirmesini sağlar. Ziyaretçi ulaşım adımlarını ve tahmini varış saatlerini görür. Kaynakla doğrulanmış ziyaret kuralları varsa planlayıcı, seçilen saatte mekânın, gişenin veya girişin kapanmış olabileceğini belirtir. Kullanıcı seçtiği rehberle rotayı haritada canlandırabilir.

Örnek kullanımda ziyaretçi Ada’yı seçer, Sultan Ahmet Camii ve Türk ve İslam Eserleri Müzesi’ni sıralar ve varış saatlerini kontrol eder. Planı revize etmek için başlangıç saatini veya durak sırasını değiştirir.

## 2. Mevcut durum

| Bileşen | Uygulanan kapsam |
| --- | --- |
| Karakter seçimi | Ana sayfada Ada ve Kaan seçilebiliyor. Harita ayrı bir sayfada açılıyor. Hazırlık animasyonu seçilen karakteri gösteriyor. |
| Harita | Leaflet ve OpenStreetMap üzerinde gerçek koordinatlarda İstanbul içindeki ziyaret noktaları gösteriliyor. Tarihi Yarımada ve Tüm İstanbul görünümleri aynı kataloğu kullanıyor. Tarihi Balat tek kayıt ve Kadıköy–Moda ayrı bir nokta. |
| Rota | Kullanıcı durak sırasını seçiyor. Yürüyüş, tramvay, füniküler, vapur ve tekne bağlantıları rota ağına eklenmiş. Çizgi, ağdaki noktaları şematik olarak birleştiriyor. Karakter sekiz yönden biriyle çizgi üzerinde ilerliyor. |
| Saat hesabı | Tarih ve başlangıç saatiyle varış hesaplanıyor. Örnek Kadıköy–Karaköy vapur seferlerinde bekleme hesaba katılıyor. Diğer süreler ağırlıklı olarak tahmini. Gezi sırasında durakta geçirilen süre henüz hesaba katılmıyor. |
| Ziyaret kuralları | Kataloğa girilmiş kapanış, son giriş, gişe ve özel tarih kuralları işleniyor. Doğrulama bekleyen saatlerde kullanıcıya belirsizlik gösteriliyor. |
| Veri ve yayın | Durak ve bağlantılar JavaScript veri modüllerinde. Express, EJS sayfalarını ve `GET /api/duraklar` kataloğunu sunuyor. Uygulama yerelde çalıştırılıyor. |

## 3. Nihai ürün gereksinimleri

### Rota ve ulaşım

- Tarihi Yarımada pilotu ile Tüm İstanbul görünümü aynı durak ve ulaşım verisini kullanır. Tarih ve saat İstanbul saat diliminde yorumlanır.
- Kullanıcı ziyaret noktalarını sıralayabilir, her durakta ne kadar kalacağını belirleyebilir, yürüyüş ve toplu taşıma adımlarını görebilir.
- Tarifeli hatlarda yön, kalkış, varış, aktarma süresi ve hizmet günü hesaba katılır. Yayınlanan son sefer kaçırılmışsa seçilen zaman için uygun sefer bulunamadığı gösterilir.
- Tarife veya güzergâh verisinin bulunmadığı adımlar tahmini olarak işaretlenir. Saatli bir seferin kaynağı ve geçerlilik tarihi ilgili adımda görünür. Tam tarife için erişilebilen resmî işletmeci verisi kullanılabilir. Gerekiyorsa lisanslı bir rota sağlayıcısı, erişim ve veri koşulları doğrulandığında değerlendirilir.
- Her durak kartında konum, geçerli ziyaret kuralı ve doğrulanmışsa kaynak bağlantısı bulunur. Gişe kapanışı, son giriş ve mekân kapanışı kendi anlamlarıyla değerlendirilir. Çelişkili veya eksik veri belirsiz olarak görünür.
- Haritada seçilen duraklar ve rota öne çıkar. Gerçek güzergâh geometrisi mevcut olduğunda rota onu izler. Şematik çizgi kullanıldığında ekranda belirtilir. Harita yüklenemediğinde metin planı okunabilir kalır.
- Ada ve Kaan seçim ekranında, hazırlıkta ve haritada aynı kimlikle görünür. Azaltılmış hareket tercihi desteklenir. Önceki karakter tarifindeki 24 açılı atlas ve altı karelik yürüyüş döngüsü görsel geliştirme kalemleridir.

### İçerik ve ders değerlendirmesi

| Ders ölçütü | Durum | Kabul ölçütü |
| --- | --- | --- |
| Site haritası | Bekliyor | Herkese açık sayfalara ulaşılabilen bir site haritası bulunur. |
| Ziyaretçi sayacı | Bekliyor | Site, tekrarlanan sayfa yenilemelerini yeni ziyaret saymadan tanımlı ziyaretleri sayar. |
| Çevrimiçi kullanıcı sayısı | Bekliyor | Son beş dakika içinde etkin tekil oturumlar sayılır. Süresi dolan oturumlar sayıdan düşer. |
| Duyuru ve haber modülü | Bekliyor | Yetkili kullanıcı duyuru yayımlayabilir. İlgili kapanış veya etkinlik duyurusu durak sayfasında görünür. |
| Resim galerisi | Bekliyor | Duraklara bağlı görseller başlık ve alternatif metinle gezilebilir. |
| Yönetim paneli ve yetkilendirme | Bekliyor | Ziyaretçi yayımlanmış içeriği okur, editör içerik yönetir, yönetici kullanıcı rollerini yönetir. Sunucu yetkisiz düzenleme isteklerini reddeder. |
| CSRF | Bekliyor | Oturumla korunan ve veri değiştiren işlemler sunucuda geçerli CSRF belirteci gerektirir. |
| Slugify | Bekliyor | Durak ve duyuru başlıklarından benzersiz, okunabilir adresler üretilir. |
| Tasarım, düzen ve emek | Kısmen uygulandı | Mobil ve masaüstünde seçim, harita, rota sonucu ve durum uyarıları okunabilir. Klavyeyle temel akış tamamlanabilir. |
| Soru-cevap | Sunum hazırlığı bekliyor | Ekip rota hesabını, tarife ile tahmini süre farkını, veri ilişkilerini ve yönetim yetkilerinin kontrolünü örneklerle açıklayabilir. |

## 4. Teknik yapı

- **Mevcut:** Node.js ve Express sunucusu, EJS şablonları, Bootstrap ve proje CSS’i, tarayıcıda JavaScript, Leaflet ve OpenStreetMap.
- **Dizinler:** `kaynak/controller` istekleri, `kaynak/modules` uygulama hizmetlerini, `kaynak/views` ekranları ve `kaynak/gecisler/baslangic` başlangıç aktarım verisini tutar. `genel/betikler` içindeki rota hesabı, harita ve planlayıcı etkileşimi ayrı modüllerdir.
- **Kalıcı veri hedefi:** MySQL/Sequelize ile durak, ulaşım bağlantısı, sefer, ziyaret kuralı, duyuru, görsel ve kullanıcı kayıtları. Resmî kaynak adresi ve doğrulama tarihi ilgili veriye bağlanır. Proje kapsamındaki değişken adları ve açıklayıcı kod yorumları Türkçe kullanılır.

## 5. Geliştirme sırası

1. **Rota verisini tamamla.** Mevcut 20 durağın ziyaret bilgilerini doğrula. Tarife erişimini ve tarih kapsamını kontrol et. Bekleme, aktarma, son sefer ve durakta kalma sürelerini örnek rotalarla doğrula. Feshane, Panorama 1453, Yıldız Sarayı ve Beykoz Cam ve Billur Müzesi araştırılmış genişleme adaylarıdır.
2. **Ders modüllerini bağla.** Veritabanı, yönetim paneli, roller, CSRF, duyurular, galeri, okunabilir adresler, site haritası ve sayaçları ekle.
3. **Sunuma hazırla.** Mobil ve masaüstünde bir Tarihi Yarımada yürüyüşü ve bir vapurlu iki yaka rotası dene. Kapalı gün, son giriş, sefer bulunamaması ve yetkisiz işlem senaryolarını doğrula. Demo için bir duyurunun yayımlanmasını ve ziyaretçinin planına yansımasını göster.

## Ders kaynağı

[MYAZ470 — Proje Değerlendirme Kriterleri](https://github.com/akaraci/MYAZ470-Internet-ve-Web-Programlama/blob/main/Proje%20De%C4%9Ferlendirme%20Kriterleri.docx)
