import * as THREE from './vendor/three.module.js';

const scene = new THREE.Scene();
scene.background = null;
scene.fog = new THREE.Fog(0x09141a, 90, 520);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, .1, 800);
camera.position.set(0, 21, 25);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = true;
document.querySelector('#scene').appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x9ec5d3, 0x1d2428, 2.2));
const sun = new THREE.DirectionalLight(0xffdec0, 3.2);
sun.position.set(-100, 180, 80); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left=-110; sun.shadow.camera.right=110; sun.shadow.camera.top=150; sun.shadow.camera.bottom=-150; sun.shadow.bias=-0.00025; scene.add(sun);
const neon = new THREE.PointLight(0x45d4d4, 12, 100); neon.position.set(0, 22, 12); scene.add(neon);

const world = new THREE.Group(); scene.add(world);
const platforms = [];
const checkpoints = [];
const obstacles = [];
const keys = {};
const clock = new THREE.Clock();
const PROGRESS_KEY = 'trace-dachlaeufer-checkpoint';
let player, bodyParts, pursuer, pursuerParts, lastCheckpoint = new THREE.Vector3(-7.2, 14.1, 16), checkpointIndex = 1, attempts = 1;
let velocity = new THREE.Vector3(), yaw = 0, grounded = true, jumpCount = 0, coyote = 0, sprint = false, finish = false, runToggle = false;
let hitStun = 0, obstacleCooldown = 0;

