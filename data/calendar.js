// Calendar rules shared by the browser and the optional notification service.
(function () {
  'use strict';
  function validTime(t) {
    return typeof t==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  }
  function inQuiet(t,quiet) {
    if(!quiet) return false;
    var start=quiet[0], end=quiet[1];
    return start<end ? t>=start && t<end : t>=start || t<end;
  }
  function issue(o) {
    if(!o || !validTime(o.at) || (o.second!=null && !validTime(o.second))) return 'Выбери время напоминания.';
    if(o.second!=null && o.second<=o.at) return 'Второе напоминание должно быть позже первого.';
    if(!Array.isArray(o.days) || o.days.length!==7 || !o.days.every(function(d){return typeof d==='boolean';}) || !o.days.some(Boolean)) return 'Выбери хотя бы один день недели.';
    if(o.quiet!=null) {
      if(!Array.isArray(o.quiet) || o.quiet.length!==2 || !o.quiet.every(validTime) || o.quiet[0]===o.quiet[1]) return 'Укажи начало и конец тихих часов.';
      if(inQuiet(o.at,o.quiet) || (o.second && inQuiet(o.second,o.quiet))) return 'Напоминание попадает в тихие часы. Измени время.';
    }
    return '';
  }
  function schedule(data) {
    return {at:data.at,second:data.second??null,days:data.days===undefined?Array(7).fill(true):data.days,quiet:data.quiet??null};
  }
  function weekFacts(current,prior) {
    function valid(row) {
      return Array.isArray(row) && row.length>0 && row.length<=7 &&
        row.every(function(n){return Number.isSafeInteger(n) && n>=0 && n<=10000;});
    }
    if(!valid(current) || !valid(prior) || current.length!==prior.length) return null;
    function stats(a) {
      var total=a.reduce(function(n,k){return n+k;},0), days=a.filter(Boolean).length;
      return {total:total,days:days,average:days?Math.round(total*10/days)/10:0,peak:Math.max.apply(null,a)};
    }
    var now=stats(current), before=stats(prior);
    if(!now.days || !before.days) return null;
    var shifted=0,added=0,lost=0;
    current.forEach(function(n,i){
      if(n && !prior[i]) added+=n;
      else if(!n && prior[i]) lost+=prior[i];
      else shifted+=n-prior[i];
    });
    return {now:now,before:before,added:added,lost:lost,shifted:shifted};
  }
  function topics(f) {
    var a=f.now, b=f.before, choices=[];
    if(a.days!==b.days) choices.push('frequency');
    if(a.average!==b.average && (a.days>1 || b.days>1)) choices.push('density');
    if(f.added || f.lost) choices.push('distribution');
    if(f.shifted && (f.added || f.lost)) choices.push('shared');
    if(a.peak!==b.peak && (a.peak!==a.average || b.peak!==b.average)) choices.push('peak');
    return choices;
  }
  var api={topics:topics,schedule:schedule,validTime:validTime,inQuiet:inQuiet,issue:issue,weekFacts:weekFacts};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else window.TappCalendar=api;
})();
