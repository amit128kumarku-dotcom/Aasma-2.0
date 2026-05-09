import fs from 'fs';
import path from 'path';

const file = path.join(process.cwd(), 'server.ts');
let content = fs.readFileSync(file, 'utf-8');

content = content.replace(
  'upload.fields([{ name: "video", maxCount: 1 }, { name: "thumbnail", maxCount: 1 }])',
  'upload.fields([{ name: "video", maxCount: 1 }, { name: "thumbnail", maxCount: 1 }, { name: "ad_logo", maxCount: 1 }])'
);

content = content.replace(
  'ad_logo_url || null',
  'files.ad_logo ? `/uploads/${files.ad_logo[0].filename}` : (ad_logo_url || null)'
);

fs.writeFileSync(file, content, 'utf-8');
console.log('updated server.ts for ad logo');