function noiseTexture(base, variation, seed) { const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const context=canvas.getContext('2d');let state=seed;for(let y=0;y<256;y+=2)for(let x=0;x<256;x+=2){state=(state*1664525+1013904223)>>>0;const n=(state/4294967295-.5)*variation;const shade=Math.max(0,Math.min(255,base+n));context.fillStyle=`rgb(${shade},${shade},${shade})`;context.fillRect(x,y,2,2);}const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.repeat.set(3,3);texture.anisotropy=renderer.capabilities.getMaxAnisotropy();return texture; }
const concreteTexture=noiseTexture(155,34,4811);
const roofTexture=noiseTexture(119,42,9871);
const mats = {
  roof: new THREE.MeshStandardMaterial({ color:0xc5d6d8, map:roofTexture, transparent:true, opacity:0, depthWrite:false, side:THREE.DoubleSide, roughness:.58, metalness:.12 }),
  islandRock: new THREE.MeshStandardMaterial({ color:0xaabcc0, map:concreteTexture, transparent:true, opacity:.2, depthWrite:false, side:THREE.DoubleSide, roughness:.78, metalness:.05 }),
  concrete: new THREE.MeshStandardMaterial({ color:0xb0b3aa, map:concreteTexture, roughness:.93 }),
  asphalt: new THREE.MeshStandardMaterial({ color:0x141d20, roughness:.95 }),
  window: new THREE.MeshStandardMaterial({ color:0x78969a, emissive:0x143c44, emissiveIntensity:.8, roughness:.2, metalness:.25 }),
  amber: new THREE.MeshStandardMaterial({ color:0xffb05a, emissive:0x6a3218, emissiveIntensity:.8 }),
  lime: new THREE.MeshStandardMaterial({ color:0xd8ff3e, emissive:0x5c7e10, emissiveIntensity:.8 }),
  skin: new THREE.MeshStandardMaterial({ color:0x9a6049, roughness:.7 }),
  jacket: new THREE.MeshStandardMaterial({ color:0x182b31, roughness:.62, metalness:.1 }),
  jacket2: new THREE.MeshStandardMaterial({ color:0xc9d1c7, roughness:.5 }),
  chaser: new THREE.MeshStandardMaterial({ color:0xff6538, emissive:0x702012, emissiveIntensity:.65, roughness:.62 }),
  shoe: new THREE.MeshStandardMaterial({ color:0x0b1215, roughness:.8 }),
};
function box(name, x,y,z, sx,sy,sz, material, cast=false) { const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),material);m.name=name;m.position.set(x,y,z);m.castShadow=cast;m.receiveShadow=true;world.add(m);return m; }
const islandCoreGeometry=new THREE.CylinderGeometry(.9,.08,1,7,1,false);
const islandFragmentGeometry=new THREE.DodecahedronGeometry(1,0);
const islandEdgeMaterial=new THREE.LineBasicMaterial({color:0xc6f3ff,transparent:true,opacity:.38,depthWrite:false,toneMapped:false});
function addPlatform(x,y,z,w,d,label='') { const thickness=.2;const p=box('ISLAND-TOP',x,y,z,w,thickness,d,mats.roof,true);p.renderOrder=2;const edge=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w,thickness,d)),islandEdgeMaterial);edge.name='ISLAND-EDGE';edge.position.set(x,y,z);edge.renderOrder=3;world.add(edge);const coreHeight=2+Math.min(w,d)*.16;const core=new THREE.Mesh(islandCoreGeometry,mats.islandRock);core.name='FLOATING-ISLAND';core.position.set(x,y-thickness/2-coreHeight/2,z);core.scale.set(w*.58,coreHeight,d*.58);core.rotation.y=((Math.round(Math.abs(x*13+z*7))%8)/8)*Math.PI;core.castShadow=true;core.receiveShadow=true;core.renderOrder=1;world.add(core);const fragmentScale=Math.max(1.2,Math.min(w,d)*.16);for(let i=0;i<2;i++){const angle=i*Math.PI+((Math.round(Math.abs(x*9+z*3))%10)/10);const fragment=new THREE.Mesh(islandFragmentGeometry,mats.islandRock);fragment.name='ISLAND-ROCK';fragment.position.set(x+Math.cos(angle)*w*.3,y-coreHeight*.72,z+Math.sin(angle)*d*.3);fragment.scale.set(fragmentScale,fragmentScale*.72,fragmentScale);fragment.rotation.set(angle*.3,angle,angle*.2);fragment.castShadow=true;fragment.receiveShadow=true;fragment.renderOrder=1;world.add(fragment);}platforms.push({minX:x-w/2,maxX:x+w/2,minZ:z-d/2,maxZ:z+d/2,y:y+thickness/2,mesh:p,label});return p; }
function building(x,z,w,d,h, lit=false) { box('BUILDING',x,h/2,z,w,h,d,mats.concrete); box('ROOFLINE',x,h-.6,z,w+.35,.45,d+.35,mats.concrete); for(let floor=7;floor<h-2;floor+=6) for(let side=-1;side<=1;side+=2) { for(let i=-w/2+2;i<w/2-1;i+=4) { const win=box('WINDOW',x+i,floor,z+side*(d/2+.04),1.45,1.2,.08,lit?mats.amber:mats.window); win.castShadow=false; const sill=box('SILL',x+i,floor-.68,z+side*(d/2+.09),1.6,.12,.2,mats.concrete);sill.castShadow=false; } } for(let i=0;i<2;i++){const unit=box('ROOFTOP-HVAC',x+(i-.5)*w*.35,h+.25,z,.95,.5,.8,mats.concrete);unit.castShadow=true;const vent=box('VENT',unit.position.x,h+.53,z,.62,.12,.52,mats.shoe);vent.castShadow=true;} }
function addObstacle(platform,index) { const [x,y,z,w]=platform; const surface=y+.1; const pattern=index%8;
if(pattern===0){const width=Math.min(4.4,w*.72),height=.82;box('PARKOUR-BAR',x,surface+height-.12,z,width,.24,.42,mats.amber,true);for(const side of [-1,1])box('PARKOUR-POST',x+side*(width/2-.12),surface+height/2,z,.24,height,.42,mats.chaser,true);obstacles.push({x,y:surface,z,halfX:width/2,halfZ:.42,height});}
else if(pattern===2){const side=index%4===2?1:-1,size=1.35,height=1.55,offset=Math.min(1.7,w*.22);box('PARKOUR-CRATE',x+side*offset,surface+height/2,z,size,height,size,mats.amber,true);obstacles.push({x:x+side*offset,y:surface,z,halfX:size/2,halfZ:size/2,height});}
else if(pattern===4){const width=Math.min(3.2,w*.5),height=.48;for(const zOffset of [-.9,.9]){box('PARKOUR-HURDLE',x,surface+height/2,z+zOffset,width,height,.3,mats.chaser,true);obstacles.push({x,y:surface,z:z+zOffset,halfX:width/2,halfZ:.3,height});}}
else{const offset=Math.min(2.1,w*.3),height=1.25;for(const side of [-1,1]){const postX=x+side*offset;const bollard=new THREE.Mesh(new THREE.ConeGeometry(.38,height,8),mats.amber);bollard.name='PARKOUR-BOLLARD';bollard.position.set(postX,surface+height/2,z);bollard.castShadow=true;bollard.receiveShadow=true;world.add(bollard);obstacles.push({x:postX,y:surface,z,halfX:.4,halfZ:.4,height});}} }
function streetLamp(x,y,z) { const pole=box('LAMP',x,y/2,z,.14,y,.14,mats.shoe); const glow=new THREE.Mesh(new THREE.SphereGeometry(.24,8,8),mats.amber);glow.position.set(x,y,z);world.add(glow); }

