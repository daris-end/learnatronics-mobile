// Input boundary: hand = 21 world points, arm = shoulder/elbow/wrist
// world points. Normalized image coordinates are used only for association
// and preview. No camera or renderer objects cross into the joint solver.
export function associate(hands,pose,aspect=1,facing='user',previousSide=null,poseAge=0){
  const hand=hands.worldLandmarks[0];
  const dots=hands.landmarks[0] || [];
  const imageHand=hand&&dots.length===21?[0,5,9,13,17].map(i=>dots[i]):undefined;
  const result={hand,imageHand,aspect,facing,dots};
  const image=pose?.landmarks[0],world=pose?.worldLandmarks[0];
  if(!image||!world)return result;
  const visibility=i=>Number.isFinite(image[i]?.visibility)?image[i].visibility:0;
  const distance=i=>dots.length?Math.hypot((image[i].x-dots[0].x)*aspect,image[i].y-dots[0].y):1-visibility(i);
  const palmSize=imageHand?Math.hypot((imageHand[1].x-imageHand[4].x)*aspect,imageHand[1].y-imageHand[4].y):0;
  const limit=Math.max(.13,Math.min(.23,.10+palmSize*.5));
  const score=i=>distance(i)+(1-visibility(i))*.035;
  let i=score(15)<score(16)?15:16;
  // Avoid switching arms just because the projected wrists cross.
  const prev=previousSide==='left'?15:previousSide==='right'?16:0;
  if(prev&&prev!==i&&distance(prev)<limit&&score(prev)<score(i)+.065)i=prev;
  const ids=[i-4,i-2,i],armVisibility=ids.map(visibility);
  const confidence=Math.min(...armVisibility);
  const matched=!hand||distance(i)<limit;
  if(!matched||Math.max(Math.min(armVisibility[0],armVisibility[1]),Math.min(armVisibility[1],armVisibility[2]))<.35)return result;
  const imageArm=ids.map(j=>image[j]);
  // Keep image and world pose points in the same sample. Only replace the
  // wrist projection when both detectors ran on nearly the same frame.
  if(imageHand&&poseAge<45&&distance(i)<.07)imageArm[2]={...imageArm[2],x:dots[0].x,y:dots[0].y};
  return {...result,arm:ids.map(j=>world[j]),imageArm,armConfidence:confidence,armVisibility,armSide:i===15?'left':'right',poseAge,dots:[...dots,...imageArm]};
}

export function cameraInput(video,frame,notify){
  let session=0,stream,raf,handTask,poseTask;
  function stop(){
    session++;
    cancelAnimationFrame(raf);
    stream?.getTracks().forEach(t=>t.stop());
    video.srcObject=null;
    stream=null;
    handTask?.close();
    poseTask?.close();
    handTask=poseTask=null;
  }
  async function start(facingMode='user'){
    const id=++session;
    function fail(message){
      if(id!==session) return;
      stop();
      notify(message,true);
    }
    if(!navigator.mediaDevices?.getUserMedia)
      return fail('Kamera zahtijeva podržan preglednik i HTTPS ili localhost.');
    try{
      const input=await navigator.mediaDevices.getUserMedia({video:{facingMode,width:{ideal:640},height:{ideal:480}},audio:false});
      if(id!==session){input.getTracks().forEach(t=>t.stop());return}
      stream=input;
      stream.getVideoTracks()[0].onended=()=>fail('Veza s kamerom je prekinuta.');
      video.srcObject=stream;
      await video.play();
    }catch(error){
      return fail(({NotAllowedError:'Pristup kameri je odbijen. Dozvoli pristup u postavkama preglednika.',
        NotFoundError:'Kamera nije pronađena. Poveži kameru i pokušaj ponovo.',
        NotReadableError:'Kamera je zauzeta ili nedostupna.'})[error.name] || 'Kameru nije moguće pokrenuti.');
    }
    if(id!==session) return;
    notify('Učitavanje praćenja pokreta…');
    try{
      const {FilesetResolver,HandLandmarker,PoseLandmarker}=await import('./vendor/vision_bundle.mjs');
      const files=await FilesetResolver.forVisionTasks('./vendor/wasm');
      const options=name=>({baseOptions:{modelAssetPath:'./vendor/'+name+'.task'},runningMode:'VIDEO'});
      if(id!==session) return;
      const hand=await HandLandmarker.createFromOptions(files,options('hand'));
      if(id!==session) return hand.close();
      handTask=hand;
      const pose=await PoseLandmarker.createFromOptions(files,options('pose'));
      if(id!==session) return pose.close();
      poseTask=pose;
      let lastTime=-1,lastPose=-Infinity,lastHand=-Infinity,body,side=null;
      function tick(now){
        if(id!==session) return;
        try{
          if(video.readyState>=2 && video.currentTime!==lastTime && now-lastHand>=40){
            lastTime=video.currentTime;lastHand=now;
            if(now-lastPose>=80){body=pose.detectForVideo(video,now);lastPose=now}
            const result=associate(hand.detectForVideo(video,now),now-lastPose<135?body:null,video.videoWidth/Math.max(1,video.videoHeight),facingMode,side,now-lastPose);
            if(result.armSide)side=result.armSide;
            frame(result);
          }
          raf=requestAnimationFrame(tick);
        }catch(error){
          console.error(error);
          fail('Praćenje je prekinuto. Pokušaj ponovo.');
        }
      }
      raf=requestAnimationFrame(tick);
    }catch(error){
      if(id===session){console.error(error);fail('Učitavanje modela za praćenje nije uspjelo.')}
    }
  }
  return {start,stop};
}
