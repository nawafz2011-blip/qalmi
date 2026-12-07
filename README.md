# قلمي

أقلام وهايلايتر فوق أي موقع كتاب أو واجب، بدون تحميل PDF.
زر العين: مفتوحة تتصفح، مقفلة تكتب.

## ملاحظاتي

قلمي تطبيق ملاحظات: دفاتر (مسطّر، مربعات، نقاط، سادة) وكتب PDF، وتكتب عليها بالقلم.
- أي كتاب PDF تنزّله من موقع داخل التطبيق (مثل مدرستي) ينحفظ في «ملاحظاتي» ويفتح على طول.
- أو «إضافة PDF» من ملفات الجهاز، أو افتح ملف PDF من مدير الملفات واختر قلمي.
- كل شي محفوظ داخل التطبيق على الجهاز. لو حذفت التطبيق تروح الملاحظات.
- عارض PDF هو pdf.js (رخصة Apache 2.0) في `android/assets/app/pdfjs/`.

## شاشة الماك

من الصفحة الرئيسية في التطبيق اضغط «شاشة الماك». يتصل بميزة Screen Sharing الموجودة في الماك (VNC):
- في الماك: System Settings ← General ← Sharing ← Screen Sharing، ومن (i) فعّل «VNC viewers may control screen with password».
- العين مفتوحة: اللمس يضغط في الماك. الضغط المطوّل يسوي كلك يمين، والسحب بإصبعين يسوي سكرول.
- العين مقفلة: تكتب فوق شاشة الماك.
- الاتصال غير مشفّر، فاستخدمه على شبكة البيت بس.

## الملفات

- **التطبيق:** نزّل آخر نسخة من https://raw.githubusercontent.com/nawafz2011-blip/qalmi/main/update/Qalami.apk (أندرويد ٧ وفوق، وأجهزة هواوي بنظام HarmonyOS 4 أو أقدم). بعد أول تثبيت، التطبيق يحدّث نفسه.
- `android/`: كود التطبيق. متصفح بسيط يضيف شريط الأقلام لكل صفحة.
- `web/index.html`: نسخة الموقع، فيها ورقة تجربة وكود الإشارة المرجعية اللي تشغّل الأقلام في أي متصفح.
- `android/assets/qalami.js`: أداة الأقلام نفسها، ومأخوذة من `web/index.html`.

## بناء التطبيق

يحتاج Android SDK (platform 35 و build-tools 35.0.0) و JDK:

```
cd android
ANDROID_HOME=/path/to/android-sdk ./build.sh
```

مفتاح التوقيع محفوظ مشفّر في `android/signing/qalami.keystore.enc`، وكلمة سر التوقيع عند صاحب المستودع.
لازم كل نسخة تتوقّع بنفس المفتاح، وإلا أندرويد يرفض التحديث.

```
QALAMI_KEY_PASS=... ANDROID_HOME=/path/to/android-sdk ./build.sh
```

## نشر تحديث

1. زِد `android:versionCode` (و `versionName`) في `android/AndroidManifest.xml`، وارفع الكود على `main`.
2. شغّل:

```
QALAMI_KEY_PASS=... ANDROID_HOME=/path/to/android-sdk ./android/release.sh "وش الجديد"
```

السكربت يبني التطبيق، ويحط `Qalami.apk` و `version.json` في مجلد `update/`، ويرفعهم على `main`.
التطبيق يشيك على `version.json` كل ما ينفتح، وإذا لقى نسخة أحدث يعرض «حدّث الحين».
