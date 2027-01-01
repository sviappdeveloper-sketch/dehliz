# Dehliz — devir notu (başka bir oturum buradan devam edebilir)

3D mağara labirenti macera oyunu. Kullanıcı: Seyfullah (Türkçe yaz). Her adımdan önce ne yapacağını söyle, onay al (bu iş için genel onay var; ücretli/mağaza/geri alınamaz adımlarda tekrar sor). Teslimde TEK doğrudan .apk linki ver.

## Yapı
- `public/` web oyunu (Three.js r160, ES modülleri, importmap). Android'de WebView `assets/www` içinden açar (WebViewAssetLoader, internet gerekmez).
  - `js/data.js` kahramanlar, silahlar, eşyalar, yaratıklar, 10 kademe (TIERS) ve `levelParams(n)` (1..100 bölüm, kolaydan zora).
  - `js/maze.js` tohumlu labirent (geri izleme + örgü), giriş batıda, 1 doğru + sahte çıkışlar, tüccar/sandık/kit/yiyecek/altın/tuzak/yaratık/boss yerleşimi.
  - `js/world.js` KayKit zindan parçalarıyla 3D dünya (5x5 hücrelik parçalara bölünmüş InstancedMesh), meşaleler, kapılar, çarpışma (`collide`), görüş hattı (`los`).
  - `js/assets.js` GLB yükleme (meshopt), `Rig` (karakter + animasyon + silah takma), yordamsal yaratıklar (yarasa, örümcek, balçık, hayalet, golem, solucan), `prop(name)`.
  - `js/game.js` oyun döngüsü: oyuncu, savaş (yakın/menzilli/büyü/bomba), yaratık yapay zekâsı (dolaş/kovala/akış haritası), boss özel saldırıları, ganimet, tuzak, kapılar, rekabet/takım botları.
  - `js/kroki.js` parşömen kroki ve mini harita. `js/main.js` ekranlar, HUD, dokunmatik kontroller. `js/audio.js` WebAudio ile üretilen sesler/müzik. `js/save.js` localStorage `dehliz-save-v1`.
- `android/` WebView sarmalayıcı (paket `com.sviapp.dehliz`), test anahtarı `android/test-imza.keystore` (şifre dehliz-test, takma ad test) — sadece deneme APK'ları için, mağaza anahtarı DEĞİL.
- `tools/modelleri-hazirla.mjs` KayKit GLB'lerini budar/sıkıştırır (gltf-transform + meshoptimizer). `tools/ikon.html` simge çizimi.

## Derleme
`main`'e push -> `.github/workflows/apk.yml` -> APK `test` ön sürümüne (Releases) ve `apk` dalına konur.
Doğrudan link: https://github.com/sviappdeveloper-sketch/dehliz/releases/download/test/Dehliz.apk
Hata olursa kayıt `derleme-hatasi` dalında. Depo açık (kullanıcı açtı, 31 Ara); gizli depolarda Actions fatura yüzünden durabiliyor.

## Yerel deneme
`cd public && python3 -m http.server 8765`, tarayıcıda `index.html#test=5` (5. bölüm doğrudan kroki). `window.__dbg()` oyun nesnesi. Bilgisayarda WASD, Boşluk saldırı, Shift koş, R kaç, 1-3 silah, F kit, G yiyecek, E tüccar, oklar kamera.

## Varlıklar ve lisanslar
- KayKit Adventurers / Skeletons / Dungeon Remastered — Kay Lousberg, CC0 (github.com/KayKit-Game-Assets). `public/assets/LICENSES.txt`.
- three.js MIT (`public/lib/THREE-LICENSE.txt`), Rubik yazı tipi OFL.
- Kaya/toprak dokuları: ambientCG Rock031 ve Ground015, CC0 (`public/assets/tex/`, GitHub kopyası zuujis-cc0/ambientcg-materials-*).

