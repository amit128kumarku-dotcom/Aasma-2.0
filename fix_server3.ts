import fs from 'fs';
import path from 'path';

const file = path.join(process.cwd(), 'server.ts');
let content = fs.readFileSync(file, 'utf-8');

content = content.replace(/\\\`/g, '`').replace(/\\\$/g, '$');

fs.writeFileSync(file, content, 'utf-8');
console.log('Fixed syntax errors in server.ts');
