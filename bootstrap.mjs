import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { inflateRawSync } from 'node:zlib';

const root = resolve('.');

function entries(zip) {
  let end = -1;
  for (let i = zip.length - 22; i >= Math.max(0, zip.length - 65557); i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('ZIP has no directory');
  const count = zip.readUInt16LE(end + 10);
  let offset = zip.readUInt32LE(end + 16);
  const out = [];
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
    out.push({ name, flags, method, compressedSize, size, localOffset, zip });
  }
  return out;
}

function dataFor(entry) {
  if (entry.flags & 1 || entry.size > 32 * 1024 * 1024) throw new Error('Unsupported ZIP entry');
  const zip = entry.zip;
  if (zip.readUInt32LE(entry.localOffset) !== 0x04034b50) throw new Error('Invalid ZIP file');
  const start = entry.localOffset + 30 + zip.readUInt16LE(entry.localOffset + 26) + zip.readUInt16LE(entry.localOffset + 28);
  const input = zip.subarray(start, start + entry.compressedSize);
  const data = entry.method === 0 ? input : entry.method === 8 ? inflateRawSync(input, { maxOutputLength: entry.size }) : null;
  if (!data || data.length !== entry.size) throw new Error('Invalid archive file size');
  return data;
}

function safeRelative(relative) {
  const parts = relative.split('/');
  if (!relative || parts.some(p => p === '..' || p === '.git' || p.startsWith('.env')) || relative.includes('\\')) {
    throw new Error('Unsafe archive path');
  }
}

function writeAt(relative, data) {
  const target = resolve(root, relative);
  if (!target.startsWith(root + sep)) throw new Error('Path outside project');
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}

// 1. The original image-complete website package.
const main = readFileSync('global-catering-vercel-final.zip');
let files = 0;
let images = 0;
for (const entry of entries(main)) {
  if (!entry.name.startsWith('global-catering/') || entry.name.endsWith('/')) continue;
  const relative = entry.name.slice('global-catering/'.length);
  safeRelative(relative);
  if (relative === 'vercel.json' || relative === 'bootstrap.mjs') continue;
  writeAt(relative, dataFor(entry));
  files++;
  if (relative.startsWith('public/__l5e/')) images++;
}
if (images !== 30) throw new Error(`Expected 30 image files, got ${images}`);
console.log(`Prepared ${files} website files, including all ${images} images.`);

// 2. The current site files, optimized photos and the home page video.
const update = readFileSync('site-update-2.zip');
let latest = 0;
for (const entry of entries(update)) {
  if (!entry.name.startsWith('payload/') || entry.name.endsWith('/')) continue;
  const relative = entry.name.slice('payload/'.length);
  safeRelative(relative);
  writeAt(relative, dataFor(entry));
  latest++;
}
console.log(`Applied ${latest} current site files.`);
