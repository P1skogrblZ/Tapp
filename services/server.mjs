// Optional, single-tenant backend. Serve behind HTTPS with access control.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';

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
export function makeService(env, send=webpush.sendNotification.bind(webpush)) {
  const origin=new URL(env.TAPP_ORIGIN||'http://127.0.0.1:8787').origin;
  const push=!!(env.PUSH_PUBLIC && env.PUSH_PRIVATE && env.PUSH_CONTACT);
  const ai=!!(env.CHAT_URL && env.CHAT_MODEL);
  const cfg={ai,publicKey:push?env.PUSH_PUBLIC:''};
  const db=new DatabaseSync(push?(env.TAPP_DB||fileURLToPath(new URL('reminders.sqlite',import.meta.url))):':memory:');
  db.exec('CREATE TABLE IF NOT EXISTS reminders(endpoint TEXT PRIMARY KEY, subscription TEXT, zone TEXT, at TEXT, sent TEXT)');
  const drop=db.prepare('DELETE FROM reminders WHERE endpoint=?');
  async function tick(now=new Date()){
    if(!push)return;
    for(const row of db.prepare('SELECT * FROM reminders').all()){
      const [date,minute]=localMinute(now,row.zone);
      if(minute!==row.at||date===row.sent) continue;
      db.prepare('UPDATE reminders SET sent=? WHERE endpoint=?').run(date,row.endpoint);
      try {
        await send(JSON.parse(row.subscription),'diary',{TTL:1800,timeout:10000,vapidDetails:{subject:env.PUSH_CONTACT,publicKey:env.PUSH_PUBLIC,privateKey:env.PUSH_PRIVATE}});
      } catch(e) {if([404,410].includes(e.statusCode))drop.run(row.endpoint);else console.warn('Reminder not delivered',e.statusCode||'network');}
    }
  }
  async function classify(text) {
    const api=new URL(env.CHAT_URL);
    if(api.protocol!=='https:' && !['127.0.0.1','localhost','[::1]'].includes(api.hostname))throw Error('Use HTTPS');
    const r=await fetch(api,{method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
      headers:{'Content-Type':'application/json',...(env.CHAT_TOKEN?{Authorization:'Bearer '+env.CHAT_TOKEN}:{})},
      body:JSON.stringify({model:env.CHAT_MODEL,stream:false,temperature:0,max_tokens:16,messages:[
        {role:'system',content:'Classify a Russian training diary query. Output exactly one English label. today = training today, next = next scheduled workout, week = weekly training summary, last = previous workout, records = personal records, food = food diary, muscles = workload map, motivate = encouragement, unknown = anything else including medical advice.'},
        {role:'user',content:text}]})});
    if(!r.ok)throw Error('Provider unavailable');
    const label=(await r.json()).choices?.[0]?.message?.content?.trim();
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
        if(path==='/api/spirit/ask' && ai){
          if(!body || typeof body.text!=='string'||!body.text.trim()||body.text.length>160)return reply(400);
          return reply(200,{intent:await classify(body.text)});
        }
        if(!push||path!=='/api/spirit/reminder')return reply(404);
        if(!validSubscription(body?.sub))return reply(400);
        const {sub,zone,at}=body;
        if(at===null){drop.run(sub.endpoint);return reply(200);}
        if(typeof zone!=='string'||typeof at!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(at))return reply(400);
        try{localMinute(new Date(),zone);}catch{return reply(400);}
        db.prepare('INSERT INTO reminders VALUES(?,?,?,?,NULL) ON CONFLICT(endpoint) DO UPDATE SET subscription=excluded.subscription,zone=excluded.zone,at=excluded.at').run(sub.endpoint,JSON.stringify({endpoint:sub.endpoint,keys:sub.keys}),zone,at);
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
  const {server,tick,origin}=makeService(process.env);
  server.listen(Number(process.env.PORT||8787),'127.0.0.1',()=>console.log(origin));
  setInterval(()=>tick().catch(()=>console.warn('Reminder scheduler unavailable')),30000).unref();
}
