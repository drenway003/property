import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const checks = [
  {
    file: path.join(root, 'docs/design-reference/Property platform UI preview - Customer app.html'),
    expected: 'fe6e322da525aec0d0f170f4ee972d4475ec3136d55d6aa4abd219950616288d',
  },
  {
    file: path.join(root, 'docs/design-reference/Property_Book_Approved_UI_Reference.css'),
    expected: '3b2858451c56fa6399d5ca07dbb49b68b30e6ae6f2fc020cedea965e6046e5d2',
  },
];

let ok = true;
for (const c of checks) {
  if (!fs.existsSync(c.file)) {
    console.error('MISSING:', c.file);
    ok = false;
    continue;
  }
  const actual = crypto.createHash('sha256').update(fs.readFileSync(c.file)).digest('hex');
  if (actual !== c.expected) {
    console.error('HASH MISMATCH:', c.file, '\n  expected:', c.expected, '\n  actual:  ', actual);
    ok = false;
  } else {
    console.log('OK:', path.basename(c.file), actual);
  }
}
if (!ok) process.exit(1);
