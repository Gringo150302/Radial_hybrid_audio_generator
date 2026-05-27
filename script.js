const canvas=document.getElementById("canvas");
const ctx=canvas.getContext("2d",{alpha:false});
const layersEl=document.getElementById("layers");
const progressBar=document.getElementById("progressBar");
const audioStatus=document.getElementById("audioStatus");
const bassMeter=document.getElementById("bassMeter");
const midMeter=document.getElementById("midMeter");
const highMeter=document.getElementById("highMeter");
const fpsLimitEl=document.getElementById("fpsLimit");
const renderQualityEl=document.getElementById("renderQuality");
const fftSizeEl=document.getElementById("fftSize");

let W=window.innerWidth,H=window.innerHeight,DPR=1;
let layers=[],openedLayerId=null;
let globalRotation=0,rotating=true,lastFrame=0;
let audioCtx=null,audioBuffer=null,source=null,analyser=null,frequencyData=null;
let isPlaying=false,startTime=0,pauseTime=0;
let bass=0,mid=0,high=0,smoothBass=0,smoothMid=0,smoothHigh=0;
let randomSeedValue=1;

init();

function init(){
  resizeCanvas();
  document.getElementById("audioUpload").addEventListener("change",loadAudioFile);
  document.getElementById("playAudio").addEventListener("click",playAudio);
  document.getElementById("pauseAudio").addEventListener("click",pauseAudio);
  document.getElementById("stopAudio").addEventListener("click",stopAudio);
  document.getElementById("restartAudio").addEventListener("click",restartAudio);
  document.getElementById("addGraphicLayer").addEventListener("click",addGraphicLayer);
  document.getElementById("addFrequencyLayer").addEventListener("click",addFrequencyLayer);
  document.getElementById("randomAll").addEventListener("click",randomizeAll);
  document.getElementById("toggleRotate").addEventListener("click",()=>rotating=!rotating);
  document.getElementById("savePng").addEventListener("click",savePNG);
  document.getElementById("saveSvg").addEventListener("click",saveSVG);
  renderQualityEl.addEventListener("input",resizeCanvas);
  fftSizeEl.addEventListener("change",()=>{if(analyser){analyser.fftSize=Number(fftSizeEl.value);frequencyData=new Uint8Array(analyser.frequencyBinCount)}});
  window.addEventListener("resize",resizeCanvas);
  addGraphicLayer();addGraphicLayer();addFrequencyLayer();
  openedLayerId=null;
  buildUI();
  requestAnimationFrame(animate);
}

function resizeCanvas(){
  W=window.innerWidth;H=window.innerHeight;
  const quality=Number(renderQualityEl.value)/100;
  DPR=Math.min(window.devicePixelRatio||1,1.6)*quality;
  canvas.width=Math.floor(W*DPR);canvas.height=Math.floor(H*DPR);
  canvas.style.width=W+"px";canvas.style.height=H+"px";
  ctx.setTransform(DPR,0,0,DPR,0,0);
}

function createAudioContext(){if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)()}
function createAnalyser(){analyser=audioCtx.createAnalyser();analyser.fftSize=Number(fftSizeEl.value);analyser.smoothingTimeConstant=.84;frequencyData=new Uint8Array(analyser.frequencyBinCount)}

function loadAudioFile(e){
  const file=e.target.files[0];if(!file)return;
  stopAudio();progressBar.style.width="0%";audioStatus.textContent="Caricamento traccia...";
  const reader=new FileReader();
  reader.onprogress=ev=>{if(ev.lengthComputable)progressBar.style.width=((ev.loaded/ev.total)*100).toFixed(1)+"%"};
  reader.onload=async ev=>{try{createAudioContext();audioBuffer=await audioCtx.decodeAudioData(ev.target.result.slice(0));createAnalyser();progressBar.style.width="100%";audioStatus.textContent=file.name+" caricata"}catch(err){audioStatus.textContent="Errore lettura audio";console.error(err)}};
  reader.onerror=()=>audioStatus.textContent="Errore caricamento file";
  reader.readAsArrayBuffer(file);
}

