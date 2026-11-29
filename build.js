const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');
html = html
  .replace('__SUPABASE_URL__', process.env.SUPABASE_URL || '')
  .replace('__SUPABASE_KEY__', process.env.SUPABASE_KEY || '')
  .replace('__GIPHY_KEY__', process.env.GIPHY_KEY || '');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', html);
fs.copyFileSync('badwords.js', 'dist/badwords.js');