const levelCount = 80;
const jumpsPerLevel = 5;
const route = [[-7.2,14,16,9.5,10,'START']];
let routeX = -7.2;
let routeY = 14;
let routeZ = 16;
for(let level=1;level<=levelCount;level++){
  const difficulty=(level-1)/(levelCount-1);
  for(let step=1;step<=jumpsPerLevel;step++){
    const jumpNumber=(level-1)*jumpsPerLevel+step;
    const side=jumpNumber%2===1?1:-1;
    const phase=jumpNumber*1.91;
    const halfSpan=7.2-difficulty*1.4+Math.sin(phase)*.12;
    routeX=side*halfSpan;
    routeY+=.04+difficulty*.12;
    routeZ-=8+difficulty*.8;
    const width=8-difficulty*2;
    const depth=7.8-difficulty*1.2;
    const isLevelEnd=step===jumpsPerLevel;
    route.push([routeX,routeY,routeZ,width,depth,isLevelEnd?`LEVEL ${String(level).padStart(2,'0')}`:'']);
  }
}
route.forEach((p,i)=>{
  addPlatform(...p);
  if(i>2&&i%2===0)addObstacle(p,i);
  if(i>0&&i%jumpsPerLevel===0){
    const level=i/jumpsPerLevel;
    checkpoint(level,p[0],p[1]+1.2,p[2],p[5]);
  }
});
const goalPosition=new THREE.Vector3(route[route.length-1][0],route[route.length-1][1]+.1,route[route.length-1][2]);
const goalDistance=Math.round((route[0][2]-route[route.length-1][2])*1.7);
document.querySelector('#goal-distance').textContent=`ZIEL: ${goalDistance} M`;
document.querySelector('#checkpoint-name').textContent=`${levelCount} LEVEL // ${levelCount*jumpsPerLevel} SPRÜNGE`;
const savedCheckpointIndex=Number.parseInt(localStorage.getItem(PROGRESS_KEY),10);
if(Number.isInteger(savedCheckpointIndex)){
  checkpointIndex=THREE.MathUtils.clamp(savedCheckpointIndex,1,levelCount+1);
  const savedCheckpoint=checkpoints.find(c=>c.userData.level+1===checkpointIndex);
  if(savedCheckpoint){
    lastCheckpoint.set(savedCheckpoint.position.x,savedCheckpoint.position.y-1.1,savedCheckpoint.position.z);
    document.querySelector('#checkpoint').textContent=String(checkpointIndex).padStart(2,'0');
    document.querySelector('#checkpoint-name').textContent=`${savedCheckpoint.userData.label} GESCHAFFT`;
  }
}

