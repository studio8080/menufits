const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');

const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const ja = read('index.html');
const en = read('en/index.html');
const history = read('releases.html');
const first = history.match(/<h2 class="date" id="([^"]+)"><time datetime="([^"]+)">/);
const notice = ja.match(/<section class="latest-update"[^>]*>[\s\S]*?<\/section>/)[0];
const english = en.match(/<details class="latest-update"[\s\S]*?<\/details>/)[0];

test('both homes point to the newest release, including multiple releases in a day', () => {
  const [, id, date] = first;
  assert.ok(notice.includes('data-release-id="' + id + '"'));
  for (const summary of [notice, english]) {
    assert.ok(summary.includes('releases.html#' + id + '"'));
    assert.ok(summary.includes('<time datetime="' + date + '"'));
  }
  const englishTitle = english.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.ok(ja.includes("summary.querySelector('strong').textContent = '" + englishTitle + "'"));
});

test('narrow layouts retain separate links to updates, not optional navigation items', () => {
  assert.match(ja, /<nav class="lphnav"[^>]*>\s*<a class="updates-nav" href="releases.html">更新情報<\/a>/);
  assert.match(en, /<nav class="phnav"[^>]*>\s*<a class="updates-nav" href="#latest-update">What's new<\/a>/);
  assert.match(english, /<summary id="latest-update">/);
  assert.match(ja, /<\/section>\s*<a class="release-brief" href="releases.html">/);
});
