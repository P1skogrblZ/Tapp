// Local iCalendar export. Only the supplied dates, time and reminder leave Tapp.
(function () {
  'use strict';
  var title = 'Тренировка · Tapp';

  // RFC 5545 §3.1: count UTF-8 bytes, including the continuation space.
  function fold(line) {
    var bytes = 0, result = '';
    for (var ch of line) {
      var code = ch.codePointAt(0);
      var size = code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
      if (bytes + size > 75) {
        result += '\r\n ';
        bytes = 1;
      }
      result += ch;
      bytes += size;
    }
    return result;
  }

  function compact(date) {
    return date.toISOString().slice(0, 19).replace(/[-:]/g, '');
  }

  function build(dates, time, minutesBefore, now) {
    if (!Array.isArray(dates) || !dates.length) throw new RangeError('Выбери дни тренировок.');
    if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new RangeError('Укажи время тренировки в формате ЧЧ:ММ.');
    }
    if (![null, 0, 10, 30, 60].includes(minutesBefore)) throw new RangeError('Проверь время напоминания.');
    try { now = now === undefined ? new Date() : new Date(Date.prototype.getTime.call(now)); }
    catch { throw new RangeError('Проверь дату создания календаря.'); }
    if (!Number.isFinite(now.getTime()) || now.getUTCFullYear() < 1 || now.getUTCFullYear() > 9999) {
      throw new RangeError('Проверь дату создания календаря.');
    }

    var stamp = 'DTSTAMP:' + compact(now) + 'Z';
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tapp//Workout Calendar//RU', 'CALSCALE:GREGORIAN'];
    var days = new Set();
    for (var day of dates) {
      if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) || day.startsWith('0000')) {
        throw new RangeError('Проверь дату тренировки.');
      }
      days.add(day);
    }

    Array.from(days).sort().forEach(function (day) {
      // UTC is only for calendar arithmetic. Floating times have no Z or TZID.
      var start = new Date(day + 'T' + time + ':00Z');
      if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== day) {
        throw new RangeError('Проверь дату тренировки.');
      }
      var end = new Date(start.getTime() + 3600000);
      if (end.getUTCFullYear() > 9999) throw new RangeError('Проверь дату окончания тренировки.');
      lines.push('BEGIN:VEVENT', 'UID:workout-' + day + '@tapp.invalid', stamp,
        'DTSTART:' + compact(start), 'DTEND:' + compact(end), 'SUMMARY:' + title);
      if (minutesBefore !== null) {
        var offset = minutesBefore === 0 ? 'PT0M' : '-PT' + minutesBefore + 'M';
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + offset, 'DESCRIPTION:' + title, 'END:VALARM');
      }
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }

  var api = {build:build};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.TappWorkoutCalendar = api;
})();
