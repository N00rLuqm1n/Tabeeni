<div align="center">

# تابعني — Tabeeni

**مشغل وتطبيق بث سينمائي حديث وسريع لسطح المكتب مبني بـ Tauri v2 وRust وSvelte 5.**

[![Release](https://img.shields.io/badge/Release-v0.3.4-e50914?style=for-the-badge)](https://github.com/N00rLuqm1n/Tabeeni/releases/latest)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?style=for-the-badge&logo=windows)](https://github.com/N00rLuqm1n/Tabeeni/releases/latest)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app)
[![Rust](https://img.shields.io/badge/Rust-Engine-000000?style=for-the-badge&logo=rust)](https://www.rust-lang.org)
[![Svelte 5](https://img.shields.io/badge/Svelte-5%20Runes-FF3E00?style=for-the-badge&logo=svelte&logoColor=white)](https://svelte.dev)

*A modern, fast desktop cinematic streaming app built with Tauri v2, Rust, and Svelte 5 — featuring dual P2P/Stremio search, Debrid direct playback, smart Arabic subtitles, and real-time Watch Together rooms.*

</div>

---

## لقطات الشاشة والعرض المرئي

| الصفحة الرئيسية (1) | الصفحة الرئيسية (2) |
| :---: | :---: |
| ![الصفحة الرئيسية 1](docs/media/home1.png) | ![الصفحة الرئيسية 2](docs/media/home2.png) |

| المشغل السينمائي | الترجمة العربية الذكية |
| :---: | :---: |
| ![المشغل](docs/media/player.png) | ![الترجمة](docs/media/subtitles.png) |

| غرفة المشاهدة معاً (Watch Together) | تفاصيل الممثل وأعماله |
| :---: | :---: |
| ![المشاهدة معاً](docs/media/watch-together.png) | ![تفاصيل الممثل](docs/media/details.png) |

<div align="center">

| الإعدادات |
| :---: |
| ![الإعدادات](docs/media/settings.png) |

</div>

---

## أبرز المميزات

- **بحث مزدوج وفائق السرعة:** يجمع بين محرك البحث المدمج السريع وإضافات **Stremio** مع خوارزمية ذكية لترتيب المصادر واختيار أفضل نسخة متوازنة (سرعة / جودة / لغة أصلية)، مع زر **«مشاهدة هذه النسخة»** للاختيار اليدوي و**دعم حزم المواسم (`Season Packs`)**.
- **دعم `Debrid` للبث المباشر:** يدعم `Real-Debrid` و`TorBox` و`AllDebrid` و`Premiumize` لتحويل الروابط المخبّأة إلى بث `HTTP` مباشر فائق السرعة، مع تراجع تلقائي للبث المباشر (`P2P`) عند عدم توفر مفتاح.
- **ترجمة عربية ذكية بعمودين:** يجلب الترجمات من `OpenSubtitles v3` و`OpenSubtitles Pro` و`SubDL`، مع فلترة صارمة للترجمات غير العربية، دعم ترميز `Windows-1256` و`UTF-8`، اتجاه ديناميكي (`RTL / LTR`)، وتحكم كامل في التوقيت والحجم واللون والخلفية والموضع.
- **المشاهدة معاً (`Watch Together`):** غرف مشاهدة جماعية عبر الإنترنت (حتى **10 أعضاء**) مع مزامنة `Play / Pause / Seek`، دردشة فورية، تشغيل تلقائي للضيوف، صلاحيات تحكم (**الجميع يتحكم / المضيف فقط**)، ومزامنة `Up Next` للحلقة التالية.
- **إشعارات مخصّصة مستقلة على سطح المكتب:** نافذة تنبيه عائمة أنيقة بتصميم **تابعني** تعمل حتى عند إغلاق إشعارات ويندوز، لمراقبة الأعمال الدارجة والمنصات المفضلة وقائمة التنبيهات الخاصة.
- **بروفايلات معزولة ونسخ احتياطي JSON:** فصل كامل للمفضلة والمشاهدة لاحقاً والسجل ومتابعة المشاهدة لكل بروفايل، مع دعم قفل `PIN` وتصدير واستيراد نسخة احتياطية كاملة بصيغة `JSON`.
- **نافذة تفاصيل الممثل:** عرض السيرة الذاتية والعمر ومكان الميلاد وجميع الأفلام والمسلسلات مرتبة حسب السنة مع فلاتر سريعة.
- **تحديث تلقائي مدمج:** التحقق من الإصدارات الجديدة عبر **GitHub Releases** مع إشعار وتثبيت سلس.
- **تجربة سطح مكتب متكاملة:** شريط نظام (`System Tray`)، تشغيل تلقائي مع ويندوز، اختصار بحث شامل (`Ctrl + K`)، دعم الوضع الداكن والفاتح، وواجهة عربية (`RTL`) وإنجليزية (`LTR`).

---

## التحميل والتثبيت السريع (Windows)

1. توجه إلى صفحة [**الإصدارات (Releases)**](https://github.com/N00rLuqm1n/Tabeeni/releases/latest).
2. حمّل ملف التثبيت المناسب:
   - **`Tabeeni_0.3.4_x64-setup.exe`** (موصى به — مثبّت NSIS)
   - **`Tabeeni_0.3.4_x64_en-US.msi`** (حزمة MSI)
3. شغّل المثبّت واتبع الخطوات.

### ملاحظة Windows SmartScreen
بما أن الإصدارات الأولى غير موقّعة بشهادة رقمية تجارية مدفوعة، قد يظهر تحذير من **Windows SmartScreen** عند التشغيل لأول مرة. يمكنك التحقق من سلامة الملف بمطابقة بصمة **`SHA-256`** المرفقة في ملاحظات الإصدار، ثم الضغط على **More info → Run anyway**.

---

## إعداد مفتاح TMDB API المجاني (لأول تشغيل)

1. أنشئ حساباً مجانياً على [The Movie Database (TMDB)](https://www.themoviedb.org/).
2. افتح صفحة إعدادات API: [themoviedb.org/settings/api](https://www.themoviedb.org/settings/api).
3. أنشئ مفتاح **`API Key (v3 auth)`**.
4. الصق المفتاح في معالج التشغيل الأول داخل **تابعني** (أو في **الإعدادات ← عام**).

---

## خريطة التطوير القادمة

- **Live TV / IPTV:** قيد التطوير لإصدار قادم.
- **الروابط العميقة للغرف (`tabeeni://join/CODE`)** واختيار الأعمال من داخل غرفة المشاهدة معاً.
- **كاش محلي لاستجابات TMDB** ونسخ احتياطي تلقائي في ملف محلي بجانب `localStorage`.

---

## الرخصة

مرخّص بموجب `MIT OR Apache-2.0`.
