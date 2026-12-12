// Run: npx tsx --test src/lib/newsboard/sameStory.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSameStory, dropSameStories } from './sameStory';

// Real pairs from the board (2026-11/12), all the same story.
const SAME: Array<[string, string]> = [
  ['„Bibliothek trifft Nachbarschaft“ - Neuköllner Stadtbibliotheken in Britz und Rudow erweitern Engagement- und Beteiligungsmöglichkeiten', '„Bibliothek trifft Nachbarschaft“: Neuköllner Stadtbibliotheken in Britz und Rudow erweitern Engagement- und Beteiligungsmöglichkeiten'],
  ['Baustart zur Umgestaltung Mittelstreifen Schillerpromenade', 'Baustart für die Umgestaltung der Schillerpromenade und des Herrfurthplatzes'],
  ['Tödlicher Unfall: Kind wird in Berlin von Bus überfahren und stirbt', 'Tödlicher Unfall: Achtjährige wird in Berlin von Bus überfahren und stirbt'],
  ['Berlin nach den Wahlen | Berlin: Emde muss Linksfraktion verlassen', 'Abstimmung in der Linksfraktion | Berlin: Emde muss Linksfraktion verlassen'],
  ['Kriminalität: Zwei Männer nach Schüssen auf Lokal in Berlin in U-Haft', 'Berlin-Neukölln: Zwei Männer nach Schüssen auf besuchtes Lokal in Berlin in U-Haft'],
  ['Eröffnung der neuen Sonderausstellung „Alle Räder stehen still …“ im Schloss Britz', '„Alle Räder stehen still…“: Sonderausstellung im Schloss Britz zum Wandel der Arbeit'],
];
// Different stories that share a topic or a few words.
const DIFFERENT: Array<[string, string]> = [
  ['Nach Schießereien in Berlin: Ermittler schlagen am Donnerstag mehrfach zu', 'Kriminalität: Zwei Männer nach Schüssen auf Lokal in Berlin in U-Haft'],
  ['Estrel Tower in Neukölln: Was auf der Dachterrasse 2027 geplant ist', 'Estrel Tower von innen: HYROX-Training und Bäume aus Malaysia'],
  ['Böller-Verletzungen in Berlin: „Ab Mitternacht müssen wir triagieren“', 'Kein Böllerverbot an Silvester in Berlin: Die Stadt kapituliert vor Kugelbomben'],
  ['Rixdorf leuchtet 2026', 'Neukölln sagt Danke – für Ehrenamt und Engagement'],
  ['Weihnachtsmarkt', 'Weihnachtsmarkt'.toUpperCase() + ' am Richardplatz'],
];

test('the same story under two headlines is recognised', () => {
  for (const [a, b] of SAME) assert.equal(isSameStory(a, b), true, `${a} / ${b}`);
});

test('different stories on a shared topic are kept apart', () => {
  for (const [a, b] of DIFFERENT) assert.equal(isSameStory(a, b), false, `${a} / ${b}`);
});

test('titles that differ only in punctuation, quotes or case are the same; short titles need an exact match', () => {
  assert.equal(isSameStory('“Einmal X-Mas und zurück”', '„einmal x-mas und zurück”'), true);
  assert.equal(isSameStory('Rixdorf leuchtet 2026', 'Rixdorf leuchtet 2027'), false);
  assert.equal(isSameStory('', ''), false);
});

test('dropSameStories keeps the first of each story and drops what is already on the board', () => {
  const items = [
    { t: 'Tödlicher Unfall: Kind wird in Berlin von Bus überfahren und stirbt' },
    { t: 'Estrel Tower in Neukölln: Was auf der Dachterrasse 2027 geplant ist' },
    { t: 'Tödlicher Unfall: Achtjährige wird in Berlin von Bus überfahren und stirbt' },
    { t: 'Baustart für die Umgestaltung der Schillerpromenade und des Herrfurthplatzes' },
  ];
  const out = dropSameStories(items, (x) => x.t, ['Baustart zur Umgestaltung Mittelstreifen Schillerpromenade']);
  assert.deepEqual(out.kept.map((x) => x.t), [items[0].t, items[1].t]);
  assert.equal(out.dropped, 2);
});

test('dropSameStories without anything to compare keeps all', () => {
  const out = dropSameStories([{ t: 'a b c' }, { t: 'd e f' }], (x) => x.t);
  assert.equal(out.kept.length, 2);
  assert.equal(out.dropped, 0);
});

test('two titles that open with the same quoted name of three or more words are the same story', () => {
  assert.equal(isSameStory('“Einmal X-Mas und zurück”: Weihnachtskonzert in der Helene-Nathan-Bibliothek', '„Einmal X-mas und zurück” - Weihnachtskonzert der studienvorbereitenden Ausbildung Musical der Musikschule Neukölln'), true);
  // a short quoted name is not enough on its own
  assert.equal(isSameStory('„Municipal Moments“ im Rathaus', '„Municipal Moments“: ganz andere Sache in Rudow'), false);
  // the quote must OPEN the title
  assert.equal(isSameStory('Lesung: „Zwischen Wort und Klang“ in Neukölln', 'Konzertkritik zu „Zwischen Wort und Klang“ von gestern'), false);
});

test('a joined word and its hyphenated or split spelling count as one word, and so do two forms of a word', () => {
  // 2026-12-12: both were saved in one run („Drogentaxis" / „Drogen-Taxis", „Berliner" / „Berlin")
  assert.equal(isSameStory('Berliner Polizei: Zehn Festnahmen bei Schlag gegen Drogentaxis', 'Razzia gegen Drogen-Taxis in Berlin: zehn Festnahmen'), true);
  // a soft hyphen inside a word is no word break
  assert.equal(isSameStory('Parteitag: Berliner Linke stimmt für Koalitionsverhandlungen mit SPD und Grünen', 'Auf Parteitag in Berlin: Linke beschließt Koalitions­verhandlungen mit Grünen und SPD'), true);
  // two word forms alone do not make two stories one
  assert.equal(isSameStory('Wetter: Regenreiche Tage in Berlin und Brandenburg - Glätte möglich', 'Wetter: Frost und Glätte in Berlin und Brandenburg'), false);
  assert.equal(isSameStory('Parteitag der Berliner Linken: Elif Eralp gibt sich kämpferisch', 'Tödlicher Unfall in Berlin: Kind stürzt mit Rad und wird von BVG-Bus überrollt'), false);
});
