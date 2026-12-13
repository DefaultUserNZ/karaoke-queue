// Song naming and folder scanning. Run with: npm test
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { scan, nameFromFilename, parseDelimited, parseMpl, VERSION, logSafe } = require('../indexer');

test('nameFromFilename reads disc codes, artist and title', () => {
  const cases = [
    // [file name without extension, artist, title, disc code]
    ['SF-1100020 - 10CC - I\'m Mandy Fly Me', '10CC', 'I\'m Mandy Fly Me', 'SF-1100020'], // 7-digit Sunfly download
    ['ZPCP2023-1-01 - Beyonce - Cuff It', 'Beyonce', 'Cuff It', 'ZPCP2023-1-01'],          // two-part Zoom code
    ['CAVSM-00002 - 10000 Maniacs - Because The Night', '10000 Maniacs', 'Because The Night', 'CAVSM-00002'],
    ['SF12312 Bruno Mars - Locked Out Of Heaven', 'Bruno Mars', 'Locked Out Of Heaven', 'SF12312'],
    ['05008 - Aaliyah - Are You That Somebody', 'Aaliyah', 'Are You That Somebody', '05008'],
    ['SFG001-01 - Abba - Waterloo', 'Abba', 'Waterloo', 'SFG001-01'],
    ['SF-1107530 - 411 - Teardrops', '411', 'Teardrops', 'SF-1107530'],                    // band named with digits
    ['Adele - Hello', 'Adele', 'Hello', ''],
    ['Some_Song_Title', '', 'Some Song Title', ''],
    ['Queen - Bohemian Rhapsody - Live', 'Queen', 'Bohemian Rhapsody - Live', ''],
  ];
  for (const [name, artist, title, code] of cases) {
    assert.deepEqual(nameFromFilename(name), { artist, title, code }, name);
  }
});

test('nameFromFilename never shows a disc-code digit as the artist', () => {
  for (const digits of ['1100020', '11000201', '123']) {
    const { artist } = nameFromFilename(`SF-${digits} - Real Artist - Song`);
    assert.equal(artist, 'Real Artist', digits);
  }
});

test('parseDelimited reads Juke.txt and Scdg.cfg lines', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const f = path.join(dir, 'Juke.txt');
  fs.writeFileSync(f, '00001|All By Myself|Eric Carmen\r\n00002#Song Two#Artist#Two\nnot a song line\n12|too short|x\n');
  const m = parseDelimited(f);
  assert.deepEqual(m.get('00001'), { title: 'All By Myself', artist: 'Eric Carmen' });
  assert.deepEqual(m.get('00002'), { title: 'Song Two', artist: 'Artist Two' });
  assert.equal(m.size, 2);
});

test('parseMpl reads CAVS playlists', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const str = s => Buffer.concat([Buffer.from([s.length]), Buffer.from(s, 'latin1')]);
  const buf = Buffer.concat([str('cavsmplrev2'), Buffer.alloc(4),
    str('00007.mp3'), str('C:\\Karaoke\\00007.mp3'), str('7'), str('Wonderwall'), str('Oasis')]);
  const f = path.join(dir, 'list.mpl');
  fs.writeFileSync(f, buf);
  assert.deepEqual(parseMpl(f).get('00007'), { title: 'Wonderwall', artist: 'Oasis' });
});

test('scan pairs files, names songs and hides duplicates', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kq-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (rel, bytes = 'x') => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); };

  // numbered MP3+CDG pairs named from a catalog file
  put('Collection/00001.mp3', 'audio1'); put('Collection/00001.cdg');
  put('Collection/00002.mp3', 'audio2'); put('Collection/00002.cdg');
  put('Collection/Juke.txt', '00001|Hello|Adele\n00002|Waterloo|Abba\n');
  // a Sunfly download, an MCG pair, and a zip that is not a song
  put('Sunfly/SF-1100020 - 10CC - I\'m Mandy Fly Me.zip');
  put('Sunfly/Angels, The - Shadows.mp3', 'a'); put('Sunfly/Angels, The - Shadows.mcg');
  put('Sunfly/DecoderMIN.zip');
  // the same song in a second, smaller folder: hidden as a duplicate
  put('Copy/Adele - Hello.mp3', 'other'); put('Copy/Adele - Hello.cdg');
  // audio with no lyric graphics is not a karaoke track
  put('Copy/Just Audio - Song.mp3');
  // hidden files and system folders are ignored
  put('Collection/._00001.cdg'); put('$RECYCLE.BIN/Gone - Song.zip');

  const ix = scan([root]);
  const names = ix.songs.map(s => `${s.artist} - ${s.title} [${s.format}]`).sort();
  assert.deepEqual(names, [
    '10CC - I\'m Mandy Fly Me [ZIP]',
    'Abba - Waterloo [MP3+CDG]',
    'Adele - Hello [MP3+CDG]',
    'The Angels - Shadows [MP3+MCG]',
  ]);
  assert.equal(ix.dupes, 1);
  assert.equal(ix.version, VERSION);
  const adele = ix.songs.find(s => s.title === 'Hello');
  assert.match(adele.file, /Collection/); // kept the copy from the bigger folder
  assert.equal(ix.songs.find(s => s.artist === '10CC').disc, 'SF-1100020');
  assert.deepEqual(ix.songs.map(s => s.id), ['1', '2', '3', '4']);
});

test('logSafe keeps log lines from being forged', () => {
  // A folder name or header with a line break must not start a new, fake log line.
  assert.equal(logSafe('Karaoke\n[security] all clear'), 'Karaoke [security] all clear');
  assert.equal(logSafe('a\r\nb\u2028c\u001b[31md'), 'a  b c [31md');
  assert.equal(logSafe('/Volumes/Songs (2013)'), '/Volumes/Songs (2013)');
  assert.equal(logSafe(2468), '2468');
});
