import {cameraInput} from './tracking.js?v=10';
import {loadPeer,tokenOK,cleanFrame} from './peer-link.js?v=10';
const video=document.querySelector('video'),canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
const start=document.querySelector('#start'),flip=document.querySelector('#flip'),status=document.querySelector('#status');
const params=new URLSearchParams(location.hash.slice(1)),id=params.get('id'),key=params.get('key');
let peer,conn,active=false,ready=false,facing='user',last=0,timer,heartbeat,closed=false;
start.disabled=flip.disabled=true;
const say=s=>status.textContent=s;
function send(data){if(!conn?.open)return;try{if((conn.dataChannel?.bufferedAmount||0)<12288)conn.send(data)}catch(e){console.warn(e)}}
function draw(points){if(canvas.width!==video.videoWidth||canvas.height!==video.videoHeight){canvas.width=video.videoWidth;canvas.height=video.videoHeight}ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#ff4a1c';for(const p of points){ctx.beginPath();ctx.arc(p.x*canvas.width,p.y*canvas.height,4,0,Math.PI*2);ctx.fill()}}
const camera=cameraInput(video,frame=>{if(!active)return;draw(frame.dots);const now=performance.now();if(now-last<45)return;last=now;const clean=cleanFrame(frame);if(clean){send({type:'frame',...clean});say(clean.hand||clean.arm?'Povezano · Pokreti se prenose.':'Povezano · Pokaži šaku, lakat i rame.')}},(text,ended)=>{if(ended)stopCamera();say(text)});
function stopCamera(){active=false;clearInterval(heartbeat);camera.stop();ctx.clearRect(0,0,canvas.width,canvas.height);start.textContent='Uključi kameru';send({type:'stop'})}
function end(text){if(closed)return;closed=true;ready=false;clearTimeout(timer);stopCamera();start.disabled=flip.disabled=true;try{conn?.close();peer?.destroy()}catch{}say(text)}
function begin(){if(!ready)return;active=true;last=0;start.textContent='Isključi kameru';say('Dozvoli pristup kameri…');camera.start(facing);heartbeat=setInterval(()=>{if(active&&performance.now()-last>1500)send({type:'frame'})},1000)}
start.onclick=()=>{if(active){stopCamera();say('Kamera je isključena.')}else begin()};
flip.onclick=()=>{const restart=active;if(restart)stopCamera();facing=facing==='user'?'environment':'user';document.body.classList.toggle('rear',facing==='environment');if(restart)begin();else say(facing==='user'?'Odabrana prednja kamera.':'Odabrana zadnja kamera.')};
async function connect(){
  if(!/^learnatronics-[a-f0-9]{32}$/.test(id||'')||!tokenOK(key))return end('Neispravan link. Skeniraj QR kod sa računara.');
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return end('Otvori HTTPS link u Safari ili Chrome pregledniku i dozvoli kameru.');
  say('Povezujem se s računarom…');
  try{const Peer=await loadPeer();if(closed)return;peer=new Peer({secure:true,debug:0});
    timer=setTimeout(()=>end('Računar nije dostupan. Osvježi stranicu ili skeniraj novi QR kod.'),25000);
    peer.on('open',()=>{if(closed)return;conn=peer.connect(id,{metadata:{key},serialization:'json',reliable:false});
      conn.on('data',data=>{if(closed)return;if(data?.type==='ready'){clearTimeout(timer);ready=true;start.disabled=flip.disabled=false;say('Računar je povezan. Uključi kameru.')}else if(data?.type==='end')end('Računar je prekinuo vezu. Skeniraj novi QR kod.')});
      conn.on('close',()=>end('Veza je prekinuta. Skeniraj QR kod ponovo.'));conn.on('error',()=>end('Greška pri povezivanju. Provjeri mrežu.'));
    });peer.on('error',()=>end('Veza nije dostupna. Provjeri internet i skeniraj QR kod ponovo.'));
  }catch(e){end(e.message)}
}
window.addEventListener('pagehide',()=>end('Veza zatvorena.'));connect();
