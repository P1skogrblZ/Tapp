import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import calendar from '../data/workout-calendar.js';

const {build} = calendar;
const file = new URL('../data/workout-calendar.js', import.meta.url);
const source = readFileSync(file, 'utf8');
const now = new Date('2026-01-01T04:30:45.999+05:00');
const sample = ['2026-12-31'];
const title = 'Тренировка · Tapp';

function verifyLines(text) {
  assert.ok(text.endsWith('\r\n'));
  for (const line of text.slice(0, -2).split('\r\n')) {
    assert.ok(line.length > 0 && Buffer.byteLength(line) <= 75);
    assert.doesNotMatch(line, /[\r\n]/);
    assert.equal(Buffer.from(line).toString('utf8'), line);
  }
  return text.replace(/\r\n /g, '');
}

test('standalone browser export matches Node, with no diary fields or alarm', () => {
  const page = {window:{}};
  vm.runInNewContext(source, page);
  const text = page.window.TappWorkoutCalendar.build(sample, '23:30', null, now);
  assert.equal(text, build(sample, '23:30', null, now));
  assert.deepEqual(verifyLines(text).trimEnd().split('\r\n'), [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tapp//Workout Calendar//RU', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT', 'UID:workout-2026-12-31@tapp.invalid', 'DTSTAMP:20251231T233045Z',
    'DTSTART:20261231T233000', 'DTEND:20270101T003000', 'SUMMARY:' + title,
    'END:VEVENT', 'END:VCALENDAR'
  ]);
  assert.match(build(sample, '00:00', null), /DTSTAMP:\d{8}T\d{6}Z\r\n/);
});

test('one sorted event per date, stable IDs on changing time, reminders and creation date', () => {
  const days = Object.freeze(['2028-02-29', '2028-02-28', '2028-02-29']);
  const before = build(days, '23:59', 60, now);
  const after = build(['2028-02-28','2028-02-29'], '08:00', null, new Date(0));
  const ids = text => text.match(/^UID:.+$/gm);
  assert.deepEqual(ids(before), ids(after));
  assert.equal(new Set(ids(before)).size, 2);
  assert.equal(before.match(/BEGIN:VEVENT/g).length, 2);
  assert.equal(before.match(/END:VEVENT/g).length, 2);
  assert.equal(before.match(/BEGIN:VALARM/g).length, 2);
  assert.deepEqual(before.match(/^DTEND:.+$/gm), ['DTEND:20280229T005900','DTEND:20280301T005900']);
});

test('alarm is relative to each local start, including midnight', () => {
  for (const [minutes, offset] of [[0,'PT0M'],[10,'-PT10M'],[30,'-PT30M'],[60,'-PT60M']]) {
    const text = verifyLines(build(sample, '00:00', minutes, now));
    assert.ok(text.includes(['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + offset, 'DESCRIPTION:' + title,
      'END:VALARM', 'END:VEVENT'].join('\r\n')));
  }
});

test('floating start and end are independent of exporting device timezone', () => {
  const days = ['2026-03-08','2026-11-01'];
  const expected = build(days,'01:45',10,now);
  const code = 'import c from ' + JSON.stringify(file.href) + ';process.stdout.write(c.build(' +
    JSON.stringify(days) + ",'01:45',10,new Date(" + now.getTime() + ")))";
  for (const TZ of ['America/New_York','Asia/Kathmandu']) {
    const child = spawnSync(process.execPath,['--input-type=module','-e',code],
      {encoding:'utf8', env:{...process.env,TZ}});
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stdout, expected);
  }
  assert.doesNotMatch(expected, /TZID|DT(?:START|END):.*Z/);
});

test('long UTF-8 titles fold at 75 bytes without splitting characters', () => {
  // Current title is deliberately short. Simulate a longer translation in memory.
  const translation = 'День 🏋️ '.repeat(24);
  const page = {window:{}};
  vm.runInNewContext(source.replace(title, translation), page);
  const text = page.window.TappWorkoutCalendar.build(sample,'12:00',30,now);
  assert.ok(text.includes('\r\n '));
  assert.equal(verifyLines(text), build(sample,'12:00',30,now).replaceAll(title,translation));
});

test('bad dates, times, alarm offsets and line injection are rejected', () => {
  for (const dates of [null, [], Array(2), sample[0], [1], ['0000-01-01'], ['2026-02-29'], ['2026-02-30'],
    ['2027-13-01'], ['2027-11-31'], ['2026-2-01'], ['2026-12-31\r\nDESCRIPTION:bad'], [...sample, 'bad']]) {
    assert.throws(() => build(dates,'10:00',0,now), RangeError);
  }
  assert.throws(() => build(['9999-12-31'],'23:00',0,now), RangeError);
  for (const time of [null, 1234,'8:30','24:00','12:60','10:00\nUID:x']) {
    assert.throws(() => build(sample,time,0,now), RangeError);
  }
  for (const alarm of [undefined, '10', false, -10, 15, 120, NaN]) {
    assert.throws(() => build(sample,'12:00',alarm,now), RangeError);
  }
  for (const stamp of [null, 0, now.toISOString(), new Date(NaN)]) {
    assert.throws(() => build(sample,'12:00',null,stamp), RangeError);
  }
});
