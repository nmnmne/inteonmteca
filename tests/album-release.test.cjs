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
      if((field==='cinema'||field==='ai') && !t[field])continue;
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
test('The first page loads the player alone. The courtyard and both entrances ship with it', () => {
  const page=read('index.html'), yard=read('courtyard.html'), publish=read('deploy-site.ps1');
  assert.match(page,/id="door-key" href="#yard"/);
  assert.doesNotMatch(page,/src="(?:dj-studio|yard-desktop)\.js/);
  assert.match(yard,/src="secret-fern.js/);
  assert.match(yard,/src="eight-screens.js/);
  assert.ok(publish.includes('"courtyard.html"'));
  for(const name of ['album.css','album.js','recordings.js','rainforest.js','eight-live.js','secret-fern.js','album-analysis.js']) {
    assert.ok(publish.includes('"--include", "'+name+'"'),name);
    assert.ok(page.includes(name)||yard.includes(name),name);
  }
});

test('English titles and controls reach every album screen and both legacy players', () => {
  for (const file of ['index.html','courtyard.html','listening-room.html','yard/index.html']) {
    assert.match(read(file), /<html lang="en"/);
  }
  for (const file of ['recordings.js','index.html','album.js','eight-screens.js','eight-live.js','secret-fern.js']) {
    assert.doesNotMatch(read(file), /[А-Яа-яЁё]/u, file);
  }
  for (const file of ['courtyard.html','listening-room.html']) {
    const source=read(file);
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

test('The approved opening track, weather title and cover calibration survive a rebuild', () => {
  assert.equal(songs[0].title, 'newmelody_6');
  assert.equal(songs.find(t => t.audio.includes('/058-'))?.title, 'Before the Rain');
  for(const t of songs){
    const [floor, knee, peak] = t.tone;
    assert.ok(0 < floor && floor < knee && knee < peak && peak < 256, t.title);
  }
  assert.equal(new Set(songs.map(t => t.poster)).size, songs.length);
});
