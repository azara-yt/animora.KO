# Animora

تطبيق مجاني للرسوم المتحركة 2D. هذه المرحلة: الهيكل والواجهات فقط.

التشغيل: افتح `index.html` في المتصفح (لا يحتاج إلى تثبيت).

- `js/core.js` التخزين والتنقل
- `js/tools.js` قائمة الأدوات
- `js/screens/` ملف لكل شاشة
- `css/app.css` التصميم

المراحل المقترحة: 1) الفرشاة والممحاة 2) الطبقات 3) الإطارات والتشغيل 4) التعبئة والتحديد والتحريك 5) التصدير.
لتحويله لاحقاً إلى تطبيق Android وiOS يمكن تغليفه باستخدام Capacitor.

## Android (Capacitor 9، يحتاج Node 24 وAndroid Studio)
1. `npm install`
2. `npm run build`
3. `npx cap add android` (مرة واحدة)
4. `npm run sync` ثم `npx cap open android`

## محرك الرسم
يُربط عبر `Animora.surface` في `js/canvas/surface.js`. لكل طبقة وإطار معرّف ثابت `id`.

## بناء APK دون Android Studio
ارفع محتويات المشروع (ومنها مجلد `.github`) إلى مستودع GitHub، ثم من تبويب Actions شغّل "Build APK" ونزّل `animora-debug-apk`.
هذه نسخة تجريبية (debug)؛ نشرها في المتجر يحتاج توقيعاً.