function playAudio(){
  if(!audioBuffer){audioStatus.textContent="Carica prima una traccia";return}
  createAudioContext();if(audioCtx.state==="suspended")audioCtx.resume();if(isPlaying)return;if(!analyser)createAnalyser();
  source=audioCtx.createBufferSource();source.buffer=audioBuffer;source.connect(analyser);analyser.connect(audioCtx.destination);
  startTime=audioCtx.currentTime-pauseTime;source.start(0,pauseTime);isPlaying=true;
  source.onended=()=>{if(isPlaying)stopAudio()};
}
function pauseAudio(){if(!source||!isPlaying)return;try{source.stop()}catch(e){}try{source.disconnect()}catch(e){}pauseTime=audioCtx.currentTime-startTime;source=null;isPlaying=false}
function stopAudio(){if(source){try{source.stop()}catch(e){}try{source.disconnect()}catch(e){}}source=null;isPlaying=false;pauseTime=0;bass=mid=high=0}
function restartAudio(){stopAudio();playAudio()}

function updateAudio(){
  if(!analyser||!frequencyData||!isPlaying){bass=lerp(bass,0,.06);mid=lerp(mid,0,.06);high=lerp(high,0,.06)}
  else{analyser.getByteFrequencyData(frequencyData);bass=getFrequencyRange(20,250);mid=getFrequencyRange(250,3500);high=getFrequencyRange(3500,12000)}
  smoothBass=lerp(smoothBass,bass,.14);smoothMid=lerp(smoothMid,mid,.14);smoothHigh=lerp(smoothHigh,high,.14);
  bassMeter.style.width=(smoothBass*100).toFixed(1)+"%";midMeter.style.width=(smoothMid*100).toFixed(1)+"%";highMeter.style.width=(smoothHigh*100).toFixed(1)+"%";
}
function getFrequencyRange(minHz,maxHz){
  if(!audioCtx||!analyser||!frequencyData)return 0;
  const nyquist=audioCtx.sampleRate/2;
  const start=Math.max(0,Math.floor(minHz/nyquist*frequencyData.length));
  const end=Math.min(frequencyData.length-1,Math.floor(maxHz/nyquist*frequencyData.length));
  let sum=0,count=0;for(let i=start;i<=end;i++){sum+=frequencyData[i];count++}
  return count?sum/count/255:0;
}

function addGraphicLayer(){
  layers.push({id:Date.now()+Math.random(),type:"graphic",mode:"mix",slices:72,rings:24,thickness:4,empty:32,noise:18,innerHole:14,rotation:Math.random()*360,sync:100,scale:82,opacity:100,seed:Math.floor(Math.random()*999999)});
  openedLayerId=null;buildUI();
}
function addFrequencyLayer(){
  layers.push({id:Date.now()+Math.random(),type:"frequency",band:"mid",style:"points",rings:18,density:240,frequency:18,amplitude:38,thickness:2,innerHole:18,rotation:Math.random()*360,sync:100,scale:86,opacity:90,reactive:100,spread:100});
  openedLayerId=null;buildUI();
}
function removeLayer(id){layers=layers.filter(layer=>layer.id!==id);openedLayerId=null;buildUI()}

function buildUI(){
  layersEl.innerHTML="";
  layers.forEach((layer,index)=>{
    const div=document.createElement("div");
    div.className="layer"+(layer.id===openedLayerId?" open":"");
    const label=layer.type==="frequency"?"Freq":"Graphic";
    div.innerHTML=`<button class="layer-head" data-open="${layer.id}"><span>${label} Layer ${index+1}</span><span>${layer.id===openedLayerId?"−":"+"}</span></button><div class="layer-body"><button class="remove" data-remove="${layer.id}">Remove</button>${layer.type==="graphic"?graphicControls(layer):frequencyControls(layer)}</div>`;
    layersEl.appendChild(div);
  });
  document.querySelectorAll("[data-open]").forEach(btn=>btn.addEventListener("click",e=>{const id=Number(e.currentTarget.dataset.open);openedLayerId=openedLayerId===id?null:id;buildUI()}));
  document.querySelectorAll("[data-remove]").forEach(btn=>btn.addEventListener("click",e=>{e.stopPropagation();removeLayer(Number(e.currentTarget.dataset.remove))}));
  document.querySelectorAll("[data-key]").forEach(input=>input.addEventListener("input",e=>{const id=Number(e.currentTarget.dataset.id);const key=e.currentTarget.dataset.key;const layer=layers.find(l=>l.id===id);if(!layer)return;layer[key]=e.currentTarget.tagName==="SELECT"?e.currentTarget.value:Number(e.currentTarget.value)}));
}