## Durum (31 Ara 2026)
- v0.1.0: Macera 100 bölüm (tohumlu), kroki + ezber sayacı, 5 kahraman, 7 silah (3 seçilir), kit/yiyecek, tokluk/güç/can, tünel tüccarı, sandık, tuzak, sahte kapı pususu, her 10 bölümde boss, rekabet (3 bota karşı) ve takım (2v2 bot) çevrimdışı.
- 31 Ara: ElevenLabs ile 25 efekt + 3 müzik üretildi (`public/sfx/`, KAYNAK.txt). audio.js dosya varsa onu, yoksa yordamsal sesi çalar; müzik HTMLAudio ile (menu/cave+ambience/boss). ~2.550 kredi harcandı (müzik ~1.460, efekt ~90, vokal kontrolü için yazıya dökme 990).
- 31 Ara v0.2.0 (kullanıcı: "grafikler kötü, gerçekçi olsun, duvar örülü olmasın"): tuğla/blok duvarlar kaldırıldı. `public/js/cave.js`: labirent yolları iskeletinden uzaklık alanı (sdf) → tek parça yükseklik örgüsü (20 m parçalar, 0.4 m adım; büyük haritada 0.5), triplanar kaya+toprak dokusu (onBeforeCompile), ıslaklık ve kuytu gölgesi öznitelikleri, dikit/kaya parçaları (InstancedMesh), fener ışığında toz. CELL 4→5 (duvarlar kalın), çarpışma duvar yarı kalınlığı 1.5, köşe 1.6. Fener oyuncunun arkasından gölge düşürür (PCFSoft, 512). Menü arka planı da doğal mağara salonu (makeMenuField). Sandık konusu kullanıcı isteğiyle kapandı (olduğu gibi kalsın).
- 31 Ara: Mixamo bulut tarayıcıda çalışmadı (WebGL yok, indirme ulaşmıyor). Kullanıcı onayıyla ("Kur ve yenile") Ara 3D Gen'in kendi npm aracı `ara3d@0.34.0` bulut ortamına kuruldu (başka paket kurulmadı; ARA3D_TELEMETRY=0). Karakterler: knight=The Explorer, barbarian=The Wasteland Survivor, rogue=The Adventurer, mage=The Zulu Warrior, hooded=The Soldier, skel_minion=The Gangster (hortlak tonu), skel_warrior=Heavy brute, skel_rogue=The Masked Robber, skel_mage=Elder. Üretim: `npx ara3d export --preset ... --detail low --no-animations`, animasyonlar Athletic man'den tek dosya; `tools/karakterleri-hazirla.mjs` morf hedeflerini, diş/dili, normal haritaları atar, dokuları küçültür, örgüyü sadeleştirir, klipleri eski KayKit adlarına eşler. Rig: silah WeaponR kemiğine, sol el LeftHand altına; kalça yüksekliği karakter boyuna göre ölçeklenir (clipFor). Silahlar weapons.glb: Ara kılıç/bıçak + KayKit balta/arbalet/asa/değnek/bomba/kalkan.
- Sırada (v0.3 sonrası): gerçekçi yaratıklar (yarasa, örümcek, balçık, hayalet, golem, solucan hâlâ yordamsal), silah tutuş ayarları.
- 31 Ara v0.3.0 (kullanıcı: menü kötü, yukarıdan kamera olmasın, hareket zayıf, eski usul Çin esintili giyim ama Çinli olmayan yüzler, ekrana sığmayanlar, geri tuşu "Çıkmak istiyor musun?" sorsun, tüccar yerine eksilince satın alma önerisi):
  - Karakterler `tools/karakterler/*.json` (ara3d --params): uzun tunik/tunik, kuşak, çizme, düz renkli kumaş; asian=0. Animasyonlar 38 klip (Walk_Back, Strafe_*, Run_Lean_*, Dodge_Left/Right, Stumble, Turn_*, Kick, Knockdown...).
  - Kamera: game.camMode 'tps' (omuz arkası ~1.3 m, kaya/tavana girmez) veya 'fps' (Head kemiği; elde silah kameraya bağlı, saldırıda sallanır). Ayarlar'da ve HUD'daki 👁️ ile değişir (S.cam). Sağ alan sürükleme: yatay+dikey bakış.
  - Hareket: ileri koşuda karakter yöne döner ve kamera yavaşça arkasına geçer; geri/yan çubukta Walk_Back/Strafe; yavaş itişte yürüme; hızlı dönüşte koşu eğilmesi; yönlü kaçış.
  - Mağaraya tavan (cave.js ceil + buildHeightMesh ceiling), duvarlar 4.4 m.
  - Tüccar yok (P.merchants=0): game.pickOffer/quickBuy, HUD'da "<eşya> al · fiyat" düğmesi yalnız altın yetiyorsa.
  - Giriş ekranı: mağara tüneli, kahraman arkası dönük, uzakta gün ışığı, gerçekçi meşaleler (world.makeTorches); alt şerit düğmeler.
  - Geri tuşu: oyunda/krokide/ana menüde "Çıkmak istiyor musun?"; ana menüde Evet = uygulamayı kapatır (DehlizApp.exit JS köprüsü). Alt ekranlarda geri = ana menü.
  - Küçük ekran: @media (max-height:440px) sıkı düzen, .lv.boss HUD .boss stilinden ayrıldı, kroki etiketleri tuvale sığar.
