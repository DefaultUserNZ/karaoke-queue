// Karaoke disk indexer: walks one or more folders, pairs audio + lyric-graphics files,
// and names each song from catalog files (.mpl, Juke*.txt, Scdg.cfg) or the filename.
'use strict';
const fs = require('fs');
const path = require('path');

const AUDIO = new Set(['.mp3', '.wav', '.ogg', '.m4a']);
const GRAPHICS = new Set(['.cdg', '.mcg']);
const STANDALONE = new Set(['.zip', '.kar', '.mid', '.mp4', '.mkv', '.avi', '.mov', '.mpg', '.mpeg', '.vob', '.wmv']);
const SKIP_DIRS = /^(\.|\$RECYCLE\.BIN$|System Volume Information$)/i;
// Bump when naming rules change, so saved songbooks are rescanned on the next start.
const VERSION = 2;

// ---------- catalog parsers ----------

// .mpl playlist: "cavsmplrev2" header, uint32 count, then records of 5 length-prefixed strings:
// filename, full path, number, title, artist
function parseMpl(file) {
  const out = new Map();
  try {
    const b = fs.readFileSync(file);
    let p = 0;
    const rs = () => { const n = b[p++]; const s = b.toString('latin1', p, p + n); p += n; return s; };
    if (rs() !== 'cavsmplrev2') return out;
    p += 4;
    while (p < b.length) {
      const [fname, , , title, artist] = [rs(), rs(), rs(), rs(), rs()];
      if (!/\.\w{2,4}$/.test(fname)) break;
      if (title.trim() || artist.trim()) out.set(baseKey(fname), { title: clean(title), artist: clean(artist) });
    }
  } catch { /* unreadable catalog: ignore */ }
  return out;
}

