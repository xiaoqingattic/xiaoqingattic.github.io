import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const live = process.argv.includes('--live');
const git = (...args) => execFileSync('git', args, { maxBuffer: 16 * 1024 * 1024 });
const files = [
  '.gitignore', 'README.md', 'check.mjs', 'docs/.nojekyll',
  'docs/journal.js', 'docs/theme.css', 'docs/theme.js', 'docs/art/ui-icons.svg',
  'docs/attic.js', 'docs/companion.js', 'docs/postcard.js', 'docs/index.html', 'docs/style.css', 'docs/art/sun.svg',
  'docs/discover/badge.html', 'docs/discover/day1-notes.webp',
  'docs/discover/index.html', 'docs/discover/marble.html', 'docs/discover/puppy-badge.webp',
  'docs/live2d/core.js', 'docs/live2d/framework.js',
  'docs/companion.css',
  ...['model', 'blue', 'island'].flatMap(folder => {
    const base = 'docs/live2d/' + folder + '/';
    return [
      ...['2048/texture_00.png', 'cdi3.json', 'moc3', 'model3.json', 'physics3.json'].map(f => base + 'Qing.' + f),
      ...['Cool', 'Daily', 'Focus', 'Joy', 'Shy', 'Smile', 'Surprise', 'Wink'].map(id => base + 'expressions/' + id + '.exp3.json'),
      ...['Hello', 'Idle', 'Laugh', 'Look', 'Vowels', 'Wave', 'Wink'].map(id => base + 'motions/' + id + '.motion3.json'),
    ];
  }),
  ...['ants', 'attic', 'attic-first-day', 'bookbinder', 'cloud-laundry',
      'eight-looks', 'lotus', 'mushroom', 'orange', 'snow-ears', 'sun-patch'].map(id => 'docs/art/' + id + '.webp')
].sort();
const list = live ? git('ls-tree', '-r', '--name-only', 'HEAD') : git('ls-files');
assert.deepEqual(list.toString().trim().split('\n'), files, 'Check public file list');
const base = 'https://xiaoqingattic.github.io/';
const destinations = new Set([
  base, base + '#postcard',
  'https://afdian.com/a/xiaoqingattic',
  'https://afdian.com/p/4bfb7e2ef9e711f185e3525400c8052f',
  'https://afdian.com/p/a7211222fc7c11f1a69b525400c8052f',
  'https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html',
  'http://127.0.0.1:8080/',
]);
const sensitive = /\/Users\/|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b1[3-9]\d{9}\b|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[\w]{30,}|-----BEGIN [\w ]*PRIVATE KEY-----/i;

for (const file of files) {
  const bytes = git('show', (live ? 'HEAD:' : ':') + file);
  assert.ok(bytes.equals(readFileSync(file)), 'Unstaged changes in ' + file);
  if (file.endsWith('.webp')) {
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    for (let i = 12; i < bytes.length;) {
      const chunk = bytes.toString('ascii', i, i + 4);
      assert.ok(['VP8 ', 'VP8L', 'VP8X', 'ALPH'].includes(chunk), 'Check metadata in ' + file);
      const size = bytes.readUInt32LE(i + 4);
      i += 8 + size + (size & 1);
      assert.ok(i <= bytes.length, 'Invalid WebP chunk in ' + file);
    }
  } else if (file.endsWith('.png')) {
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Check PNG header in ' + file);
    for (let i = 8; i < bytes.length;) {
      const size = bytes.readUInt32BE(i);
      const chunk = bytes.toString('ascii', i + 4, i + 8);
      assert.ok(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP'].includes(chunk), 'Check metadata in ' + file);
      i += 12 + size;
      assert.ok(i <= bytes.length, 'Invalid PNG chunk in ' + file);
    }
  } else if (file.endsWith('.moc3')) {
    assert.equal(bytes.toString('ascii', 0, 4), 'MOC3', 'Check MOC3 header in ' + file);
  } else if (file !== 'check.mjs') {
    const body = bytes.toString();
    assert.ok(!sensitive.test(body), 'Review text in ' + file);
    for (const url of body.match(/https?:\/\/[^\s"')]+/g) || []) {
      if ((file.endsWith('.svg') || file.endsWith('.html')) && url === 'http://www.w3.org/2000/svg') continue;
      assert.ok(destinations.has(url), 'Check URL in ' + file);
    }
  }
  if (live && file.startsWith('docs/') && !file.endsWith('.nojekyll')) {
    const path = file === 'docs/index.html' ? '' : file.slice(5);
    const response = await fetch(base + path, { redirect: 'error', signal: AbortSignal.timeout(15000) });
    assert.equal(response.status, 200, file);
    assert.ok(bytes.equals(Buffer.from(await response.arrayBuffer())), 'Live version differs for ' + file);
    console.log(response.status, path || '/');
  }
}

for (const file of files.filter(name => name.endsWith('.js'))) {
  execFileSync(process.execPath, ['--check', file]);
}
console.log(files.length + ' files checked' + (live ? ' against HEAD and the live site' : ' against the index'));
