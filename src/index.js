import 'dotenv/config';
import express from 'express';
import pino from 'pino';
import makeWASocket, { DisconnectReason, useMultiFileAuthState, downloadMediaMessage } from '@whiskeysockets/baileys';
import sharp from 'sharp';
import fs from 'node:fs';

const app = express();
app.use(express.json({limit:'1mb'}));
const PORT = Number(process.env.PORT || 3000);
const PREFIX = process.env.BOT_PREFIX || '.';
const OWNER = (process.env.OWNER_NUMBER || '').replace(/\D/g,'');
const SECRET = process.env.PAIRING_SECRET || '';
const AUTH_DIR = process.env.AUTH_DIR || './auth_info';
const logger = pino({level:'silent'});
let sock = null, connection = 'offline', pairingBusy = false, registered = false;
const started = Date.now();

function pairingPage(){return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>NIAZI-MD Pairing</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:radial-gradient(circle at top,#164638,#070c10 65%);font-family:Arial;color:#eefbf5}.card{width:min(100%,440px);padding:28px;border:1px solid #28634d;border-radius:24px;background:#101b1b;box-shadow:0 25px 80px #0009}.tag{color:#6de5ac;letter-spacing:4px;font-size:12px}.title{font-size:34px;margin:12px 0}.muted{color:#a9c0b5;line-height:1.6;font-size:14px}input,button{width:100%;padding:15px;border-radius:12px;margin:8px 0;font-size:16px}input{background:#08120f;border:1px solid #315b4b;color:white}button{border:0;background:#36d392;color:#04140d;font-weight:bold}.code{text-align:center;font-size:28px;letter-spacing:5px;color:#77f0b9;margin:18px 0;overflow-wrap:anywhere}.status{background:#08120f;padding:12px;border-radius:10px;font-size:13px;color:#c2d8ce}.foot{text-align:center;color:#718c80;font-size:11px;margin-top:20px}</style></head><body><main class="card"><div class="tag">WHATSAPP MULTI-DEVICE BOT</div><h1 class="title">NIAZI〆MD</h1><p class="muted">Enter your WhatsApp number with country code and the private pairing secret configured in Render.</p><form id="f"><input id="phone" placeholder="923001234567" inputmode="numeric" required><input id="secret" type="password" placeholder="Pairing secret" required><button id="btn">GET PAIRING CODE</button></form><div id="code" class="code"></div><div id="status" class="status">Ready</div><p class="muted">WhatsApp → Linked devices → Link a device → Link with phone number instead. Never share your code or secret.</p><div class="foot">NIAZI-MD · Unofficial WhatsApp Web client</div></main><script>
const form=document.getElementById('f');form.addEventListener('submit',async e=>{e.preventDefault();const b=document.getElementById('btn'),s=document.getElementById('status'),c=document.getElementById('code');b.disabled=true;c.textContent='';s.textContent='Requesting code…';try{const r=await fetch('/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone:document.getElementById('phone').value,secret:document.getElementById('secret').value})});const d=await r.json();if(!r.ok)throw Error(d.error||'Failed');c.textContent=d.code;s.textContent='Enter this code in WhatsApp Linked devices.'}catch(x){s.textContent=x.message}finally{b.disabled=false}});
</script></body></html>`;}

app.get('/',(_,res)=>res.type('html').send(pairingPage()));
app.get('/health',(_,res)=>res.json({ok:true,bot:'NIAZI-MD'}));
app.get('/status',(_,res)=>res.json({connection,uptime:Math.floor((Date.now()-started)/1000)}));

async function startSocket(){
  if(sock) return sock;
  fs.mkdirSync(AUTH_DIR,{recursive:true});
  const {state,saveCreds}=await useMultiFileAuthState(AUTH_DIR);
  registered=Boolean(state.creds.registered);
  sock=makeWASocket({auth:state,logger,browser:['NIAZI-MD','Chrome','1.0.0'],markOnlineOnConnect:false,syncFullHistory:false});
  sock.ev.on('creds.update',async c=>{registered=registered||Boolean(c.registered);await saveCreds(c);});
  sock.ev.on('connection.update',({connection:status,lastDisconnect})=>{
    if(status) connection=status;
    if(status==='close'){
      const code=lastDisconnect?.error?.output?.statusCode;
      sock=null;
      if(code!==DisconnectReason.loggedOut)setTimeout(()=>startSocket().catch(console.error),4000);
      else connection='logged_out';
    }
    if(status==='open')connection='connected';
  });
  sock.ev.on('messages.upsert',async({messages,type})=>{
    if(type!=='notify')return;
    for(const m of messages){try{await handleMessage(m);}catch(e){console.error('message:',e?.message||e);}}
  });
  return sock;
}

function textOf(m){return m.message?.conversation||m.message?.extendedTextMessage?.text||m.message?.imageMessage?.caption||m.message?.videoMessage?.caption||'';}
function isGroup(jid){return jid.endsWith('@g.us');}
async function reply(jid,text,m){return sock.sendMessage(jid,{text},{quoted:m});}

async function handleMessage(m){
  if(!m.message||m.key.fromMe)return;
  const jid=m.key.remoteJid;
  if(!jid||jid==='status@broadcast')return;
  const body=textOf(m).trim();
  if(!body.startsWith(PREFIX))return;
  const [raw,...args]=body.slice(PREFIX.length).trim().split(/\s+/);
  const cmd=(raw||'').toLowerCase(),arg=args.join(' ');
  switch(cmd){
    case 'menu': case 'help':
      return reply(jid,`╭━━〔 NIAZI-MD 〕━━╮
Prefix: ${PREFIX}
Status: ${connection}
╰━━━━━━━━━━━━━━╯
GENERAL
.menu .ping .alive .runtime .owner .time .date .jid
GROUP
.groupinfo .admins
TEXT
.upper .lower .reverse .echo .calc
MEDIA
Reply to image: .sticker
Reply to audio: .as (voice note resend)
Only implemented commands are listed.`,m);
    case 'ping': return reply(jid,'🏓 Pong!',m);
    case 'alive': return reply(jid,'✅ NIAZI-MD status: '+connection,m);
    case 'runtime': return reply(jid,'⏱️ '+Math.floor((Date.now()-started)/1000)+' seconds',m);
    case 'owner': return reply(jid,OWNER?'👑 Owner: +'+OWNER:'Owner number is not configured.',m);
    case 'time': return reply(jid,new Date().toLocaleTimeString('en-PK',{timeZone:'Asia/Karachi'}),m);
    case 'date': return reply(jid,new Date().toLocaleDateString('en-PK',{timeZone:'Asia/Karachi',dateStyle:'full'}),m);
    case 'jid': return reply(jid,'Chat: '+jid+'\nSender: '+(m.key.participant||jid),m);
    case 'groupinfo': {
      if(!isGroup(jid))return reply(jid,'Groups only.',m);
      const g=await sock.groupMetadata(jid);
      return reply(jid,'👥 '+g.subject+'\nMembers: '+g.participants.length,m);
    }
    case 'admins': {
      if(!isGroup(jid))return reply(jid,'Groups only.',m);
      const g=await sock.groupMetadata(jid),a=g.participants.filter(x=>x.admin);
      return sock.sendMessage(jid,{text:'👮 Admins:\n'+a.map(x=>'@'+x.id.split('@')[0]).join('\n'),mentions:a.map(x=>x.id)},{quoted:m});
    }
    case 'upper': return reply(jid,arg.toUpperCase()||'Usage: .upper text',m);
    case 'lower': return reply(jid,arg.toLowerCase()||'Usage: .lower TEXT',m);
    case 'reverse': return reply(jid,[...arg].reverse().join('')||'Usage: .reverse text',m);
    case 'echo': return reply(jid,arg||'Usage: .echo text',m);
    case 'calc': {
      if(!arg||!/^[0-9+\-*/().%\s]+$/.test(arg))return reply(jid,'Example: .calc (12+8)*3',m);
      try{
        const t=arg.match(/\d+(?:\.\d+)?|[()+\-*/%]/g)||[];
        if(t.join('')!==arg.replace(/\s/g,''))throw Error();
        let i=0;
        function factor(){const x=t[i++];if(x==='('){const v=sum();if(t[i++]!==')')throw Error();return v;}if(x==='-')return-factor();if(x==='+')return factor();if(!x||!/^\d/.test(x))throw Error();return Number(x);}
        function term(){let v=factor();while(['*','/','%'].includes(t[i])){const op=t[i++],r=factor();v=op==='*'?v*r:op==='/'?v/r:v%r;}return v;}
        function sum(){let v=term();while(['+','-'].includes(t[i])){const op=t[i++],r=term();v=op==='+'?v+r:v-r;}return v;}
        const v=sum();if(i!==t.length||!Number.isFinite(v))throw Error();return reply(jid,'🧮 '+v,m);
      }catch{return reply(jid,'Invalid calculation.',m);}
    }
    case 'sticker': {
      const q=m.message.extendedTextMessage?.contextInfo?.quotedMessage;
      const img=q?.imageMessage||m.message.imageMessage;
      if(!img)return reply(jid,'Reply to an image with .sticker.',m);
      const source=q?{key:{...m.key,id:m.message.extendedTextMessage.contextInfo.stanzaId,participant:m.message.extendedTextMessage.contextInfo.participant},message:q}:m;
      const buf=await downloadMediaMessage(source,'buffer',{});
      const sticker=await sharp(buf).rotate().resize(512,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).webp({quality:85}).toBuffer();
      return sock.sendMessage(jid,{sticker},{quoted:m});
    }
    case 'as': {
      const q=m.message.extendedTextMessage?.contextInfo?.quotedMessage;
      const audio=q?.audioMessage||m.message.audioMessage;
      if(!audio)return reply(jid,'Reply to an audio message with .as. This resends it as a voice note, not a static sticker.',m);
      const source=q?{key:{...m.key,id:m.message.extendedTextMessage.contextInfo.stanzaId,participant:m.message.extendedTextMessage.contextInfo.participant},message:q}:m;
      const buf=await downloadMediaMessage(source,'buffer',{});
      return sock.sendMessage(jid,{audio:buf,mimetype:audio.mimetype||'audio/ogg; codecs=opus',ptt:true},{quoted:m});
    }
    default: return reply(jid,'Unknown command. Type .menu',m);
  }
}

app.post('/pair',async(req,res)=>{
  if(!SECRET||typeof req.body?.secret!=='string'||req.body.secret!==SECRET)return res.status(401).json({error:'Incorrect pairing secret.'});
  if(pairingBusy)return res.status(429).json({error:'A pairing request is already running.'});
  const phone=String(req.body.phone||'').replace(/\D/g,'');
  if(phone.length<8||phone.length>15)return res.status(400).json({error:'Enter a valid number with country code.'});
  pairingBusy=true;
  try{
    const wa=await startSocket();
    if(registered)return res.status(409).json({error:'A WhatsApp account is already linked to this service.'});
    await new Promise(r=>setTimeout(r,1500));
    const code=await wa.requestPairingCode(phone);
    return res.json({code});
  }catch(e){console.error('pairing:',e?.message||e);return res.status(500).json({error:'Pairing failed. Check Render logs.'});}
  finally{pairingBusy=false;}
});

app.listen(PORT,'0.0.0.0',()=>{
  console.log('NIAZI-MD listening on '+PORT);
  if(fs.existsSync(AUTH_DIR+'/creds.json'))startSocket().catch(console.error);
});