function graphicControls(layer){return `<label>Modalità<select data-id="${layer.id}" data-key="mode">${option("mix","Mix",layer.mode)}${option("arcs","Archi",layer.mode)}${option("rays","Raggi",layer.mode)}${option("dots","Punti",layer.mode)}${option("spiral","Spirale",layer.mode)}</select></label>${range(layer,"slices","Settori",8,180)}${range(layer,"rings","Anelli",2,70)}${range(layer,"thickness","Spessore",1,28)}${range(layer,"empty","Vuoti",0,95)}${range(layer,"noise","Disturbo",0,100)}${range(layer,"innerHole","Foro centrale",0,80)}${range(layer,"rotation","Rotazione layer",0,360)}${range(layer,"sync","Sync rotazione",0,200)}${range(layer,"scale","Scala",10,100)}${range(layer,"opacity","Opacità",5,100)}`}
function frequencyControls(layer){return `<label>Banda<select data-id="${layer.id}" data-key="band">${option("bass","Low",layer.band)}${option("mid","Mid",layer.band)}${option("high","High",layer.band)}</select></label><label>Stile<select data-id="${layer.id}" data-key="style">${option("wave","Onde",layer.style)}${option("bars","Barre",layer.style)}${option("points","Punti",layer.style)}</select></label>${range(layer,"rings","Onde / Anelli",1,60)}${range(layer,"density","Risoluzione",48,520)}${range(layer,"frequency","Frequenza base",1,100)}${range(layer,"amplitude","Ampiezza",0,100)}${range(layer,"thickness","Spessore",1,20)}${range(layer,"innerHole","Foro centrale",0,80)}${range(layer,"spread","Estensione",20,150)}${range(layer,"rotation","Rotazione layer",0,360)}${range(layer,"sync","Sync rotazione",0,200)}${range(layer,"scale","Scala",10,100)}${range(layer,"opacity","Opacità",5,100)}${range(layer,"reactive","Reazione audio",0,200)}`}
function range(layer,key,label,min,max){return `<label>${label}<input type="range" min="${min}" max="${max}" value="${layer[key]}" data-id="${layer.id}" data-key="${key}"></label>`}
function option(value,label,current){return `<option value="${value}" ${value===current?"selected":""}>${label}</option>`}

function animate(time){requestAnimationFrame(animate);const fps=Number(fpsLimitEl.value);const interval=1000/fps;if(time-lastFrame<interval)return;lastFrame=time;updateAudio();if(rotating)globalRotation+=.002+smoothBass*.006;draw()}
function draw(){
  ctx.setTransform(DPR,0,0,DPR,0,0);ctx.fillStyle="#050505";ctx.fillRect(0,0,W,H);
  const minSize=Math.min(W,H),baseSize=minSize*.82;
  ctx.save();ctx.translate(W/2,H/2);ctx.fillStyle="#000";ctx.beginPath();ctx.arc(0,0,baseSize/2,0,Math.PI*2);ctx.fill();
  layers.forEach(layer=>{ctx.save();ctx.rotate(globalRotation*(layer.sync/100));if(layer.type==="graphic")drawGraphicLayer(ctx,layer,minSize);else drawFrequencyLayer(ctx,layer,minSize);ctx.restore()});
  ctx.restore();
}