- 31 Ara v0.4.0 (kullanıcı: "Büyük kocaman bir tünelden macerayı sürdüreceksin"; "Tünelin içinde başlamayacak içinde de bitmeyecek, kapı kavramını işleme, çıkış olsun, yanlış çıkışta tehlike"):
  - CELL 9 m; yol yarıçapı 2.3-3.6 m (kavşaklarda salon), tavan 6-9 m kubbe, duvarlar 10.5 m. Bölüm boyutu 5x5 → ~18x18. Zemin örgü adımı 0.6/0.75, tavan 0.9/1.1.
  - Çarpışma artık görünen kayayla aynı: world.collideField(field.sdf) + game.col(); mermi kaya içine girince patlar.
  - Giriş: labirentin batısında açık havada düzlük (field.entry), oyuncu dışarıda başlar; mağara ağzından girer. Çıkışlar kapısız; her biri sınırdan 1.6 hücre dışarı açık havaya uzanır (field.exits), sonunda gün ışığı parıltısı. field.outside() ile tavan yok, sis/ışık açık havada aydınlanır (game.updateOutdoor).
  - Doğru çıkış: dışarı 3.5 m çıkınca kazanılır (boss sağsa geri itilir). Yanlış çıkış: world.gates[i].hazard = rock | gas | cliff | ambush → game.hazard(): hasar, zehir, devrilme, pusu ve geri itme; 3.5 sn bekleme.
## Sıradaki
1. Telefonda deneme geri bildirimi, performans ayarı.
3. Çevrimiçi rekabet/takım (telefonlar arası): ücretsiz seçenek, kart yok (kullanıcının diğer oyunlarındaki gibi).
4. Mağaza: imzalı AAB, Play kaydı (kullanıcı onayıyla), depo mağaza öncesi gizlenecek.

