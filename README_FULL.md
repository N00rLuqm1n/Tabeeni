# تابعني — Tabeeni (`v0.3.3`)

تطبيق سطح مكتب للبث السينمائي (أفلام، مسلسلات، أنمي) مبني بـ **Tauri v2 + Rust + Svelte 5 Runes + TypeScript**، مع محرك تورنت محلي مدمج (`Emberglow P2P` / `librqbit` / `torrentplayer-swarm`)، ودعم كامل لإضافات Stremio وخدمات Debrid المباشرة، وترجمة عربية ذكية، وميزة **«المشاهدة معاً» (Watch Together)** عبر الإنترنت باستخدام **Cloudflare Workers Durable Objects**.

---

## 1. المعمارية العامة وتدفق العمل

```text
Tabeeni.exe (Tauri v2 / WebView2)
├── src-tauri/ (Rust Backend)
│   ├── lib.rs          — تهيئة التطبيق، المسارات، System Tray، وعزل النسخ (--instance / TABEENI_INSTANCE_DIR)
│   ├── commands.rs     — إضافة التورنت، start_stream، الأولوية التسلسلية للقطع، الإحصاءات، والإيقاف
│   ├── net_fetch.rs    — أوامر fetch_url_text، fetch_url_bytes، و http_request (GET/POST لتجاوز CORS)
│   ├── cache.rs        — قياس الكاش وتنظيفه (Policy / AllFinished / AllUnprotected)
│   ├── settings.rs     — الإعدادات، الأسرار عبر OS Keyring، clear_cache، و open_cache_dir
│   ├── window.rs       — تقليل ذاكرة WebView2 عند التصغير، System Tray، و Autostart على ويندوز
│   ├── details.rs      — بيانات التورنت وفتح الروابط الخارجية في المتصفح الافتراضي
│   └── preload.rs      — التحميل المسبق للنسخة الأفضل وإلغاؤه قبل تفريغ الكاش
│
├── crates/ (12 Cargo Workspace Crates)
│   ├── torrentplayer-swarm / torrent / stream / prioritize
│   ├── torrentplayer-search / net / media / library (SQLite)
│   └── torrentplayer-settings / player / course / bench
│
├── ui/ (Svelte 5 Runes + TypeScript + Vite)
│   └── src/
│       ├── App.svelte                          — الهيكل الرئيسي، المشغل، نوافذ البحث والتفاصيل، وربط Watch Party
│       └── lib/
│           ├── ipc.ts                          — غلاف موحّد ومُنمَّط لكل أوامر Tauri IPC
│           ├── tabeeni/
│           │   ├── store.svelte.ts             — البروفايلات المعزولة، الترحيل الآمن، الإضافات، Debrid، النسخ الاحتياطي JSON
│           │   ├── watchParty.svelte.ts        — مخزن الغرفة المشترك، Auto-Reconnect، Control Mode، ومشاركة العمل
│           │   ├── debrid.ts                   — محلل Real-Debrid / TorBox / AllDebrid / Premiumize عبر Rust http_request
│           │   ├── stremio.ts                  — استعلام إضافات Stremio (عبر Rust لتجاوز CORS)
│           │   ├── addonDirectory.ts           — دليل الإضافات وترتيب الأولوية
│           │   ├── subtitles.ts                — جلب/فلترة/ترتيب الترجمات العربية + UTF-8 / Windows-1256
│           │   ├── ranker.ts                   — ترتيب نتائج Emberglow وStremio
│           │   ├── tmdb.ts & mdblist.ts        — الكتالوج والتفاصيل والمواسم والتقييمات
│           │   ├── introSkip.ts                — IntroDB (مسلسلات) و AniSkip (أنمي)
│           │   └── scrobbler.ts                — إرسال start/pause/stop إلى Trakt و Simkl
│           └── components/tabeeni/
│               ├── HomeView.svelte             — Hero متحرك، صف منصات بـ mask-image، ومتابعة المشاهدة
│               ├── CatalogView.svelte          — ترقيم صفحات حقيقي وفلاتر
│               ├── GlobalSearchModal.svelte    — البحث الشامل (Ctrl + K)
│               ├── MediaDetailModal.svelte     — التفاصيل، بحث مزدوج، Season Packs، Debrid، وزر «مشاهدة هذه النسخة»
│               ├── TabeeniPlayer.svelte        — المشغل، الترجمات، Up Next، تخطي المقدمة، ومزامنة Watch Party
│               ├── WatchTogetherView.svelte    — غرف المشاهدة، صلاحيات التحكم، الأعضاء، والدردشة الفورية
│               ├── ProfilesView.svelte         — إدارة البروفايلات مع معاينة حيّة و PIN
│               ├── LibraryView.svelte          — المفضلة، المشاهدة لاحقاً، وسجل المشاهدة
│               ├── TabeeniSettingsView.svelte  — الإعدادات، الكاش، نافذة تأكيد مخصصة، والنسخ الاحتياطي JSON
│               ├── Sidebar.svelte              — شريط جانبي مع شارة Ctrl+K هادئة
│               ├── ProviderView.svelte         — تصفح المنصات والاستوديوهات
│               └── LiveTvView.svelte           — صفحة «قريباً» (قيد التطوير للإصدارات القادمة)
│
└── ../tabeeni-relay/ (Cloudflare Workers + Durable Objects)
    ├── worker.js       — خادم WebSocket Relay يمرّر جميع رسائل JSON حسب ?room=CODE
    └── wrangler.toml   — إعداد النشر (new_sqlite_classes للباقة المجانية)
```