function checkpoint(level,x,y,z,label) { const group=new THREE.Group(); group.position.set(x,y,z); const ring=new THREE.Mesh(new THREE.TorusGeometry(2.1,.09,8,32),mats.lime); ring.rotation.x=Math.PI/2; group.add(ring); const post=new THREE.Mesh(new THREE.BoxGeometry(.1,3,.1),mats.lime); post.position.y=-1.5;group.add(post); group.userData={level,label,baseY:y};world.add(group);checkpoints.push(group); }
function makePlayer() { const root=new THREE.Group();root.position.copy(lastCheckpoint);world.add(root);const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.48,1.05,8,14),mats.jacket);torso.position.y=1.35;torso.castShadow=true;root.add(torso);const neck=new THREE.Mesh(new THREE.CylinderGeometry(.13,.16,.2,10),mats.skin);neck.position.y=2.1;root.add(neck);const head=new THREE.Mesh(new THREE.SphereGeometry(.34,18,14),mats.skin);head.position.y=2.43;head.scale.set(.9,1.08,.95);head.castShadow=true;root.add(head);const hair=new THREE.Mesh(new THREE.SphereGeometry(.36,14,10,0,Math.PI*2,0,Math.PI*.48),mats.shoe);hair.position.set(0,2.6,0);root.add(hair);const arms=[],legs=[];for(const side of [-1,1]){const arm=new THREE.Group();arm.position.set(side*.48,1.82,0);const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.62,6,10),mats.jacket);sleeve.position.y=-.42;sleeve.rotation.z=-side*.12;sleeve.castShadow=true;arm.add(sleeve);const hand=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),mats.skin);hand.position.set(0,-.82,0);arm.add(hand);root.add(arm);arms.push(arm);const leg=new THREE.Group();leg.position.set(side*.2,.9,0);const trousers=new THREE.Mesh(new THREE.CapsuleGeometry(.18,.68,6,10),mats.jacket2);trousers.position.y=-.42;trousers.castShadow=true;leg.add(trousers);const shoe=new THREE.Mesh(new THREE.BoxGeometry(.3,.18,.55),mats.shoe);shoe.position.set(0,-.84,-.12);shoe.castShadow=true;leg.add(shoe);root.add(leg);legs.push(leg);}bodyParts={torso,head,arms,legs};return root; }
function makePursuer() { const root=new THREE.Group();const torso=new THREE.Mesh(new THREE.CapsuleGeometry(.48,1.05,8,14),mats.chaser);torso.position.y=1.35;root.add(torso);const head=new THREE.Mesh(new THREE.SphereGeometry(.34,16,12),mats.skin);head.position.y=2.43;root.add(head);const hair=new THREE.Mesh(new THREE.SphereGeometry(.36,12,8,0,Math.PI*2,0,Math.PI*.48),mats.shoe);hair.position.y=2.6;root.add(hair);const arms=[],legs=[];for(const side of [-1,1]){const arm=new THREE.Mesh(new THREE.CapsuleGeometry(.14,.62,6,10),mats.chaser);arm.position.set(side*.52,1.4,0);root.add(arm);arms.push(arm);const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.18,.68,6,10),mats.jacket2);leg.position.set(side*.2,.48,0);root.add(leg);legs.push(leg);}world.add(root);return{root,arms,legs}; }
player=makePlayer();
pursuerParts=makePursuer();pursuer=pursuerParts.root;pursuer.position.copy(player.position).add(new THREE.Vector3(1.3,0,8.5));

function respawn() { player.position.copy(lastCheckpoint); velocity.set(0,0,0); grounded=true; runToggle=false; jumpCount=0; hitStun=0; obstacleCooldown=0;pursuer.position.copy(player.position).add(new THREE.Vector3(1.3,0,8.5));attempts++; document.querySelector('#attempts').textContent=String(attempts).padStart(2,'0'); document.querySelector('#status').textContent='ANGEHALTEN'; notify('RESPAWN', 'Sicher auf dem letzten Kontrollpunkt'); }
function notify(title, sub) { const m=document.querySelector('#message');m.querySelector('strong').textContent=title;m.querySelector('small').textContent=sub;m.classList.remove('hidden');clearTimeout(notify.timer);notify.timer=setTimeout(()=>m.classList.add('hidden'),2200); }
function updateCheckpoint() { checkpoints.forEach(c=>{ if(player.position.distanceTo(c.position)<4 && c.userData.level+1>checkpointIndex){ checkpointIndex=c.userData.level+1; lastCheckpoint.set(c.position.x,c.position.y-1.1,c.position.z); localStorage.setItem(PROGRESS_KEY,String(checkpointIndex)); document.querySelector('#checkpoint').textContent=String(checkpointIndex).padStart(2,'0'); document.querySelector('#checkpoint-name').textContent=`${c.userData.label} GESCHAFFT`; notify(`${c.userData.label} GESCHAFFT`,'Checkpoint gespeichert'); } }); }
function jump() { if(grounded || jumpCount < 2) { velocity.y=13; grounded=false; jumpCount++; } }

