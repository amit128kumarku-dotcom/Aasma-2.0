import fs from 'fs';
import path from 'path';

function fixDir(dir: string) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      fixDir(fullPath);
    } else if (entry.isFile() && (fullPath.endsWith('.ts') || fullPath.endsWith('.tsx'))) {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const fixed = content.replace(/\\\`/g, '`').replace(/\\\$/g, '$');
      if (content !== fixed) {
        fs.writeFileSync(fullPath, fixed, 'utf-8');
        console.log(`Fixed ${fullPath}`);
      }
    }
  }
}

fixDir(path.join(process.cwd(), 'src'));