---

## 2. كيف تعمل الأنظمة الرئيسية

### البحث المزدوج (Emberglow + Stremio + Debrid)
- يبدأ البحث في `Emberglow P2P` و`Stremio` بالتوازي عند فتح نافذة العمل.
- إذا تأخر `Emberglow` أكثر من 3 ثوانٍ أو عاد بـ `0` نتائج بينما `Stremio` جاهز، ينتقل العرض تلقائياً إلى تبويب `Stremio`.
- تظهر أول نتيجة كـ **«الأفضل / Best Match»** لزر **«تشغيل الأفضل الآن»**، كما يظهر بجانب كل نتيجة في القائمتين زر **«مشاهدة هذه النسخة»** للاختيار اليدوي.
- يتم تمييز نسخ `CAM / HDCAM / TS` بشارة تحذير برتقالية.
- عند توفر مفتاح **Debrid**، يحاول `debrid.ts` تحويل `infoHash` إلى رابط HTTP مباشر عبر أمر Rust `http_request` (لتجنب قيود CORS في WebView2)، ثم يُمرَّر مباشرةً للمشغل بـ `streamId: 0` دون `addTorrentLink`. إذا فشل الحل أو لم يكن الملف Cached، يعود تلقائياً إلى `Emberglow P2P`.

### حزم المواسم (`Season Packs`)
- عند فتح تورنت متعدد الملفات لمسلسل (مثل `Game of Thrones` بحجم ~50GB)، تطابق دالة `findEpisodeVideoFile` الحلقة المطلوبة تلقائياً (`S01E01`، `1x01`، `Ep 01`، `E01`) وتبدأ بث هذا الملف فقط مع أولوية القطع الأولى والأخيرة عبر `PrioritizeConfig::default()`.
- تظهر أخطاء المساحة أو قلة Seeders أو مهلة الاتصال برسالة واضحة أعلى لوحة المصادر.

### الترجمات العربية الذكية
- يجلب الترجمات من `OpenSubtitles v3` وإضافات Stremio وملفات التورنت والملفات المحلية (`.srt` / `.vtt`).
- يدعم ترميز `UTF-8` مع تراجع تلقائي إلى `Windows-1256`.
- يرفض الترجمات الفارسية/الأردية/اللاتينية المسمّاة خطأً كعربية (`isMislabeledArabicSubtitle`).
- يرتب القائمة بـ **«العربية»** أولاً ثم باقي اللغات أبجدياً، ويربط اتجاه العرض ديناميكياً (`rtl` للعربية و`ltr` لباقي اللغات).
- يحترم `defaultSubLang` و`autoLoadArabicSub` من إعدادات المشغل.

### البروفايلات المعزولة والنسخ الاحتياطي
- يتم عزل `favorites` و`watchLater` و`history` و`continueWatching` في `localStorage` باستخدام مفاتيح مستقلة لكل بروفايل (`<key>.<profileId>`).
- يتم ترحيل البيانات القديمة تلقائياً لمرة واحدة لأول بروفايل موجود (`tabeeni.profileDataMigrated.v1`).
- يدعم تصدير واستيراد نسخة احتياطية كاملة بصيغة `JSON` تشمل الإعدادات، الإضافات، البروفايلات، بيانات كل بروفايل، ومفاتيح `TMDB / MDBList / Debrid / Trakt / Simkl`.

### المشاهدة معاً (`Watch Together`)
- يتصل افتراضياً بخادم Cloudflare Durable Objects Relay:
  `wss://tabeeni-relay.tabeeni-app.workers.dev?room=CODE`