function drawGraphicLayer(target,layer,minSize){
  seededRandom(layer.seed);
  const size=minSize*(layer.scale/100),outer=size/2,inner=outer*(layer.innerHole/100),rings=Math.max(1,layer.rings),slices=Math.max(1,layer.slices),step=(outer-inner)/rings;
  target.save();target.rotate(toRad(layer.rotation));target.strokeStyle=`rgba(255,255,255,${layer.opacity/100})`;target.fillStyle=`rgba(255,255,255,${layer.opacity/100})`;target.lineWidth=layer.thickness;target.lineCap="butt";
  for(let r=0;r<rings;r++){const radius=inner+step*(r+.65);for(let s=0;s<slices;s++){if(rand()<layer.empty/100)continue;const angleStep=Math.PI*2/slices;let a1=angleStep*s;let a2=a1+angleStep*randRange(.32,.94);const distortion=(rand()-.5)*angleStep*2*(layer.noise/100);a1+=distortion;a2+=distortion;const mode=chooseGraphicMode(layer.mode);if(mode==="arcs"){target.beginPath();target.arc(0,0,radius,a1,a2);target.stroke()}if(mode==="rays"){target.beginPath();target.moveTo(Math.cos(a1)*(radius-step*.38),Math.sin(a1)*(radius-step*.38));target.lineTo(Math.cos(a1)*(radius+step*.2),Math.sin(a1)*(radius+step*.2));target.stroke()}if(mode==="dots"){target.beginPath();target.arc(Math.cos(a1)*radius,Math.sin(a1)*radius,layer.thickness*.58,0,Math.PI*2);target.fill()}if(mode==="spiral"){const progress=r/rings+s/slices;const a=a1+progress*Math.PI*2.4;target.beginPath();target.arc(Math.cos(a)*radius,Math.sin(a)*radius,layer.thickness*.5,0,Math.PI*2);target.fill()}}}
  target.restore();
}
function chooseGraphicMode(mode){if(mode!=="mix")return mode;const r=rand();if(r<.45)return"arcs";if(r<.7)return"rays";if(r<.88)return"dots";return"spiral"}
function drawFrequencyLayer(target,layer,minSize){
  const energy=getBandEnergy(layer.band),react=layer.reactive/100,size=minSize*(layer.scale/100),outer=size/2*(layer.spread/100),inner=outer*(layer.innerHole/100),rings=Math.max(1,layer.rings),step=(outer-inner)/rings;
  const amp=(layer.amplitude/100)*step*(1+energy*react*4),freq=layer.frequency+energy*react*70,thickness=layer.thickness+energy*react*5,density=Math.max(24,Math.floor(layer.density));
  target.save();target.rotate(toRad(layer.rotation));target.strokeStyle=`rgba(255,255,255,${layer.opacity/100})`;target.fillStyle=`rgba(255,255,255,${layer.opacity/100})`;target.lineWidth=thickness;target.lineCap="round";target.lineJoin="round";
  if(layer.style==="wave")drawWave(target,rings,density,inner,step,amp,freq);
  if(layer.style==="bars")drawBars(target,density,inner,outer,amp,freq,energy,react);
  if(layer.style==="points")drawPoints(target,rings,density,inner,step,amp,freq,thickness);
  target.restore();
}
function drawWave(target,rings,density,inner,step,amp,freq){const time=performance.now()*.001;for(let r=0;r<rings;r++){const baseRadius=inner+r*step,phase=r*.45+time;target.beginPath();for(let i=0;i<=density;i++){const a=Math.PI*2/density*i,wave=Math.sin(a*freq+phase)*amp,radius=baseRadius+wave,x=Math.cos(a)*radius,y=Math.sin(a)*radius;if(i===0)target.moveTo(x,y);else target.lineTo(x,y)}target.closePath();target.stroke()}}
function drawBars(target,density,inner,outer,amp,freq,energy,react){const time=performance.now()*.001,count=Math.max(12,Math.floor(density/2));for(let i=0;i<count;i++){const a=Math.PI*2/count*i,wave=Math.sin(a*freq+time)*.5+.5,len=amp*2+wave*amp*2+energy*react*80,r2=Math.min(outer+len,outer*1.18);target.beginPath();target.moveTo(Math.cos(a)*inner,Math.sin(a)*inner);target.lineTo(Math.cos(a)*r2,Math.sin(a)*r2);target.stroke()}}
function drawPoints(target,rings,density,inner,step,amp,freq,thickness){const time=performance.now()*.001,count=Math.max(12,Math.floor(density/3));for(let r=0;r<rings;r++){const baseRadius=inner+r*step;for(let i=0;i<count;i++){if(i%2!==r%2)continue;const a=Math.PI*2/count*i,wave=Math.sin(a*freq+r*.4+time)*amp,radius=baseRadius+wave,dot=Math.max(1,thickness*.55);target.beginPath();target.arc(Math.cos(a)*radius,Math.sin(a)*radius,dot,0,Math.PI*2);target.fill()}}}
function getBandEnergy(band){if(band==="bass")return smoothBass;if(band==="mid")return smoothMid;return smoothHigh}

