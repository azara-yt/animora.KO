// ينسخ ملفات الموقع إلى www التي يغلفها Capacitor
const fs = require('fs');
fs.rmSync('www', { recursive: true, force: true });
for (const item of ['index.html', 'css', 'js', 'assets']) fs.cpSync(item, 'www/' + item, { recursive: true });
