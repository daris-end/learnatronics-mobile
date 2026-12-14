// Shared transport helpers. No video or audio is transmitted.
const libraries=new Map();
function loadScript(url,global){
  if(window[global])return Promise.resolve(window[global]);
  if(!libraries.has(url)) libraries.set(url,new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=url;s.async=true;
    const fail=()=>{clearTimeout(timer);s.remove();reject(Error('Mreža nije učitala biblioteku. Pokušaj ponovo.'))};
    const timer=setTimeout(fail,15000);
    s.onload=()=>{clearTimeout(timer);window[global]?resolve(window[global]):fail()};s.onerror=fail;
    document.head.append(s);
  }).catch(e=>{libraries.delete(url);throw e}));
  return libraries.get(url);
}
export const loadPeer=()=>loadScript('https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js','Peer');
export const loadQR=()=>loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','QRCode');
export const secret=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
export const tokenOK=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
export function cleanFrame(data){
  if(!data||typeof data!=='object')return null;
  const clean=(points,count)=>Array.isArray(points)&&points.length===count&&points.every(p=>p&&['x','y','z'].every(k=>typeof p[k]==='number'&&Number.isFinite(p[k])&&Math.abs(p[k])<10))?points.map(({x,y,z})=>({x,y,z})):undefined;
  const hand=clean(data.hand,21),arm=clean(data.arm,3);
  if((data.hand!=null&&!hand)||(data.arm!=null&&!arm))return null;
  const imageHand=hand?clean(data.imageHand,5):undefined;
  const imageArm=clean(data.imageArm,3);
  const aspect=Number.isFinite(data.aspect)&&data.aspect>=.4&&data.aspect<=3?data.aspect:undefined;
  const armConfidence=Number.isFinite(data.armConfidence)?Math.max(0,Math.min(1,data.armConfidence)):undefined;
  const armVisibility=Array.isArray(data.armVisibility)&&data.armVisibility.length===3&&data.armVisibility.every(Number.isFinite)?data.armVisibility.map(n=>Math.max(0,Math.min(1,n))):undefined;
  const armSide=['left','right'].includes(data.armSide)?data.armSide:undefined;
  const poseAge=Number.isFinite(data.poseAge)?Math.max(0,Math.min(10000,data.poseAge)):undefined;
  return {hand,arm,imageHand,imageArm,aspect,armConfidence,armVisibility,armSide,poseAge,facing:data.facing==='environment'?'environment':'user'};
}
// A dedicated HTTPS controller may be hosted independently of the simulator.
export function controllerURL(value){
  const u=new URL(value.trim());
  if(u.protocol!=='https:'||u.username||u.password||u.hash||u.search||['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('Unesi javnu HTTPS adresu mobilne stranice.');
  if(!u.pathname.endsWith('/index.html')&&!u.pathname.endsWith('/phone.html')&&!u.pathname.endsWith('/'))u.pathname+='/';
  return u.href;
}
export function mobileURL(id,key,base){
  const u=new URL(controllerURL(base));u.hash=new URLSearchParams({id,key}).toString();return u.href;
}