// Juke.txt ("00001|Title|Artist") and Scdg.cfg ("00001#Title#Artist")
function parseDelimited(file) {
  const out = new Map();
  try {
    const text = fs.readFileSync(file, 'latin1');
    for (const line of text.split(/\r?\n/)) {
      const parts = line.split(/[|#]/);
      if (parts.length < 3) continue;
      const num = parts[0].trim();
      if (!/^\d{3,6}$/.test(num)) continue;
      const title = clean(parts[1]), artist = clean(parts.slice(2).join(' '));
      if (title || artist) out.set(num.toLowerCase(), { title, artist });
    }
  } catch { /* ignore */ }
  return out;
}

function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

// "00001.mp3" -> "00001"; "Song.Cdg.mp3" -> "song"
function baseKey(name) {
  let b = name.replace(/\.[^.]+$/, '');
  b = b.replace(/\.(cdg|mcg)$/i, '');
  return b.trim().toLowerCase();
}

// Build a name lookup for a folder. Later/better sources win: the delimited files are read
// first (some have names truncated to 23 chars), then .mpl, which holds full names.
function loadCatalog(dir, entries) {
  const cat = new Map();
  const put = (m) => {
    for (const [k, v] of m) {
      const prev = cat.get(k);
      // keep whichever has the longer (less truncated) name
      if (!prev || (v.title + v.artist).length >= (prev.title + prev.artist).length) cat.set(k, v);
    }
  };
  const files = entries.filter(e => e.isFile() && !e.name.startsWith('._')).map(e => e.name);
  for (const f of files) if (/\.(txt|cfg)$/i.test(f)) put(parseDelimited(path.join(dir, f)));
  for (const f of files) if (/\.mpl$/i.test(f)) put(parseMpl(path.join(dir, f)));
  return cat;
}

// "SF12312 Bruno Mars - Locked Out Of Heaven" / "05008 - Aaliyah - Are You That Somebody"
// "SF-1100020 - 10CC - I'm Mandy Fly Me" / "ZPCP2023-1-01 - Beyonce - Cuff It"
function nameFromFilename(base) {
  let s = base.replace(/_/g, ' ').replace(/\.(cdg|mcg)$/i, '');
  let code = '';
  // (?!\d): never split a disc code part-way through its digits
  const m = s.match(/^([A-Z]{2,5}[- ]?\d{3,8}(?:-\d{1,3}){0,2}|\d{3,8})(?!\d)\s*(?:-\s*)?(.*)$/);
  if (m && m[2] && /[a-z]/i.test(m[2])) { code = m[1]; s = m[2]; }
  const parts = s.split(/\s+-\s+/);
  if (parts.length >= 2) return { artist: clean(parts[0]), title: clean(parts.slice(1).join(' - ')), code };
  return { artist: '', title: clean(s), code };
}

// ---------- walk ----------

function tidyArtist(a) {
  a = clean(a.replace(/^"+|"+$/g, ''));
  a = a.replace(/^(1[1-9]|2\d) (?=[A-Za-z])/, ''); // stray track numbers: "13 Bieber, Justin"
  let m = a.match(/^(.*),\s*(The|A|Los|Les)$/i); // "Angels, The" -> "The Angels"
  if (m) return `${m[2]} ${m[1]}`;
  m = a.match(/^([A-Za-z'.-]+),\s*([A-Za-z'.-]+(?: [A-Za-z'.-]+)?)$/); // "Bieber, Justin" -> "Justin Bieber"
  if (m && !/^(feat|ft)\b/i.test(m[2])) return `${m[2]} ${m[1]}`;
  return a;
}

// Values from folder names, settings or request headers go into log lines. Replace line breaks and other
// control characters so a crafted value can't add fake lines to the log (CodeQL js/log-injection).
// Line breaks are removed rather than replaced, the form CodeQL recognises as a fix.
function logSafe(v) {
  return String(v).replace(/\n|\r/g, '').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ');
}

function scan(roots, log = () => {}) {
  const candidates = [];
  const folderSize = new Map();

  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    const catalog = loadCatalog(dir, entries);
    const groups = new Map();
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP_DIRS.test(e.name)) walk(full); continue; }
      if (!e.isFile()) continue;
      const ext = path.extname(e.name).toLowerCase();
      if (!AUDIO.has(ext) && !GRAPHICS.has(ext) && !STANDALONE.has(ext)) continue;
      const key = baseKey(e.name);
      if (!groups.has(key)) groups.set(key, { files: [] });
      groups.get(key).files.push({ name: e.name, ext });
    }
    let n = 0;
    for (const [key, g] of groups) {
      const audio = g.files.find(f => AUDIO.has(f.ext));
      const gfx = g.files.find(f => f.ext === '.cdg') || g.files.find(f => GRAPHICS.has(f.ext)); // prefer standard CDG over CAVS .mcg
      const other = g.files.find(f => STANDALONE.has(f.ext));
      if (!other && !(audio && gfx)) continue; // need a playable karaoke track
      if (other && !(audio && gfx) && other.ext === '.zip' && !catalog.has(key) && !/\s-\s/.test(other.name)) continue; // not a song zip
      const primary = audio && gfx ? gfx : other;
      const fromCat = catalog.get(key);
      const fromName = nameFromFilename(primary.name.replace(/\.[^.]+$/, ''));
      const named = !!(fromCat?.title || fromCat?.artist || fromName.artist);
      let size = 0;
      try { size = fs.statSync(path.join(dir, (audio || primary).name)).size; } catch {}
      candidates.push({
        key, size, named, dir,
        song: {
          id: '',
          title: clean((fromCat?.title || fromName.title || key).replace(/^"+|"+$/g, '')),
          artist: tidyArtist(fromCat?.artist || fromName.artist),
          disc: fromName.code || (/^\d+$/.test(key) ? key : ''),
          format: audio && gfx ? (gfx.ext === '.mcg' ? 'MP3+MCG' : 'MP3+CDG') : other.ext.slice(1).toUpperCase(),
          folder: dir,
          file: path.join(dir, primary.name),
          audio: audio ? path.join(dir, audio.name) : null,
        },
      });
      n++;
    }
    folderSize.set(dir, n);
    if (groups.size) log(`  ${logSafe(dir)}: ${n} tracks, ${catalog.size} catalog names`);
  };
  for (const r of roots) walk(r);

  // Prefer copies from the biggest (most complete) folder, and named copies over unnamed ones.
  candidates.sort((a, b) => (b.named - a.named) || (folderSize.get(b.dir) - folderSize.get(a.dir)));
  const byFile = new Map(), byName = new Map();
  const songs = [];
  let dupes = 0;
  for (const c of candidates) {
    const fk = c.key + '|' + c.size; // identical file copied into two folders
    const nk = (c.song.title + '|' + c.song.artist).toLowerCase().replace(/[^a-z0-9|]/g, '');
    const prev = byFile.get(fk) || byName.get(nk);
    if (prev) {
      dupes++; prev.copies = (prev.copies || 1) + 1;
      byFile.set(fk, prev); // so a nameless copy of this same file elsewhere is also dropped
      continue;
    }
    byFile.set(fk, c.song); byName.set(nk, c.song);
    songs.push(c.song);
  }
  const sortKey = s => (s.artist || s.title).replace(/^the\s+/i, '');
  songs.sort((a, b) => sortKey(a).localeCompare(sortKey(b), 'en', { sensitivity: 'base' })
    || a.title.localeCompare(b.title, 'en', { sensitivity: 'base' }));
  songs.forEach((s, i) => { s.id = String(i + 1); });
  return { version: VERSION, songs, dupes, scannedAt: new Date().toISOString(), roots };
}

module.exports = { VERSION, scan, parseMpl, parseDelimited, nameFromFilename, logSafe };

if (require.main === module) {
  const roots = process.argv.slice(2);
  const r = scan(roots.length ? roots : ['/Volumes/Orico 256GB'], console.log);
  console.log(`${r.songs.length} songs (${r.dupes} duplicates hidden)`);
}
