/* Offline release checks for the public FLAC/film catalog. No network or local masters required. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
const sandbox = {window: {}, atob};
for (const name of ['recordings.js', 'album-analysis.js']) {
  vm.runInNewContext(read(name), sandbox, {filename: name, timeout: 5000});
}
const {INTEON_ALBUM: songs, INTEON_FOOTAGE: credits, DJ_ANALYSIS: analysis} = sandbox.window;
const single = songs.find(t => t.title === 'Никто не выходил' && t.artist === 'Матт');

test('The Russian single plays second with its label master and artwork', () => {
  assert.ok(single && single.number === 2);
  assert.equal(songs[1], single);
  assert.equal(songs.filter(t => t.title === single.title).length, 1);
  assert.equal(single.audio, 'media/chernovik/116-6bfaac8ab1359419.flac');
  assert.equal(single.poster, 'media/chernovik/116-poster-f2b0c1016d1e8789.jpg');
  assert.equal(analysis[single.audio].sourceHash, '6bfaac8ab1359419843a255caa241b05e65b34f37cd56fefc82cc1a99c30d575');
});

test('Each public player entry has unique, immutable masters and correctly paired video', () => {
  assert.ok(songs.length);
  const keys = new Set();
  for (const [i, t] of songs.entries()) {
    assert.equal(t.number, i+1);
    assert.ok(t.title.trim() && t.duration>0 && Number.isFinite(t.lufs));
    const stem = t.audio.match(/^media\/chernovik\/(\d{3})-[a-f0-9]{16}\.flac$/)?.[1];
    assert.ok(stem && !keys.has(stem), t.title);
    keys.add(stem);
    for(const [field, suffix] of Object.entries({poster:'poster',video:'art',cinema:'cine',ai:'ai'})) {
      if((field==='cinema'||field==='ai'||(field==='video' && t===single)) && !t[field])continue;
      const ext=field==='poster'?'jpg':'mp4';
      assert.match(t[field],new RegExp('^media/chernovik/'+stem+'-'+suffix+'-[a-f0-9]{16}\\.'+ext+'$'));
    }
    const a=analysis[t.audio];
    assert.ok(a && Math.abs(a.duration-t.duration)<.01, t.title);
    assert.ok(a.peaks.length>500 && a.peaks.length===a.bass.length, t.title);
  }
  assert.equal(Object.keys(analysis).length,songs.length);
});
test('Every live-action sequence has attribution and HTTPS source links', () => {
  for(const t of songs.filter(s=>s.cinema)) {
    assert.ok(t.credits?.length, t.title);
    for(const id of t.credits){
      const c=credits[id];
      assert.ok(c?.title && c.author);
      for(const field of ['source','license'])assert.equal(new URL(c[field]).protocol,'https:');
      assert.ok(!c.file);
    }
    assert.equal(t.vidsplay,t.credits.some(i=>credits[i].source.includes('vidsplay.com')));
  }
});
test('Chat, FLAC player and mixer share the homepage. The street loads on demand', () => {
  const page=read('index.html'), radio=read('radio.js'), publish=read('deploy-site.ps1');
  for (const id of ['ask','prompt','audio','mixer','outside','street']) {
    assert.ok(page.includes('id="'+id+'"'), id);
  }
  assert.doesNotMatch(page,/src="(?:dj-studio|yard-desktop|album|album-analysis)\.js|src="yard\//);
  assert.match(radio, /window\.openBooth\(/);
  assert.match(radio, /album-analysis\.js/);
  assert.match(read('conversation.js'), /yard\/index\.html\?street=1/);
  assert.match(read('yard/index.html'), /href="\.\.\/"/);
  const assets = ['conversation.css','conversation.js','booth.css','booth.js','radio.js',
                  'recordings.js','signal-orb.js','brain.js','local-model.js'];
  for (const name of assets) assert.ok(page.includes('"'+name+'"'), name);
  for (const dependency of ['recordings.js','booth.js']) {
    assert.ok(page.indexOf(dependency)<page.indexOf('radio.js'), dependency);
  }
  const legacy=read('courtyard.html');
  assert.match(legacy,/src="secret-fern\.js/);
  assert.match(legacy,/src="eight-screens\.js/);
  assert.ok(publish.includes('"courtyard.html"'));
  for (const name of [...assets,'secret-fern.js','eight-screens.js','album-analysis.js']) {
    assert.ok(publish.includes('"--include", "'+name+'"'),name);
  }
});

test('The chat and street are Russian. The original album and legacy players stay English', () => {
  for (const file of ['index.html','yard/index.html']) {
    assert.match(read(file), /<html lang="ru"/);
  }
  for (const song of songs) {
    if (song !== single) assert.doesNotMatch(song.artist + song.title, /[А-Яа-яЁё]/u);
  }
  for (const file of ['album.js','eight-screens.js','eight-live.js','secret-fern.js']) {
    assert.doesNotMatch(read(file), /[А-Яа-яЁё]/u, file);
  }
  for (const file of ['courtyard.html','listening-room.html']) {
    const source=read(file);
    assert.match(source, /<html lang="en"/);
    assert.ok(source.includes('playlist-data.js'));
    assert.ok(source.indexOf('en-yard.js')>source.indexOf('playlist-data.js'));
    assert.ok(source.indexOf('en-yard.js')<source.indexOf('opening-track.js'));
  }
  assert.ok(read('deploy-site.ps1').includes('"--include", "en-yard.js"'));
});

test('Withdrawn recordings stay out of the public album and DJ analysis', () => {
  const excluded = new Set(["eagle", "psychedelic", "acid rain", "mscl", "ktmn", "sgodheew", "szany", "szny", "sptb_2"]);
  for (const t of songs) {
    assert.ok(!excluded.has(t.title.trim().toLowerCase()), t.title);
    assert.doesNotMatch(t.audio, /\/(?:010|012|018|028|035|039|069|115)-/);
  }
});

test('The approved first catalog entry, weather title and cover calibration survive a rebuild', () => {
  assert.equal(songs[0].title, 'newmelody_6');
  assert.equal(songs.find(t => t.audio.includes('/058-'))?.title, 'Before the Rain');
  for(const t of songs){
    const [floor, knee, peak] = t.tone;
    assert.ok(0 < floor && floor < knee && knee < peak && peak < 256, t.title);
  }
  assert.equal(new Set(songs.map(t => t.poster)).size, songs.length);
});
