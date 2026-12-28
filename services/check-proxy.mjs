import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {request} from 'node:https';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {makeService} from './server.mjs';

const bin=process.env.CADDY_BIN;
test('private HTTPS origin, authenticated app, worker and same-origin API', {skip:!bin,timeout:30000}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),'tapp-proxy-'));
  let caddy,backend;
  t.after(async()=>{
    if(caddy && caddy.exitCode===null && !caddy.signalCode){
      const ended=once(caddy,'exit');
      caddy.kill();await ended;
    }
    if(backend)backend.close();
    await rm(dir,{recursive:true,force:true,maxRetries:3});
  });
  const probe=createServer();
  probe.listen(0,'127.0.0.1');
  await once(probe,'listening');
  const origin='https://127.0.0.1:'+probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  let calls=0;
  const {server}=makeService({TAPP_ORIGIN:origin},undefined,async()=>{calls++;return {intent:'next'};});
  let forwarded;
  server.prependListener('request',req=>{forwarded=req.headers.authorization;});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  backend=server;
  const password=randomUUID();
  const env={...process.env,HOME:dir,USERPROFILE:dir,APPDATA:dir,XDG_DATA_HOME:dir,XDG_CONFIG_HOME:dir,
    PORT:String(server.address().port),TAPP_ORIGIN:origin};
  const opts={env,cwd:dir,windowsHide:true};
  env.TAPP_PASSWORD_HASH=execFileSync(bin,['hash-password'],{...opts,input:password+'\n',encoding:'utf8'}).trim();
  const config=await readFile(new URL('Caddyfile',import.meta.url),'utf8');
  // Local-only CA and isolated data, never change the OS trust store.
  const globals=`{
    admin off
    persist_config off
    auto_https disable_redirects
    default_bind 127.0.0.1
    local_certs
    skip_install_trust
    storage file_system {
      root ./test-ca
    }
  }`;
  await writeFile(join(dir,'Caddyfile'),globals+'\n'+config);
  caddy=spawn(bin,['run','--config','Caddyfile'],opts);
  caddy.stderr.resume();
  caddy.stdout.resume();
  let ca;
  for(let i=0;i<80;i++){
    try {ca=await readFile(join(dir,'test-ca/pki/authorities/local/root.crt'));break;}
    catch {if(caddy.exitCode!==null)break;await delay(100);}
  }
  assert.ok(ca,'Caddy did not create an isolated issuer');
  function visit(path,auth=true,from=origin){
    const headers=auth?{authorization:'Basic '+Buffer.from('tapp:'+password).toString('base64')}:{};
    const post=path.startsWith('/api/');
    if(post)Object.assign(headers,{origin:from,'content-type':'application/json'});
    return new Promise((resolve,reject)=>{
      const req=request(origin+path,{headers,ca,method:post?'POST':'GET',agent:false},res=>{
        let body='';
        res.setEncoding('utf8').on('data',s=>{body+=s;});
        res.on('end',()=>resolve({code:res.statusCode,body}));
      });
      req.on('error',reject);req.end(post?JSON.stringify({text:'Когда в зал?'}):undefined);
    });
  }
  let home;
  for(let i=0;i<30;i++){
    try {home=await visit('/',false);break;}catch(e){if(i===29)throw e;await delay(100);}
  }
  assert.equal(home.code,401);
  assert.equal((await visit('/api/spirit/ask',false)).code,401);
  assert.equal((await visit('/api/spirit/ask',true,'https://other.invalid')).code,403);
  assert.equal(calls,0);
  const page=await visit('/');
  assert.equal(page.code,200);
  assert.match(page.body,/<link rel="manifest" [^>]*crossorigin="use-credentials"/);
  assert.equal((await visit('/manifest.webmanifest')).code,200);
  assert.equal((await visit('/sw.js')).code,200);
  assert.equal((await visit('/services/setup-push.mjs')).code,404);
  assert.equal((await visit('/api/spirit/ask')).code,200);
  assert.equal(forwarded,undefined);
  assert.equal(calls,1);
});