## v0.5.0 — gerçekçi yaratıklar ve kalkan (31 Aralık 2026)
- `public/assets/beasts/`: yarasa (bat), dev fare (rat), bataklık kabuklusu (limule), kaya golemi (golem). Kaynaklar ve lisanslar `public/assets/LICENSES.txt` içinde, hepsi CC0. Üretim: `tools/yaratiklari-hazirla.mjs` (gltf-transform; golem 178 bin köşeden ~10 bin üçgene indirildi, dokular 512 px).
- `assets.js`: `BEAST_INFO` (boy ve eksen), `Beast` sınıfı (kendi AnimationMixer'ı; klipler idle/walk/run/fly/attack/hit/die adlarıyla). `A.beasts[model]` varsa `spawnMob` yordamsal yaratık yerine bunu kullanır.
- `game.js`: `animBeast` (hareket/boşta/uçuş klibi, vuruşta kırmızı parlama; saldırı klibi olmayan golem öne eğilir), ölümde `die` klibi ya da devrilme (`topple`).
- `data.js`: yeni yaratıklar `rat` (Dev Mağara Faresi) ve `limule` (Bataklık Kabuklusu, zırhlı ve zehirli) kademe havuzlarına eklendi.
- Kalkan: Poly Haven kite_shield `assets/props/kite_shield.glb` (tools/kalkani-hazirla.mjs), `Round_Shield` yerine geçer.
- Bulunamayanlar: hareketli gerçekçi örümcek, balçık, hayalet, solucan; balta, arbalet, asa için ücretsiz ve lisansı uygun gerçekçi model yok. Bunlar hâlâ yordamsal / KayKit.

## v0.6.0 — kendi kurduğum gerçek dokulu silah ve yaratıklar, yeni kroki, PUBG tarzı kontroller (31 Aralık 2026)
- `js/realgear.js`: balta, arbalet, ateş asası, buz değneği (`buildRealWeapons`, main.js yüklemeden sonra çağırır) ve örümcek, balçık, hayalet, kum solucanı (`makeCreature` bunlara yönlenir). Dokular `assets/tex/` (Poly Haven, CC0), `cave.js` TEX_FILES ile yüklenir.
- `kroki.js`: kapı kareleri ve kırmızı çarpı kalktı. Girişte yeşil, doğru çıkışta kırmızı ok; `m.path` ile doğru yol boyunca ayak izleri (kullanıcı istedi: "yolu göstersin").
- Kontroller (main.js `bindControls`, style.css): sol altta her zaman görünen yön kolu; kolu halkanın üstüne itip bırakınca koşu kilitlenir. Kamera çevirme tuşları ⟲ ⟳ (`input.turn`). Tuşlar küçük ve yarı saydam, silah yuvaları alt ortada.
- Açılış: `game.introT` 2,8 sn; kamera karakterin önünde hafif yanda, sonra omuz arkasına süzülür; hareket edince kısalır.

## v0.7.0 — mağara dışında 50 m'lik alanlar, eski harita krokisi, tam mini harita (31 Aralık 2026)
- `cave.js`: `OUT_LEN = 50`. `field.zones`: giriş ve doğru çıkış için açık hava vadisi (kaya yüzündeki ağızdan dışarı ~50 m, ağızda daralan huni), sahte çıkışlar için küçük daire. `outside()` artık yalnız bu alanlarda 1; tünelin kendisi tavanlı. Alan çevresinde yamaçlar yumuşak.
- `outdoor.js`: temalar (orman, karanlık orman, harabe, bataklık, kanyon, çöl, mezarlık, volkanik). `themesFor(kademe, bölüm)`: giriş kademeye göre, çıkış bölüme göre farklı. Süsler InstancedMesh; ağaç/sütun/kaya için daire çarpışma (`world.colliders`). Mağara ağzına kaya kemer. Doğru çıkıştaki varış yeri: sancak ve ateş (`buildGoal`); oraya varınca bölüm biter (`game.updateGoal`), botlar da oraya koşar.
- `game.updateOutdoor`: bulunulan alanın göğü, sisi, güneşi; uzaktaki alan grubu gizlenir; kamera görüş mesafesi mağarada 85 m.
- `kroki.js`: yazı yok; yırtık ve yanık kenarlı parşömen, mürekkep oklar, pusula gülü. `drawMini`: labirentin tamamı; oyuncu mavi ok, yaratıklar kırmızı, insan düşmanlar turuncu, bölüm bekçisi mor, rakipler yeşil/sarı nokta.

## v0.8.0 — telefonlar arası çevrimiçi rekabet ve takım (1 Ocak 2027)
- `js/net.js` (PeerJS): ev sahibi oda kurar (5 harfli kod, eş kimliği `dehliz-v1-KOD`), en çok 4 kişi. Misafirler ev sahibine bağlanır; ev sahibi konumları 10 Hz dağıtır, bitişleri sıralar. Genel PeerJS sunucusu + Google STUN + Open Relay TURN. Deneme için `window.__peerOpts` ile başka sunucu (bu makinede 0.peerjs.com kapalı; yerel `peer` sunucusuyla iki sayfa denendi).
- `main.js`: ana menüde 🌐 Çevrimiçi → ad, Oda kur / kodla Katıl → oda ekranı (ev sahibi: Rekabet/Takım, Kolay/Orta/Zor, Başlat). Herkes aynı tohumla aynı labirente girer; kroki sayacı bitince hep birlikte başlar. Menüye dönünce odadan çıkılır.
- `game.js`: uzak oyuncular `bots` dizisinde `remote: true` (yapay zekâ yok, gelen konuma yumuşak geçiş). Kendi bitişin `net.finished`; uzak bitiş `botFinish`. Takımda ilk çıkan takım kazanır (`myTeam`). Her telefonun yaratıkları kendine ait.
