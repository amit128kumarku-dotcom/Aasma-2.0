import fs from 'fs';
import path from 'path';

const file = path.join(process.cwd(), 'server.ts');
let content = fs.readFileSync(file, 'utf-8');

content = content.replace(
  '    const { title, description, category } = req.body;',
  '    const { title, description, category, duration, ad_link_url, ad_logo_url, priority } = req.body;'
);

content = content.replace(
  '      INSERT INTO videos (id, title, description, thumbnail_url, video_url, category, duration)',
  '      INSERT INTO videos (id, title, description, thumbnail_url, video_url, category, duration, ad_link_url, ad_logo_url, priority)'
);

content = content.replace(
  '      VALUES (?, ?, ?, ?, ?, ?, ?)',
  '      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
);

content = content.replace(
  '    `).run(videoId, title, description, `/uploads/${files.thumbnail[0].filename}`, `/uploads/${files.video[0].filename}`, category || "Latest", "0:00");',
  '    `).run(videoId, title, description, `/uploads/${files.thumbnail[0].filename}`, `/uploads/${files.video[0].filename}`, category || "Latest", duration || "0:00", ad_link_url || null, ad_logo_url || null, priority || "normal");'
);

fs.writeFileSync(file, content, 'utf-8');
console.log('updated server.ts');