- يدعم `wss:` بشكل صريح في `connect-src` داخل `tauri.conf.json`.
- **حماية من `DataCloneError`:** تُحوَّل جميع الرسائل إلى JSON عادي ويُرسل عبر `WebSocket` أولاً ثم `BroadcastChannel` داخل `try/catch`.
- **تشغيل تلقائي للضيوف:** عند ضغط المضيف على **«إرسال للغرفة ومشاهدة معاً»**، تُرسَل حمولة `media` متكاملة (`mediaItem`, `imdbId`, `season`, `episode`, `infoHash`, `magnet`, `streamUrl`, `sourceName`) ويفتح المشغل تلقائياً لدى الضيوف مع بقاء زر **«تشغيل الفيلم المتزامن»** كخيار يدوي احتياطي.
- **صلاحيات التحكم (`controlMode`):**
  - `everyone` (الافتراضي): الجميع يتحكم بالمشغل.
  - `host_only`: المضيف وحده يتحكم في `Play / Pause / Seek`، ويظهر للضيف تنبيه **«التحكم للمضيف فقط»** عند المحاولة.
- **إعادة اتصال تلقائي (`Auto-Reconnect`):** تراجع أُسّي (`exponential backoff`) عند أي انقطاع مؤقت دون إخراج الأعضاء من الغرفة.
- **منع حلقات الارتداد:** تجاهل `selfId`، مزامنة الوقت فقط عند فرق `> 2` ثانية، وحارس `suppressPartyEmit` لمدة `1000ms`.

---

## 3. متغيرات البيئة ومسارات التخزين

| العنصر | المسار / القيمة |
| :--- | :--- |
| **مجلد الكاش الافتراضي** | `%USERPROFILE%\Downloads\Tabeeni` (مع ترحيل تلقائي من `Downloads\TorrentPlayer` القديم) |
| **عزل نسخة ثانية** | `TABEENI_INSTANCE_DIR` أو `TORRENTPLAYER_PROFILE_DIR` أو خيار `--instance <dir>` |
| **عزل بيانات WebView2** | `WEBVIEW2_USER_DATA_FOLDER` |
| **سكريبت النسخة الثانية** | `launch-second-instance.bat` في جذر المشروع (يستخدم `%TEMP%\Tabeeni_Instance2`) |
| **التشغيل مع ويندوز** | `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` بقيمة `Tabeeni` |
| **خادم Relay الافتراضي** | `wss://tabeeni-relay.tabeeni-app.workers.dev` |

---

## 4. الاعتماديات وأوامر الفحص والبناء

### المتطلبات
- Node.js `>= 22` و `npm`
- Rust `>= 1.90` (Edition `2024`) و Tauri CLI v2

### أوامر التحقق اليومية
```powershell
# داخل مجلد ui\
npm run check      # فحص TypeScript و Svelte بدون أي تحذيرات
npm run build      # بناء واجهة الإنتاج (Vite)
npm test           # تشغيل اختبارات Vitest

# داخل مجلد src-tauri\
cargo check        # فحص كود Rust
```

### بناء النسخة النهائية (Windows Installer)
```powershell
# من داخل مجلد ui\
npm run tauri build
```
تظهر الملفات الناتجة داخل `target\release\`:
- `target\release\Tabeeni.exe` (النسخة المحمولة)
- `target\release\bundle\nsis\Tabeeni_0.3.3_x64-setup.exe` (مثبّت NSIS)
- `target\release\bundle\msi\Tabeeni_0.3.3_x64_en-US.msi` (مثبّت MSI)

---

## 5. القيود المعروفة وخارطة الطريق (`v0.4`)

### القيود الحالية
- صفحة **Live TV** (`LiveTvView.svelte`) لا تزال واجهة «قريباً».
- إعداد `hardwareAccel` محفوظ للعرض فقط لأن WebView2 يدير تسريع العتاد على مستوى العملية.
- مفاتيح API (`TMDB`, `MDBList`, `Debrid`, `Trakt/Simkl`) تُخزَّن في `localStorage` (بينما أسرار الشبكة/VPN تستخدم OS Keyring).
- حجم `THIRD_PARTY_NOTICES-*.js` (`522 kB`) يطلق تحذير Vite المعتاد وغير المعطِّل.

### خارطة طريق `v0.4` وما بعدها
1. **التحديث التلقائي (`tauri-plugin-updater`) + GitHub Releases** (مؤجَّل عمداً لما بعد استقرار `v0.3.3`).
2. **مشغل أصلي (`libmpv`) + Picture-in-Picture (PiP)** لدعم HDR وترجمات ASS/SSA المعقدة.
3. **مزامنة Trakt / Simkl ثنائية الاتجاه** عبر OAuth Device Flow.
4. **Live TV** مع دعم قوائم M3U ودليل البرامج (EPG).
5. **نقل مفاتيح Debrid/TMDB إلى OS Keyring** وتقليل حجم `THIRD_PARTY_NOTICES`.
