import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { inflateRawSync } from 'node:zlib';

// Unpack the website already checked into this repository before Vercel installs it.
const zip = readFileSync('global-catering-vercel-final.zip');
let end = -1;
for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
  if (zip.readUInt32LE(i) === 0x06054b50) { end = i; break; }
}
if (end < 0) throw new Error('Website ZIP has no directory');
const count = zip.readUInt16LE(end + 10);
let offset = zip.readUInt32LE(end + 16);
const root = resolve('.');
let files = 0;
let images = 0;
for (let i = 0; i < count; i++) {
  if (zip.readUInt32LE(offset) !== 0x02014b50) throw new Error('Invalid ZIP directory');
  const flags = zip.readUInt16LE(offset + 8);
  const method = zip.readUInt16LE(offset + 10);
  const compressedSize = zip.readUInt32LE(offset + 20);
  const size = zip.readUInt32LE(offset + 24);
  const nameLength = zip.readUInt16LE(offset + 28);
  const extraLength = zip.readUInt16LE(offset + 30);
  const commentLength = zip.readUInt16LE(offset + 32);
  const localOffset = zip.readUInt32LE(offset + 42);
  const name = zip.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
  offset += 46 + nameLength + extraLength + commentLength;
  if (!name.startsWith('global-catering/') || name.endsWith('/')) continue;
  const relative = name.slice('global-catering/'.length);
  const parts = relative.split('/');
  if (!relative || parts.some(p => p === '..' || p === '.git' || p.startsWith('.env')) || relative.includes('\\')) throw new Error('Unsafe archive path');
  // Keep the deployment settings and bootstrap controlled by the repository.
  if (relative === 'vercel.json' || relative === 'bootstrap.mjs') continue;
  const target = resolve(root, relative);
  if (!target.startsWith(root + sep)) throw new Error('Path outside project');
  if (flags & 1 || size > 32 * 1024 * 1024) throw new Error('Unsupported ZIP entry');
  if (zip.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('Invalid ZIP file');
  const start = localOffset + 30 + zip.readUInt16LE(localOffset + 26) + zip.readUInt16LE(localOffset + 28);
  const input = zip.subarray(start, start + compressedSize);
  const data = method === 0 ? input : method === 8 ? inflateRawSync(input, { maxOutputLength: size }) : null;
  if (!data || data.length !== size) throw new Error('Invalid archive file size');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
  files++;
  if (relative.startsWith('public/__l5e/')) images++;
}
if (images !== 30) throw new Error(`Expected 30 image files, got ${images}`);
console.log(`Prepared ${files} website files, including all ${images} images.`);

// Apply the latest site files after unpacking the original image-complete package.
const updates = JSON.parse(readFileSync('site-update.json', 'utf8'));
for (const [relative, content] of Object.entries(updates)) {
  if (!relative.startsWith('src/') || relative.split('/').some(p => p === '..' || p.startsWith('.')) || relative.includes('\\') || typeof content !== 'string') throw new Error('Unsafe update path');
  const target = resolve(root, relative);
  if (!target.startsWith(root + sep)) throw new Error('Update outside project');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content);
}
console.log(`Applied ${Object.keys(updates).length} updated site files.`);

// Give the House photo a normal self-hosted address, independent of asset proxy paths.
mkdirSync('public/images', { recursive: true });
writeFileSync('public/images/house-banquet-hall-v2.jpg', readFileSync('public/__l5e/assets-v1/a4e5d25d-0463-4d1c-b774-a8771253d91b/banquet-hall.jpg'));
