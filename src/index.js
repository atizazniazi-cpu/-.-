import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, downloadMediaMessage } from '@whiskeysockets/baileys';
import sharp from 'sharp';
import fs from 'node:fs';

const app=express();
app.use(express.json({limit:'1mb'}));
const PORT=Number(process.env.PORT||3000), PREFIX=process.env.BOT_PREFIX||'.';
const OWNER=(process.env.OWNER_NUMBER||'').replace(/\\D/g,'');
const SECRET=process.env.PAIRING_SECRET||'', AUTH_DIR=process.env.AUTH_DIR||'./auth_info';
const logger=pino({level:'silent'});
let sock=null, connection='offline', pairingBusy=false, registered=false;
const started=Date.now(), lastPairByIp=new Map();

const page=()=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#080713"><title>NIAZI X MD | MINI BOT</title><style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:22px;background:#080713;color:#f7f4ff;font-family:Inter,system-ui,Arial;overflow-x:hidden}body:before{content:"";position:fixed;inset:-50%;background:conic-gradient(from 0deg,transparent,#7c3aed55,#06b6d455,#ec489955,transparent 65%);filter:blur(90px);animation:spin 18s linear infinite;z-index:-2}body:after{content:"";position:fixed;inset:0;background:radial-gradient(ellipse at 50% 0%,#241044aa,transparent 55%),linear-gradient(#080713dd,#080713f5);z-index:-1}@keyframes spin{to{transform:rotate(360deg)}}.card{width:min(100%,470px);padding:28px;border:1px solid #8b5cf688;border-radius:26px;background:#100d20eF;box-shadow:0 0 28px #8b5cf633,0 25px 90px #000b;position:relative;overflow:hidden}.card:before{content:"";position:absolute;inset:0 0 auto;height:3px;background:linear-gradient(90deg,#22d3ee,#a855f7,#ec4899,#22d3ee);background-size:200%;animation:flow 4s linear infinite}@keyframes flow{to{background-position:200%}}.brand{text-align:center;font-size:12px;letter-spacing:5px;color:#67e8f9;font-weight:800}.logo{text-align:center;font-size:clamp(30px,9vw,43px);font-weight:950;letter-spacing:-2px;margin:12px 0 2px;background:linear-gradient(90deg,#67e8f9,#c084fc,#fb7185);-webkit-background-clip:text;color:transparent;text-shadow:0 0 35px #a855f755}.sub{text-align:center;color:#b9b1ce;font-size:13px;letter-spacing:3px;margin:0 0 25px}.line{height:1px;background:linear-gradient(90deg,transparent,#a855f7,transparent);margin:20px 0}.label{font-size:11px;letter-spacing:2px;color:#c4b5fd;font-weight:800}input,button{width:100%;border-radius:13px;padding:15px;margin-top:10px;font-size:15px}input{background:#090716;border:1px solid #51416f;color:white;outline:none}input:focus{border-color:#22d3ee;box-shadow:0 0 0 3px #22d3ee22}button{border:0;color:#090713;font-weight:950;letter-spacing:1px;background:linear-gradient(100deg,#67e8f9,#c084fc,#f0abfc);cursor:pointer;box-shadow:0 0 25px #a855f744}button:disabled{opacity:.55}.code{text-align:center;min-height:40px;margin:20px 0 10px;font-size:30px;letter-spacing:7px;font-weight:900;color:#67e8f9;text-shadow:0 0 20px #22d3ee88;overflow-wrap:anywhere}.status{border:1px solid #45345e;background:#090716;padding:13px;border-radius:12px;color:#cbd5e1;font-size:13px}.hint{font-size:12px;color:#a99fbd;line-height:1.7;margin-top:18px}.foot{text-align:center;color:#716887;font-size:10px;letter-spacing:2px;margin-top:22px}.pill{display:inline-block;border:1px solid #4c3b69;border-radius:99px;padding:6px 10px;color:#c4b5fd;font-size:10px;letter-spacing:1px;margin:4px}
</style></head><body><main class="card"><div class="brand">WHATSAPP AUTOMATION</div><h1 class="logo">NIAZI X MD</h1><p class="sub">MINI BOT • 100+ COMMANDS</p><div style="text-align:center"><span class="pill">RGB NEON UI</span><span class="pill">PAIRING CODE</span><span class="pill">NODE.JS</span></div><div class="line"></div><form id="form"><label class="label" for="phone">WHATSAPP NUMBER WITH COUNTRY CODE</label><input id="phone" inputmode="numeric" autocomplete="tel" placeholder="923001234567" required><label class="label" for="secret" style="display:block;margin-top:16px">PRIVATE PAIRING KEY</label><input id="secret" type="password" autocomplete="off" placeholder="Your Render PAIRING_SECRET" required><button id="btn">GENERATE PAIRING CODE</button></form><div id="code" class="code"></div><div id="status" class="status" role="status">● SYSTEM READY — ENTER YOUR DETAILS</div><p class="hint">WhatsApp → Linked devices → Link a device → Link with phone number instead. Keep your pairing code and private key secret. Only link a WhatsApp account you own.</p><div class="foot">NIAZI X MD • MINI EDITION</div></main><script>
document.getElementById('form').addEventListener('submit',async e=>{e.preventDefault();const b=document.getElementById('btn'),s=document.getElementById('status'),c=document.getElementById('code');b.disabled=true;c.textContent='';s.textContent='● CONNECTING…';try{const r=await fetch('/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:document.getElementById('phone').value,secret:document.getElementById('secret').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'Request failed');c.textContent=d.code;s.textContent='● CODE READY — ENTER IT IN WHATSAPP LINKED DEVICES'}catch(err){s.textContent='● '+err.message}finally{b.disabled=false}});
</script></body></html>`;

app.get('/',(_,res)=>res.type('html').send(page()));
app.get('/health',(_,res)=>res.json({ok:true,bot:'NIAZI X MD MINI'}));
app.get('/status',(_,res)=>res.json({connection,uptime:Math.floor((Date.now()-started)/1000)}));
async function startSocket(){
 if(sock)return sock;
 fs.mkdirSync(AUTH_DIR,{recursive:true});
 const {state,saveCreds}=await useMultiFileAuthState(AUTH_DIR);
 registered=Boolean(state.creds.registered);
 sock=makeWASocket({auth:state,logger,browser:['NIAZI X MD','Chrome','1.0'],markOnlineOnConnect:false,syncFullHistory:false});
 sock.ev.on('creds.update',saveCreds);
 sock.ev.on('connection.update',({connection:s,lastDisconnect})=>{if(s)connection=s;if(s==='close'){const code=lastDisconnect?.error?.output?.statusCode;sock=null;if(code!==DisconnectReason.loggedOut)setTimeout(()=>startSocket().catch(console.error),5000);else connection='logged_out';}if(s==='open')connection='connected';});
 sock.ev.on('messages.upsert',async({messages,type})=>{if(type!=='notify')return;for(const m of messages){try{await handleMessage(m);}catch(e){console.error('message:',e?.message||e);}}});
 return sock;
}
const textOf=m=>m.message?.conversation||m.message?.extendedTextMessage?.text||m.message?.imageMessage?.caption||m.message?.videoMessage?.caption||'';
const group=jid=>jid.endsWith('@g.us');
const reply=(jid,text,m)=>sock.sendMessage(jid,{text:String(text)},{quoted:m});
const pick=a=>a[Math.floor(Math.random()*a.length)];
const commandNames=['menu','help','ping','alive','runtime','uptime','owner','time','date','day','month','year','jid','groupinfo','admins','members','upper','uppercase','uc','lower','lowercase','lc','reverse','rev','echo','say','count','length','chars','words','wordcount','trim','clean','title','titlecase','repeat','double','triple','clap','spaced','nospace','binary','hex','decimal','roman','coin','flip','dice','roll','choose','pick','8ball','joke','fact','quote','motivate','compliment','ship','rate','love','hack','truth','dare','riddle','answer','emoji','shrug','tableflip','unflip','goodnight','goodmorning','thanks','welcome','hi','hello','bye','botinfo','version','prefix','support','rules','privacy','calc','add','sub','subtract','mul','multiply','div','divide','square','cube','sqrt','abs','round','floor','ceil','random','rand','percent','km2mi','mi2km','kg2lb','lb2kg','cm2in','in2cm','c2f','f2c','sticker'];
const menu=()=>`╭━━〔 NIAZI X MD 〕━━╮
│ Prefix: ${PREFIX}
│ Status: ${connection}
│ Commands: 100+
╰━━━━━━━━━━━━━━━━━━╯
GENERAL: .ping .alive .runtime .owner .time .date .day .month .year .botinfo .version .prefix .jid
TEXT: .upper .lower .reverse .echo .count .words .trim .title .repeat .spaced .nospace .binary .hex .decimal .roman
FUN: .coin .dice .roll .choose .8ball .joke .fact .quote .motivate .compliment .ship .rate .riddle .emoji
MATH: .calc .add .sub .mul .div .square .cube .sqrt .abs .round .floor .ceil .random .percent
CONVERT: .km2mi .mi2km .kg2lb .lb2kg .cm2in .in2cm .c2f .f2c
GROUP: .groupinfo .admins .members
MEDIA: reply to an image with .sticker
Type .help for this menu. `;
async function handleMessage(m){
 if(!m.message||m.key.fromMe)return;
 const jid=m.key.remoteJid;if(!jid||jid==='status@broadcast')return;
 const body=textOf(m).trim();if(!body.startsWith(PREFIX))return;
 const [raw,...parts]=body.slice(PREFIX.length).trim().split(/\s+/),cmd=(raw||'').toLowerCase(),arg=parts.join(' ');
 if(!commandNames.includes(cmd))return;
 const num=Number(arg);
 const aliases={uppercase:'upper',uc:'upper',lowercase:'lower',lc:'lower',rev:'reverse',say:'echo',uptime:'runtime',wordcount:'words',flip:'coin',pick:'choose',rand:'random',subtract:'sub',multiply:'mul',divide:'div'};
 const c=aliases[cmd]||cmd;
 const simple={
  menu:()=>menu(),help:()=>menu(),ping:()=> '🏓 Pong!',alive:()=> '✅ NIAZI X MD: '+connection,runtime:()=> '⏱️ '+Math.floor((Date.now()-started)/1000)+' seconds',owner:()=>OWNER?'👑 Owner: +'+OWNER:'Owner not configured',
  time:()=>new Date().toLocaleTimeString('en-PK',{timeZone:'Asia/Karachi'}),date:()=>new Date().toLocaleDateString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'full'}),day:()=>new Date().toLocaleDateString('en-PK',{timeZone:'Asia/Karachi',weekday:'long'}),month:()=>new Date().toLocaleDateString('en-PK',{timeZone:'Asia/Karachi',month:'long'}),year:()=>String(new Date().getFullYear()),jid:()=>jid,
  upper:()=>arg.toUpperCase()||'Usage: .upper text',lower:()=>arg.toLowerCase()||'Usage: .lower text',reverse:()=>[...arg].reverse().join('')||'Usage: .reverse text',echo:()=>arg||'Usage: .echo text',
  count:()=> 'Characters: '+arg.length,words:()=> 'Words: '+(arg.trim()?arg.trim().split(/\s+/).length:0),trim:()=>arg.trim(),clean:()=>arg.replace(/\s+/g,' ').trim(),title:()=>arg.toLowerCase().replace(/\b\w/g,x=>x.toUpperCase()),repeat:()=>arg?arg+' '+arg:'Usage: .repeat text',double:()=>arg?arg+' '+arg:'Usage: .double text',triple:()=>arg?[arg,arg,arg].join(' '):'Usage: .triple text',clap:()=>arg?arg.split(/\s+/).join(' 👏 '):'Usage: .clap text',spaced:()=>[...arg.replace(/\s/g,'')].join(' '),nospace:()=>arg.replace(/\s/g,''),binary:()=>arg?[...arg].map(x=>x.charCodeAt(0).toString(2)).join(' '):'Usage: .binary text',hex:()=>arg?[...arg].map(x=>x.charCodeAt(0).toString(16)).join(' '):'Usage: .hex text',decimal:()=>arg?[...arg].map(x=>x.charCodeAt(0)).join(' '):'Usage: .decimal text',roman:()=>{let n=Number(arg);if(!Number.isInteger(n)||n<1||n>3999)return 'Use a number from 1 to 3999';let out='';for(const [v,s] of [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']])while(n>=v){out+=s;n-=v;}return out;},
  coin:()=>pick(['🪙 Heads','🪙 Tails']),dice:()=> '🎲 '+(1+Math.floor(Math.random()*6)),roll:()=> '🎲 '+(1+Math.floor(Math.random()*6)),choose:()=>arg.includes('|')?'🎯 '+pick(arg.split('|').map(x=>x.trim()).filter(Boolean)):'Use: .choose tea | coffee',
  '8ball':()=>pick(['Yes.','No.','Maybe.','Definitely!','Ask again later.']),joke:()=>pick(['Why did the computer get cold? It left its Windows open.','Why was the phone wearing glasses? It lost its contacts.','What do bots eat? Microchips.']),fact:()=>pick(['Honey never spoils when stored properly.','Octopuses have three hearts.','A day on Venus is longer than its year.']),quote:()=>pick(['Small steps make big progress.','Consistency beats intensity.','Learn something new every day.']),motivate:()=>pick(['Keep going; progress takes time.','Your effort today builds tomorrow.','One step at a time.']),compliment:()=>pick(['You have a great sense of curiosity.','Your creativity can take you far.','Keep being thoughtful and kind.']),ship:()=> '💫 Friendship is built on trust and respect.',rate:()=> '⭐ Rating: '+(Math.floor(Math.random()*5)+1)+'/5',love:()=> '💜 Spread kindness and respect.',hack:()=> '🧠 Learn cybersecurity ethically and only in authorized labs.',truth:()=> 'What is one skill you would love to learn?',dare:()=> 'Try learning one new useful fact today.',riddle:()=> 'What has keys but cannot open locks? A piano.',answer:()=> 'Think it through, then check reliable sources.',emoji:()=>pick(['😀','🔥','✨','💜','🚀','🎯']),shrug:()=> '¯\\_(ツ)_/¯',tableflip:()=> '(╯°□°）╯︵ ┻━┻',unflip:()=> '┬─┬ ノ( ゜-゜ノ)',goodnight:()=> '🌙 Good night!',goodmorning:()=> '☀️ Good morning!',thanks:()=> 'You are welcome!',welcome:()=> 'Welcome! 👋',hi:()=> 'Hello! 👋',hello:()=> 'Hello! 👋',bye:()=> 'Take care!',botinfo:()=> 'NIAZI X MD MINI • WhatsApp bot • Node.js',version:()=> 'Version 1.0.0',prefix:()=> 'Current prefix: '+PREFIX,support:()=> 'Use the bot responsibly and contact its owner for help.',rules:()=> 'Be respectful. No spam, harassment, or unwanted messages.',privacy:()=> 'Do not share passwords, OTPs, pairing codes, or private information.'
 };
 if(simple[c])return reply(jid,simple[c](),m);
 if(['groupinfo','admins','members'].includes(c)){
  if(!group(jid))return reply(jid,'This command works in groups only.',m);
  const g=await sock.groupMetadata(jid);
  if(c==='groupinfo')return reply(jid,'👥 '+g.subject+'\nMembers: '+g.participants.length,m);
  if(c==='members')return reply(jid,'👥 Total members: '+g.participants.length,m);
  const admins=g.participants.filter(x=>x.admin);
  return reply(jid,'👮 Admins: '+admins.map(x=>x.id.split('@')[0]).join(', '),m);
 }
 if(c==='calc'||['add','sub','mul','div','square','cube','sqrt','abs','round','floor','ceil','random','percent'].includes(c)){
  const nums=(arg.match(/-?\\d+(?:\\.\\d+)?/g)||[]).map(Number);
  if(c==='calc'){if(!/^[0-9+\\-*/().%\\s]+$/.test(arg))return reply(jid,'Example: .calc (12+8)*3',m);return reply(jid,'For safety, use .add/.sub/.mul/.div for arithmetic.',m);}
  if(c==='random')return reply(jid,'🎲 '+(nums.length>=2?Math.floor(Math.random()*(Math.max(...nums)-Math.min(...nums)+1))+Math.min(...nums):Math.floor(Math.random()*100)+1),m);
  if(c==='percent')return reply(jid,nums.length>=2?(nums[0]*nums[1]/100)+'':'Usage: .percent amount percent',m);
  if(c==='square'||c==='cube'||c==='sqrt'||c==='abs'||c==='round'||c==='floor'||c==='ceil'){if(!nums.length)return reply(jid,'Enter a number.',m);const n=nums[0],v=c==='square'?n*n:c==='cube'?n**3:c==='sqrt'?Math.sqrt(n):c==='abs'?Math.abs(n):c==='round'?Math.round(n):c==='floor'?Math.floor(n):Math.ceil(n);return reply(jid,String(v),m);}
  if(nums.length<2)return reply(jid,'Enter two numbers.',m);const [a,b]=nums;const v=c==='add'?a+b:c==='sub'?a-b:c==='mul'?a*b:b===0?'Cannot divide by zero.':a/b;return reply(jid,String(v),m);
 }
 const convert={km2mi:x=>x*0.621371,mi2km:x=>x/0.621371,kg2lb:x=>x*2.20462,lb2kg:x=>x/2.20462,cm2in:x=>x/2.54,in2cm:x=>x*2.54,c2f:x=>x*9/5+32,f2c:x=>(x-32)*5/9};
 if(convert[c])return reply(jid,numsafe(arg)?String(Number(convert[c](Number(arg)).toFixed(3))):'Enter one valid number.',m);
 if(c==='sticker'){
  const q=m.message.extendedTextMessage?.contextInfo?.quotedMessage,img=q?.imageMessage||m.message.imageMessage;
  if(!img)return reply(jid,'Reply to an image with .sticker.',m);
  const source=q?{key:{...m.key,id:m.message.extendedTextMessage.contextInfo.stanzaId,participant:m.message.extendedTextMessage.contextInfo.participant},message:q}:m;
  const buf=await downloadMediaMessage(source,'buffer',{});
  const sticker=await sharp(buf).rotate().resize(512,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).webp({quality:85}).toBuffer();
  return sock.sendMessage(jid,{sticker},{quoted:m});
 }
}
function numsafe(v){return v.trim()!==''&&Number.isFinite(Number(v));}
app.post('/pair',async(req,res)=>{
 const ip=req.headers['x-forwarded-for']?.split(',')[0]?.trim()||req.socket.remoteAddress||'unknown',now=Date.now(),last=lastPairByIp.get(ip)||0;
 if(now-last<30000)return res.status(429).json({error:'Wait 30 seconds before trying again.'});
 if(!SECRET||typeof req.body?.secret!=='string'||req.body.secret!==SECRET)return res.status(401).json({error:'Incorrect pairing key.'});
 if(pairingBusy)return res.status(429).json({error:'A pairing request is already running.'});
 const phone=String(req.body.phone||'').replace(/\\D/g,'');
 if(phone.length<8||phone.length>15)return res.status(400).json({error:'Enter a valid number with country code.'});
 pairingBusy=true;lastPairByIp.set(ip,now);
 try{const wa=await startSocket();if(registered)return res.status(409).json({error:'A WhatsApp account is already linked to this service.'});await new Promise(r=>setTimeout(r,1200));const code=await wa.requestPairingCode(phone);return res.json({code});}
 catch(e){console.error('pairing:',e?.message||e);return res.status(500).json({error:'Pairing failed. Check service logs.'});}
 finally{pairingBusy=false;}
});
app.listen(PORT,'0.0.0.0',()=>{console.log('NIAZI X MD MINI listening on '+PORT);if(fs.existsSync(AUTH_DIR+'/creds.json'))startSocket().catch(console.error);});