function update(dt) { sprint=keys.ShiftLeft||keys.ShiftRight;hitStun=Math.max(0,hitStun-dt);obstacleCooldown=Math.max(0,obstacleCooldown-dt);const backward=keys.KeyH;const keySteer=THREE.MathUtils.clamp((keys.KeyD?1:0)-(keys.KeyA?1:0)-(keys.AltLeft?1:0)+(keys.AltRight?1:0),-1,1);const movingBackward=backward;const movingForward=runToggle&&!backward;const moving=movingBackward||movingForward;if(!moving&&keySteer)yaw-=keySteer*1.8*dt;const steer=movingForward?keySteer:0;const input=new THREE.Vector3(steer,0,movingBackward?1:movingForward?-1:0);
if(input.lengthSq()>0)input.normalize();
const speed=(sprint?15:9)*(hitStun>0?.28:1);
const forward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
const right=new THREE.Vector3(Math.cos(yaw),0,Math.sin(yaw));
const dir=forward.clone().multiplyScalar(-input.z).add(right.multiplyScalar(input.x));
if(moving){
velocity.x=THREE.MathUtils.damp(velocity.x,dir.x*speed,10,dt);
velocity.z=THREE.MathUtils.damp(velocity.z,dir.z*speed,10,dt);
} else {
velocity.x=0;
velocity.z=0;
}
if(moving)player.rotation.y=THREE.MathUtils.damp(player.rotation.y,Math.atan2(dir.x,dir.z),10,dt);else player.rotation.y=THREE.MathUtils.damp(player.rotation.y,yaw,10,dt);
if((keys.Space||keys.KeyZ)&&grounded){jump();keys.Space=false;keys.KeyZ=false;}const previousY=player.position.y;
velocity.y-=32*dt;
player.position.addScaledVector(velocity,dt);
grounded=false;
for(const p of platforms){
const insideX=player.position.x>p.minX-.25&&player.position.x<p.maxX+.25;
const insideZ=player.position.z>p.minZ-.25&&player.position.z<p.maxZ+.25;
const crossedTop=previousY>=p.y-.15&&player.position.y<=p.y+.35;
if(insideX&&insideZ&&velocity.y<=0&&crossedTop){
player.position.y=p.y;
velocity.y=0;
grounded=true;
jumpCount=0;
break;
}}
coyote=grounded?.12:Math.max(0,coyote-dt);
if(player.position.y<2||Math.abs(player.position.x)>80||!Number.isFinite(player.position.y))respawn();
updateCheckpoint();
if(obstacleCooldown===0){for(const obstacle of obstacles){const inFootprint=Math.abs(player.position.x-obstacle.x)<obstacle.halfX+.35&&Math.abs(player.position.z-obstacle.z)<obstacle.halfZ+.35;const hitsHeight=player.position.y<obstacle.y+obstacle.height+.12&&player.position.y>obstacle.y-.25;if(inFootprint&&hitsHeight){hitStun=.8;obstacleCooldown=1.05;notify('HINDERNIS!', 'Ausweichen oder rechtzeitig springen');break;}}}
const chaseForward=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));const chaseRight=new THREE.Vector3(Math.cos(yaw),0,Math.sin(yaw));const chaseTarget=player.position.clone().addScaledVector(chaseForward,-1.8).addScaledVector(chaseRight,1);const chaseDelta=chaseTarget.sub(pursuer.position);const chaseSpeed=sprint&&moving?12:8.8;if(chaseDelta.length()>chaseSpeed*dt)pursuer.position.addScaledVector(chaseDelta.normalize(),chaseSpeed*dt);else pursuer.position.copy(player.position.clone().addScaledVector(chaseForward,-1.8).addScaledVector(chaseRight,1));pursuer.lookAt(player.position.x,pursuer.position.y+1,player.position.z);
const chaseDistance=pursuer.position.distanceTo(player.position);const danger=Math.round(THREE.MathUtils.clamp((8-chaseDistance)/6.2,0,1)*100);document.querySelector('#chase-fill').style.width=`${danger}%`;document.querySelector('#chase-meter').classList.toggle('danger',danger>65);
if(chaseDistance<2.15&&!finish){respawn();notify('ERWISCHT!', 'Der Verfolger hat dich eingeholt');}
if(grounded&&player.position.distanceTo(goalPosition)<4&&!finish){finish=true;runToggle=false;notify('KAMPAGNE GESCHAFFT',`Alle ${levelCount} Level bezwungen`);}
document.querySelector('#distance').textContent=String(Math.min(goalDistance,Math.max(0,Math.round((route[0][2]-player.position.z)*1.7)))).padStart(3,'0');
document.querySelector('.speed-lines').classList.toggle('on',sprint&&moving);
const phase=performance.now()*.012;
for(let i=0;i<2;i++){
const swing=moving&&grounded?Math.sin(phase+i*Math.PI):0;
bodyParts.arms[i].rotation.x=THREE.MathUtils.damp(bodyParts.arms[i].rotation.x,swing*.55,10,dt);
bodyParts.legs[i].rotation.x=THREE.MathUtils.damp(bodyParts.legs[i].rotation.x,-swing*.48,10,dt);
}bodyParts.torso.position.y=1.35+(moving&&grounded?Math.abs(Math.sin(phase))*.04:0);
for(let i=0;i<2;i++){const swing=moving?Math.sin(phase+i*Math.PI):0;pursuerParts.arms[i].rotation.x=swing*.45;pursuerParts.legs[i].rotation.x=-swing*.4;}
document.querySelector('#run-toggle').setAttribute('aria-pressed',String(runToggle));
document.querySelector('#run-toggle').textContent=runToggle?'STOP':'LAUF'; }
function cameraUpdate(dt){ const target=player.position.clone().add(new THREE.Vector3(0,1.25,0)); const camOffset=new THREE.Vector3(0,5.5,10).applyAxisAngle(new THREE.Vector3(0,1,0),yaw); camera.position.lerp(target.clone().add(camOffset),1-Math.pow(.001,dt)); camera.lookAt(target); }
function animate(){const dt=Math.min(clock.getDelta(),.04);update(dt);cameraUpdate(dt);checkpoints.forEach((c,i)=>{c.rotation.z+=dt*(i%2?-.7:.7);c.position.y=c.userData.baseY+Math.sin(performance.now()*.002+i)*.12;});renderer.render(scene,camera);const steering=keys.KeyA||keys.KeyD||keys.AltLeft||keys.AltRight;document.querySelector('#status').textContent=keys.KeyH?'RÜCKWÄRTS':runToggle?(steering?'LÄUFT':'LAUFBEREIT'):'ANGEHALTEN';}
addEventListener('keydown',e=>{const code=e.key==='AltGraph'?'AltRight':e.code;if(['KeyW','KeyH','KeyA','KeyD','AltLeft','AltRight','ArrowUp','ArrowLeft','ArrowRight','Space','KeyZ','ShiftLeft','ShiftRight','KeyR'].includes(code))e.preventDefault();if((code==='KeyW'||code==='ArrowUp')&&!keys.KeyW){runToggle=!runToggle;keys.KeyW=true;}else keys[code]=true;if(code==='Space'||code==='KeyZ')jump();if(code==='KeyR')respawn();});addEventListener('keyup',e=>{const code=e.key==='AltGraph'?'AltRight':e.code;if(code==='KeyW'||code==='ArrowUp')keys.KeyW=false;else keys[code]=false;});addEventListener('blur',()=>{for(const code in keys)keys[code]=false;});document.querySelector('#run-toggle').addEventListener('click',()=>{runToggle=!runToggle;});renderer.domElement.addEventListener('mousedown',e=>{if(e.button===0){e.preventDefault();jump();document.body.focus();}});addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
notify('BEREIT','Alt links, Alt Gr rechts; Linksklick springt');renderer.setAnimationLoop(animate);
