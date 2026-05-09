import fs from 'fs';
import path from 'path';

function addReactImport(filePath: string) {
  const fullPath = path.join(process.cwd(), filePath);
  let content = fs.readFileSync(fullPath, 'utf-8');
  if (!content.includes("import React") && !content.includes("import * as React")) {
    content = "import React from 'react';\n" + content;
    fs.writeFileSync(fullPath, content, 'utf-8');
    console.log(`Added React import to ${filePath}`);
  }
}

addReactImport('src/App.tsx');
addReactImport('src/hooks/useAuth.tsx');
addReactImport('src/pages/Login.tsx');
addReactImport('src/pages/Register.tsx');
addReactImport('src/pages/Subscription.tsx');
addReactImport('src/pages/VideoPlayer.tsx');
addReactImport('src/pages/admin/AdminUploadVideo.tsx');
