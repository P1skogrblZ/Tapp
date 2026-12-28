// Optional, single-tenant backend. Serve behind HTTPS with access control.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';
import calendar from '../data/calendar.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const topics=['today','next','week','last','records','food','muscles','motivate','unknown'];
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.woff2':'font/woff2'};
const hosts=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','wns2-pn1p.notify.windows.com']);
export function validSubscription(sub) {
  try {
    const url=new URL(sub.endpoint);
    return url.protocol==='https:' && hosts.has(url.hostname) && !url.port && !url.username && !url.password &&
      url.pathname.length>5 && url.href===sub.endpoint && !url.hash &&
      ['p256dh','auth'].every((k,i)=>typeof sub.keys[k]==='string' && /^[a-zA-Z0-9_-]+$/.test(sub.keys[k]) && Buffer.from(sub.keys[k],'base64url').length===[65,16][i]);
  } catch {return false;}
}
export function localMinute(time,zone) {
  const values=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(time).map(x=>[x.type,x.value]));
  return [values.year+'-'+values.month+'-'+values.day,values.hour+':'+values.minute];
}
export function makeService(env, send=webpush.sendNotification.bind(webpush), recognize=null) {
  const origin=new URL(env.TAPP_ORIGIN||'http://127.0.0.1:8787').origin;
  const push=!!(env.PUSH_PUBLIC && env.PUSH_PRIVATE && env.PUSH_CONTACT);
  const ai=!!(env.CHAT_URL && env.CHAT_MODEL);
  const cfg={ai,publicKey:push?env.PUSH_PUBLIC:''};
  if(recognize)cfg.semantic=true;
  const db=new DatabaseSync(push?(env.TAPP_DB||fileURLToPath(new URL('reminders.sqlite',import.meta.url))):':memory:');
  db.exec('CREATE TABLE IF NOT EXISTS reminders(endpoint TEXT PRIMARY KEY, subscription TEXT, zone TEXT, at TEXT, sent TEXT)');
  // Preserve subscriptions from the single-reminder schema.
  const columns=db.prepare('PRAGMA table_info(reminders)').all().map(row=>row.name);
  for(const name of ['schedule','sent2','skip']){
    if(!columns.includes(name)) db.exec('ALTER TABLE reminders ADD COLUMN '+name+' TEXT');
  }
  const drop=db.prepare('DELETE FROM reminders WHERE endpoint=?');
  const expire=db.prepare('DELETE FROM reminders WHERE endpoint=? AND subscription=?');
  const save=db.prepare(`INSERT INTO reminders(endpoint,subscription,zone,at,schedule) VALUES(?,?,?,?,?)
    ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription,zone=excluded.zone,at=excluded.at,schedule=excluded.schedule`);
  const pinged=new Map();
  function deliver(sub,message) {
    return send(sub,message,{TTL:0,timeout:10000,vapidDetails:{
      subject:env.PUSH_CONTACT,publicKey:env.PUSH_PUBLIC,privateKey:env.PUSH_PRIVATE
    }});
  }
  async function tick(now=new Date()){
    if(!push)return;
    for(const row of db.prepare('SELECT * FROM reminders').all()){
      const [date,minute]=localMinute(now,row.zone);
      const schedule=row.schedule?JSON.parse(row.schedule):calendar.schedule(row);
      const weekday=(new Date(date+'T00:00:00Z').getUTCDay()+6)%7;
      if(row.skip===date || !schedule.days[weekday] || calendar.inQuiet(minute,schedule.quiet)) continue;
      const slot=minute===schedule.at?'sent':minute===schedule.second?'sent2':null;
      if(!slot || row[slot]===date) continue;
      const claim=db.prepare('UPDATE reminders SET '+slot+'=? WHERE endpoint=? AND '+slot+' IS NOT ? AND skip IS NOT ? AND schedule IS ? AND zone IS ? AND subscription IS ?');
      if(!claim.run(date,row.endpoint,date,date,row.schedule,row.zone,row.subscription).changes)continue;
      try {
        await deliver(JSON.parse(row.subscription),'diary');
      } catch(e) {if([404,410].includes(e.statusCode))expire.run(row.endpoint,row.subscription);else console.warn('Reminder not delivered',e.statusCode||'network');}
    }
  }
  async function complete(instructions,input,maxTokens) {
    const api=new URL(env.CHAT_URL);
    if(api.protocol!=='https:' && !['127.0.0.1','localhost','[::1]'].includes(api.hostname))throw Error('Use HTTPS');
    const r=await fetch(api,{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
      headers:{'Content-Type':'application/json',...(env.CHAT_TOKEN?{Authorization:'Bearer '+env.CHAT_TOKEN}:{})},
      body:JSON.stringify({model:env.CHAT_MODEL,stream:false,temperature:0,max_tokens:maxTokens,messages:[
        {role:'system',content:instructions},{role:'user',content:input}]})});
    if(!r.ok)throw Error('Provider unavailable');
    return (await r.json()).choices?.[0]?.message?.content?.trim();
  }
  async function classify(text) {
    const label=await complete('Classify a Russian diary question. Output one English label. today = training today, next = next workout, week = weekly training summary, last = previous workout, records = records, food = food diary, muscles = workload map, motivate = encouragement, unknown = anything else including medical advice.',text,16);
    return topics.includes(label)?label:'unknown';
  }
  let requests=0,since=Date.now();
  const server=createServer(async(req,res)=>{
    const reply=(status,data={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    try {
      const path=new URL(req.url,origin).pathname;
      if(path.startsWith('/api/spirit/')){
        if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return reply(403);
        if(Date.now()-since>60000){since=Date.now();requests=0;}
        if(++requests>40)return reply(429);
        let raw='';
        for await(const part of req.setEncoding('utf8')){raw+=part;if(raw.length>4096)return reply(413);}
        let body;
        try{body=JSON.parse(raw);}catch{return reply(400);}
        if(path==='/api/spirit/ask' && (ai||recognize)){
          if(!body || typeof body.text!=='string'||!body.text.trim()||body.text.length>160)return reply(400);
          if(recognize)return reply(200,await recognize(body.text));
          return reply(200,{intent:await classify(body.text)});
        }
        if(path==='/api/spirit/week' && ai) {
          const facts=calendar.weekFacts(body?.current,body?.prior);
          if(!facts) return reply(400);
          // The model can select emphasis only. No unverified text reaches the UI.
          const choices=calendar.topics(facts);
          if(choices.length<2)return reply(200,{focus:null});
          const label=await complete('Select the most informative weekly workout comparison. Respond with exactly one of these keys: '+choices.join(', ')+'. Definitions: frequency = number of days changed, density = change in mean sets per session, distribution = sets on newly active days (added) or absent days (lost), shared = net change on matching weekdays (shifted), peak = largest session changed. Prefer the explanation accounting for most of the difference. Equal totals can hide changes in distribution.',JSON.stringify(facts),16);
          return reply(200,{focus:choices.includes(label)?label:null});
        }
        if(!push||path!=='/api/spirit/reminder')return reply(404);
        if(!validSubscription(body?.sub))return reply(400);
        const {sub,zone,at}=body;
        if(body.action==='test'){
          if(typeof body.id!=='string'|| !/^[a-f0-9-]{36}$/.test(body.id))return reply(400);
          const row=db.prepare('SELECT subscription FROM reminders WHERE endpoint=?').get(sub.endpoint);
          const saved=row && JSON.parse(row.subscription);
          if(!saved || saved.keys.auth!==sub.keys.auth || saved.keys.p256dh!==sub.keys.p256dh)
            return reply(200,{test:'missing'});
          const now=Date.now();
          for(const [key,until] of pinged) if(until<=now)pinged.delete(key);
          if(pinged.has(sub.endpoint))return reply(200,{test:'wait'});
          pinged.set(sub.endpoint,now+60000);
          try {
            await deliver(saved,'test:'+body.id);
            return reply(200,{test:'sent'});
          } catch(e) {
            if(![404,410].includes(e.statusCode))throw e;
            expire.run(sub.endpoint,row.subscription);
            return reply(200,{test:'expired'});
          }
        }
        if(body.action && body.action!=='skip')return reply(400);
        if(at===null){drop.run(sub.endpoint);return reply(200);}
        if(body.action==='skip'){
          const row=db.prepare('SELECT zone FROM reminders WHERE endpoint=?').get(sub.endpoint);
          if(!row)return reply(404);
          const [date]=localMinute(new Date(),row.zone);
          db.prepare('UPDATE reminders SET skip=? WHERE endpoint=?').run(date,sub.endpoint);
          return reply(200,{skip:date});
        }
        const rule=calendar.schedule(body);
        if(typeof zone!=='string'||calendar.issue(rule))return reply(400);
        try{localMinute(new Date(),zone);}catch{return reply(400);}
        save.run(sub.endpoint,JSON.stringify({endpoint:sub.endpoint,keys:sub.keys}),zone,at,JSON.stringify(rule));
        return reply(200);
      }
      const f=path==='/'?'index.html':path.slice(1);
      if(req.method!=='GET'||(!['index.html','manifest.webmanifest','drive-sync.js','sw.js','favicon.svg'].includes(f)&&! /^(assets|icons|data)\/[a-zA-Z0-9_./-]+$/.test(f)))return reply(404);
      const full=resolve(root,f);
      if(!full.startsWith(root)||f.includes('..')||f.includes('\\'))return reply(404);
      let bytes=await readFile(full);
      if(f==='index.html')bytes=bytes.toString().replace('</head>','<script>window.TappServices='+JSON.stringify(cfg).replaceAll('<','\\u003c')+'</script></head>');
      res.writeHead(200,{'Content-Type':types[extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(bytes);
    } catch(e){reply(e.code==='ENOENT'?404:503);}
  });
  server.on('close',()=>db.close());
  return {server,tick,origin};
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const recognize=process.argv.includes('--semantic')
    ? await (await import('./semantic/recognizer.mjs')).makeRecognizer(process.env.TAPP_MODEL_DIR)
    : null;
  const {server,tick,origin}=makeService(process.env,undefined,recognize);
  server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log(origin));
  setInterval(()=>tick().catch(()=>console.warn('Reminder scheduler unavailable')),30000).unref();
}