function randomizeAll(){layers.forEach(layer=>{layer.rotation=Math.random()*360;layer.sync=100;if(layer.type==="graphic"){layer.seed=Math.floor(Math.random()*999999);layer.mode=["mix","arcs","rays","dots","spiral"][Math.floor(Math.random()*5)];layer.slices=Math.floor(randBetween(24,140));layer.rings=Math.floor(randBetween(8,42));layer.empty=Math.floor(randBetween(12,70))}if(layer.type==="frequency"){layer.frequency=Math.floor(randBetween(4,80));layer.amplitude=Math.floor(randBetween(10,82));layer.style=["wave","bars","points"][Math.floor(Math.random()*3)];layer.band=["bass","mid","high"][Math.floor(Math.random()*3)]}});openedLayerId=null;buildUI()}
function savePNG(){draw();const link=document.createElement("a");link.download="radial-hybrid-generator.png";link.href=canvas.toDataURL("image/png");link.click()}
function saveSVG(){const svg=buildSVG();const blob=new Blob([svg],{type:"image/svg+xml"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="radial-hybrid-generator.svg";link.click();URL.revokeObjectURL(url)}
function buildSVG(){const size=1200,cx=size/2,cy=size/2,base=980;let svg=`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">\n<rect width="100%" height="100%" fill="#050505"/>\n<g transform="translate(${cx} ${cy})">\n<circle cx="0" cy="0" r="${base/2}" fill="#000"/>\n`;layers.forEach(layer=>{const syncRotation=globalRotation*180/Math.PI*(layer.sync/100);svg+=`<g transform="rotate(${fx(syncRotation)})">\n`;if(layer.type==="graphic")svg+=buildGraphicSVG(layer,base);if(layer.type==="frequency")svg+=buildFrequencySVG(layer,base);svg+=`</g>\n`});svg+=`</g>\n</svg>`;return svg}
function buildGraphicSVG(layer,base){seededRandom(layer.seed);const size=base*(layer.scale/100),outer=size/2,inner=outer*(layer.innerHole/100),rings=Math.max(1,layer.rings),slices=Math.max(1,layer.slices),step=(outer-inner)/rings;let svg=`<g transform="rotate(${fx(layer.rotation)})" opacity="${layer.opacity/100}">\n`;for(let r=0;r<rings;r++){const radius=inner+step*(r+.65);for(let s=0;s<slices;s++){if(rand()<layer.empty/100)continue;const angleStep=Math.PI*2/slices;let a1=angleStep*s,a2=a1+angleStep*randRange(.32,.94);const distortion=(rand()-.5)*angleStep*2*(layer.noise/100);a1+=distortion;a2+=distortion;const mode=chooseGraphicMode(layer.mode);if(mode==="arcs")svg+=svgArc(radius,a1,a2,layer.thickness);if(mode==="rays"){const x1=Math.cos(a1)*(radius-step*.38),y1=Math.sin(a1)*(radius-step*.38),x2=Math.cos(a1)*(radius+step*.2),y2=Math.sin(a1)*(radius+step*.2);svg+=`<line x1="${fx(x1)}" y1="${fx(y1)}" x2="${fx(x2)}" y2="${fx(y2)}" stroke="#fff" stroke-width="${layer.thickness}" stroke-linecap="butt"/>\n`}if(mode==="dots"||mode==="spiral"){let a=a1;if(mode==="spiral"){const progress=r/rings+s/slices;a+=progress*Math.PI*2.4}const x=Math.cos(a)*radius,y=Math.sin(a)*radius;svg+=`<circle cx="${fx(x)}" cy="${fx(y)}" r="${fx(layer.thickness*.58)}" fill="#fff"/>\n`}}}svg+=`</g>\n`;return svg}
function buildFrequencySVG(layer,base){const energy=getBandEnergy(layer.band),react=layer.reactive/100,size=base*(layer.scale/100),outer=size/2*(layer.spread/100),inner=outer*(layer.innerHole/100),rings=Math.max(1,layer.rings),step=(outer-inner)/rings,amp=(layer.amplitude/100)*step*(1+energy*react*4),freq=layer.frequency+energy*react*70,thickness=layer.thickness+energy*react*5,density=Math.max(24,Math.floor(layer.density));let svg=`<g transform="rotate(${fx(layer.rotation)})" opacity="${layer.opacity/100}" fill="none" stroke="#fff" stroke-width="${fx(thickness)}" stroke-linecap="round" stroke-linejoin="round">\n`;if(layer.style==="wave"){for(let r=0;r<rings;r++){const baseRadius=inner+r*step,phase=r*.45;let d="";for(let i=0;i<=density;i++){const a=Math.PI*2/density*i,wave=Math.sin(a*freq+phase)*amp,radius=baseRadius+wave,x=Math.cos(a)*radius,y=Math.sin(a)*radius;d+=i===0?`M ${fx(x)} ${fx(y)} `:`L ${fx(x)} ${fx(y)} `}svg+=`<path d="${d}Z"/>\n`}}if(layer.style==="bars"){const count=Math.max(12,Math.floor(density/2));for(let i=0;i<count;i++){const a=Math.PI*2/count*i,wave=Math.sin(a*freq)*.5+.5,len=amp*2+wave*amp*2+energy*react*80,r2=Math.min(outer+len,outer*1.18);svg+=`<line x1="${fx(Math.cos(a)*inner)}" y1="${fx(Math.sin(a)*inner)}" x2="${fx(Math.cos(a)*r2)}" y2="${fx(Math.sin(a)*r2)}"/>\n`}}if(layer.style==="points"){svg=svg.replace('fill="none" ',`fill="#fff" `).replace(' stroke="#fff"',' stroke="none"');const count=Math.max(12,Math.floor(density/3));for(let r=0;r<rings;r++){const baseRadius=inner+r*step;for(let i=0;i<count;i++){if(i%2!==r%2)continue;const a=Math.PI*2/count*i,wave=Math.sin(a*freq+r*.4)*amp,radius=baseRadius+wave;svg+=`<circle cx="${fx(Math.cos(a)*radius)}" cy="${fx(Math.sin(a)*radius)}" r="${fx(Math.max(1,thickness*.55))}"/>\n`}}}svg+=`</g>\n`;return svg}
function svgArc(radius,a1,a2,thickness){const x1=Math.cos(a1)*radius,y1=Math.sin(a1)*radius,x2=Math.cos(a2)*radius,y2=Math.sin(a2)*radius,largeArc=Math.abs(a2-a1)>Math.PI?1:0;return `<path d="M ${fx(x1)} ${fx(y1)} A ${fx(radius)} ${fx(radius)} 0 ${largeArc} 1 ${fx(x2)} ${fx(y2)}" fill="none" stroke="#fff" stroke-width="${thickness}" stroke-linecap="butt"/>\n`}
function seededRandom(seed){randomSeedValue=seed||1}
function rand(){const x=Math.sin(randomSeedValue++)*10000;return x-Math.floor(x)}
function randRange(min,max){return min+rand()*(max-min)}
function randBetween(min,max){return min+Math.random()*(max-min)}
function lerp(a,b,t){return a+(b-a)*t}
function toRad(deg){return deg*Math.PI/180}
function fx(n){return Number(n).toFixed(2)}
