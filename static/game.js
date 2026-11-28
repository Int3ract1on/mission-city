

(() => {
"use strict";

const DATA = window.GAME_DATA || {};

const DEFAULT_HEROES = [
["Nova","Explorer","#55d6ff",1.10],
["Blaze","Racer","#ff554f",1.20],
["Pixel","Engineer","#a78bfa",1.00],
["Atlas","Builder","#f59e0b",0.95],
["Luna","Medic","#f9a8d4",1.00],
["Rex","Guard","#94a3b8",1.05],
["Echo","Scout","#34d399",1.15],
["Zed","Pilot","#facc15",1.15],
["Mira","Scientist","#c084fc",1.00],
["Bolt","Mechanic","#fb923c",1.10],
["Frost","Survivor","#7dd3fc",1.00],
["Vega","Captain","#e879f9",1.05],
["Cobra","Tracker","#a3e635",1.15],
["Kite","Courier","#38bdf8",1.20],
["Orion","Miner","#d4d4d8",0.95],
["Juno","Farmer","#86efac",1.00],
["Drift","Driver","#f87171",1.20],
["Sage","Hacker","#4ade80",1.05],
["Titan","Heavy","#cbd5e1",0.90],
["Skye","Aviator","#60a5fa",1.15],
["Ash","Firefighter","#f97316",1.05],
["Iris","Artist","#e879f9",1.00],
["Ghost","Infiltrator","#a1a1aa",1.15],
["Chief","Leader","#fbbf24",1.00],
["Comet","Athlete","#22d3ee",1.20],
["Dune","Nomad","#d6a77a",1.00],
["Storm","Rescue","#818cf8",1.10],
["Chip","Inventor","#2dd4bf",1.00],
["Raven","Detective","#64748b",1.05],
["Sunny","Helper","#fde047",1.00]
].map((h,i)=>({
 id:i,name:h[0],role:h[1],color:h[2],speed:h[3]
}));

const HEROES = Array.isArray(DATA.heroes) && DATA.heroes.length
 ? DATA.heroes
 : DEFAULT_HEROES;

const MODES = Array.isArray(DATA.modes) && DATA.modes.length
 ? DATA.modes
 : [
  {id:"exploration",name:"Изследване"},
  {id:"delivery",name:"Доставка"},
  {id:"rescue",name:"Спасителна мисия"},
  {id:"construction",name:"Строителство"},
  {id:"racing",name:"Състезание"},
  {id:"survival",name:"Оцеляване"}
 ];
const $ = id => document.getElementById(id);

const host = $("gameCanvas");
if (!host) return;

const THREE = window.THREE;

if (!THREE) {
  $("status").textContent = "Грешка при зареждане на Three.js.";
  return;
}

const GLTFLoader = THREE.GLTFLoader;
const SkeletonUtils = window.SkeletonUtils;

let socket=null, roomCode=null, myId=null, joined=false;
let scene,camera,renderer,clock;
let localFigure=null, localVehicleId=null, nearbyVehicleId=null;
let initialPositionSet=false;

const figures=new Map();
const cars=new Map();
const keys={};
const walkInput={x:0,z:0};
const carInput={steer:0,throttle:0};
const carPhysics={speed:0};

let cameraAngle=0,cameraPitch=0.18;
let running=false,gas=false,brake=false;
let joystickPointer=null,lookPointer=null;
let lastLookX=0,lastLookY=0,lastSend=0;
let lastX=999,lastZ=999;

const ROLE_STYLE={
 Explorer:["#55d6ff","#263b48","cap"],
 Racer:["#ff554f","#252b3b","helmet"],
 Engineer:["#a78bfa","#303047","goggles"],
 Builder:["#f59e0b","#493b26","hardhat"],
 Medic:["#f9a8d4","#dce5ee","medical"],
 Guard:["#94a3b8","#202c40","cap"],
 Scout:["#34d399","#263d31","hood"],
 Pilot:["#facc15","#26334a","pilot"],
 Scientist:["#c084fc","#e3e7ed","goggles"],
 Mechanic:["#fb923c","#3d3030","cap"],
 Survivor:["#7dd3fc","#34414b","hood"],
 Captain:["#e879f9","#27334a","captain"],
 Tracker:["#a3e635","#35432b","ranger"],
 Courier:["#38bdf8","#263b50","helmet"],
 Miner:["#d4d4d8","#353535","lamp"],
 Farmer:["#86efac","#37452d","straw"],
 Driver:["#f87171","#3a2930","racer"],
 Hacker:["#4ade80","#202c2b","hood"],
 Heavy:["#cbd5e1","#30343b","armor"],
 Aviator:["#60a5fa","#29394b","pilot"],
 Firefighter:["#f97316","#493020","fire"],
 Artist:["#e879f9","#493047","beret"],
 Infiltrator:["#a1a1aa","#20202b","ninja"],
 Leader:["#fbbf24","#413b27","cap"],
 Athlete:["#22d3ee","#243c4b","sport"],
 Nomad:["#d6a77a","#463b2d","hood"],
 Rescue:["#818cf8","#30344b","rescue"],
 Inventor:["#2dd4bf","#253c3a","goggles"],
 Detective:["#64748b","#292e3a","detective"],
 Helper:["#fde047","#44412b","cap"]
};

/* 3D МОДЕЛИ */

const modelLoader=GLTFLoader?new GLTFLoader():null;
const modelCache={male:null,female:null};
const modelLoading={male:false,female:false};
const modelErrors={male:false,female:false};

function loadCharacterModel(gender,callback) {
 const type=gender==="female"?"female":"male";

 if(modelCache[type]) {
  callback(modelCache[type]);
  return;
 }

 if(!modelLoader) {
  modelErrors[type]=true;
  return;
 }

 if(modelLoading[type]) {
  const wait=setInterval(()=>{
   if(modelCache[type]||modelErrors[type]) {
    clearInterval(wait);
    if(modelCache[type]) callback(modelCache[type]);
   }
  },100);
  return;
 }

 modelLoading[type]=true;

 const path=type==="female"
  ?"/static/models/Superhero_Female_FullBody.gltf"
  :"/static/models/Superhero_Male_FullBody.gltf";

 modelLoader.load(
  path,
  gltf=>{
   modelCache[type]=gltf;
   modelLoading[type]=false;
   callback(gltf);
  },
  undefined,
  error=>{
   console.error("Неуспешно зареждане на модел:",path,error);
   modelLoading[type]=false;
   modelErrors[type]=true;
  }
 );
}

function prepareCharacterModel(gltf) {
 const source=gltf.scene;
 const model=SkeletonUtils
  ?SkeletonUtils.clone(source)
  :source.clone(true);

 model.traverse(obj=>{
  if(obj.isMesh) {
   obj.castShadow=true;
   obj.receiveShadow=true;
   if(obj.material) {
    if(Array.isArray(obj.material)) {
     obj.material=obj.material.map(m=>m.clone());
    } else {
     obj.material=obj.material.clone();
    }
   }
  }
 });

 const box=new THREE.Box3().setFromObject(model);
 const size=new THREE.Vector3();
 const center=new THREE.Vector3();
 box.getSize(size);
 box.getCenter(center);

 const targetHeight=2.2;
 const scale=targetHeight/(size.y||2);

 model.scale.setScalar(scale);
 model.position.x=-center.x*scale;
 model.position.z=-center.z*scale;
 model.position.y=-box.min.y*scale;

 return model;
}

function collectBones(model) {
 const bones={leftLeg:null,rightLeg:null,leftArm:null,rightArm:null};

 model.traverse(obj=>{
  if(!obj.isBone) return;
  const n=obj.name.toLowerCase();

  if(!bones.leftLeg && /(thigh|upperleg|upleg|leg_l|leftleg)/.test(n))
   bones.leftLeg=obj;

  if(!bones.rightLeg && /(thigh|upperleg|upleg|leg_r|rightleg)/.test(n) && obj!==bones.leftLeg)
   bones.rightLeg=obj;

  if(!bones.leftArm && /(upperarm|arm_l|leftarm)/.test(n))
   bones.leftArm=obj;

  if(!bones.rightArm && /(upperarm|arm_r|rightarm)/.test(n) && obj!==bones.leftArm)
   bones.rightArm=obj;
 });

 return bones;
}

/* МАТЕРИАЛИ И ФИГУРИ */

const MAT=(color,metalness=0,roughness=0.75)=>
 new THREE.MeshStandardMaterial({color,metalness,roughness});

function mesh(parent,geometry,material,x=0,y=0,z=0) {
 const m=new THREE.Mesh(geometry,material);
 m.position.set(x,y,z);
 m.castShadow=true;
 m.receiveShadow=true;
 parent.add(m);
 return m;
}

function box(parent,material,x,y,z,sx,sy,sz) {
 return mesh(parent,new THREE.BoxGeometry(sx,sy,sz),material,x,y,z);
}

function sphere(parent,material,x,y,z,sx,sy,sz) {
 const m=mesh(parent,new THREE.SphereGeometry(0.5,16,12),material,x,y,z);
 m.scale.set(sx,sy,sz);
 return m;
}

function makeLabel(name,role) {
 const canvas=document.createElement("canvas");
 canvas.width=512;
 canvas.height=128;
 const ctx=canvas.getContext("2d");

 ctx.fillStyle="rgba(8,12,22,.86)";
 ctx.beginPath();
 ctx.roundRect(8,8,496,112,22);
 ctx.fill();

 ctx.textAlign="center";
 ctx.fillStyle="#ffffff";
 ctx.font="bold 43px Arial";
 ctx.fillText(String(name||"Player").slice(0,16),256,58);

 ctx.fillStyle="#5be3db";
 ctx.font="bold 23px Arial";
 ctx.fillText(String(role||"Player").toUpperCase(),256,91);

 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;

 const sprite=new THREE.Sprite(
  new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false})
 );
 sprite.scale.set(2.5,0.63,1);
 sprite.position.y=2.65;
 return sprite;
}

function makeFallbackFigure(player) {
 const heroId=Math.max(0,Math.min(HEROES.length-1,Number(player.hero_id??0)));
 const hero=HEROES[heroId]||{};
 const role=player.role||hero.role||"Explorer";
 const colors=ROLE_STYLE[role]||ROLE_STYLE.Explorer;
 const color=player.color||colors[0];

 const group=new THREE.Group();
 group.userData.limbs=[];

 const outfit=MAT(color);
 const pants=MAT(colors[1]);
 const skin=MAT("#f0bd91");
 const shoe=MAT("#20232c");

 box(group,outfit,0,1.32,0,0.66,0.77,0.4);
 box(group,MAT("#252b37"),0,0.99,0,0.64,0.11,0.44);

 for(const side of [-1,1]) {
  const leg=new THREE.Group();
  leg.position.set(side*0.2,0.82,0);
  group.add(leg);
  box(leg,pants,0,-0.34,0,0.17,0.68,0.18);
  box(leg,shoe,0,-0.69,0.07,0.25,0.18,0.4);
  group.userData.limbs.push({part:leg,type:"leg",side});

  const arm=new THREE.Group();
  arm.position.set(side*0.43,1.58,0);
  group.add(arm);
  box(arm,outfit,0,-0.29,0,0.22,0.58,0.24);
  sphere(arm,skin,0,-0.61,0,0.13,0.13,0.13);
  group.userData.limbs.push({part:arm,type:"arm",side});
 }

 sphere(group,skin,0,1.91,0,0.34,0.38,0.32);
 sphere(group,MAT("#202638"),-0.12,1.96,0.285,0.045,0.045,0.025);
 sphere(group,MAT("#202638"),0.12,1.96,0.285,0.045,0.045,0.025);

 const hat=MAT(color);
 sphere(group,hat,0,2.0,0,0.59,0.22,0.55);

 return group;
}

function makeFigure(player,isLocal=false) {
 const heroId=Math.max(0,Math.min(HEROES.length-1,Number(player.hero_id??0)));
 const hero=HEROES[heroId]||{};
 const role=player.role||hero.role||"Explorer";

 const group=new THREE.Group();
 group.userData.heroId=heroId;
 group.userData.playerName=player.name;
 group.userData.gender=player.gender==="female"?"female":"male";
 group.userData.limbs=[];
 group.userData.bones=null;
 group.userData.mixer=null;
 group.userData.modelReady=false;

 const fallback=makeFallbackFigure(player);
 fallback.userData.isFallback=true;
 group.add(fallback);
 group.userData.fallback=fallback;

 group.add(makeLabel(player.name,role));

 if(isLocal) {
  const ring=mesh(
   group,
   new THREE.RingGeometry(0.48,0.56,32),
   new THREE.MeshBasicMaterial({color:0x5be3db,side:THREE.DoubleSide}),
   0,0.025,0
  );
  ring.rotation.x=-Math.PI/2;
 }

 const gender=group.userData.gender;

 loadCharacterModel(gender,gltf=>{
  if(!group.parent && group!==localFigure && ![...figures.values()].includes(group)) return;

  const model=prepareCharacterModel(gltf);
  const old=group.userData.fallback;

  if(old) group.remove(old);

  group.add(model);
  group.userData.model=model;
  group.userData.bones=collectBones(model);
  group.userData.modelReady=true;

  if(gltf.animations&&gltf.animations.length) {
   group.userData.mixer=new THREE.AnimationMixer(model);
   group.userData.mixer.clipAction(gltf.animations[0]).play();
  }
 });

 return group;
}

function animateFigure(figure,dt,moving,isRunning) {
 if(!figure) return;

 const t=performance.now()*0.001;
 const speed=isRunning?13:8;
 const amount=isRunning?0.85:0.48;
 const swing=moving?Math.sin(t*speed)*amount:0;

 if(figure.userData.modelReady) {
  const bones=figure.userData.bones||{};
  const targets=[
   [bones.leftLeg, swing],
   [bones.rightLeg,-swing],
   [bones.leftArm,-swing*0.75],
   [bones.rightArm,swing*0.75]
  ];

  targets.forEach(([bone,value])=>{
   if(bone) {
    bone.rotation.x+=(value-bone.rotation.x)*Math.min(1,dt*12);
   }
  });

  if(figure.userData.mixer) figure.userData.mixer.update(dt);
 } else {
  const limbs=figure.userData.fallback?.userData.limbs||[];
  limbs.forEach(item=>{
   const target=moving
    ?swing*(item.type==="arm"?-1:1)*item.side
    :0;
   item.part.rotation.x+=(target-item.part.rotation.x)*Math.min(1,dt*12);
  });
 }
}

/* СВЯТ */

function addWorld() {
 scene.add(new THREE.HemisphereLight(0xdff4ff,0x59614d,2.1));

 const sun=new THREE.DirectionalLight(0xffffff,2.2);
 sun.position.set(-12,20,10);
 sun.castShadow=true;
 sun.shadow.mapSize.set(1024,1024);
 scene.add(sun);

 const ground=mesh(scene,new THREE.PlaneGeometry(100,100),MAT("#718c79"),0,-0.03,0);
 ground.rotation.x=-Math.PI/2;

 const roadMat=MAT("#444c57");
 const road=mesh(scene,new THREE.PlaneGeometry(100,9),roadMat,0,0.005,-10);
 road.rotation.x=-Math.PI/2;

 const road2=mesh(scene,new THREE.PlaneGeometry(9,100),roadMat,10,0.006,0);
 road2.rotation.x=-Math.PI/2;

 for(let i=-45;i<=45;i+=5)
  box(scene,MAT("#f6d66b"),i,0.03,-10,0.16,0.025,2.2);

 const buildingColors=["#9aabb3","#a7a08e","#758c9b","#b1a28e","#7c8e82"];

 for(let i=0;i<18;i++) {
  const x=(i%6)*12-30;
  const z=Math.floor(i/6)*13-28;
  if(Math.abs(x)<8&&Math.abs(z)<8) continue;
  const h=3+Math.random()*5;
  const w=4+Math.random()*2.5;
  box(scene,MAT(buildingColors[i%buildingColors.length]),x,h/2,z,w,h,4.5);
 }

 for(let i=0;i<22;i++) {
  const x=Math.random()*70-35;
  const z=Math.random()*70-35;
  if(Math.abs(x)<8&&Math.abs(z)<8) continue;
  mesh(scene,new THREE.CylinderGeometry(0.16,0.22,1.6,14),MAT("#65472e"),x,0.8,z);
  sphere(scene,MAT("#347b55"),x,2,z,0.85,1.1,0.85);
 }
}

/* АВТОМОБИЛИ */

function makeCar(vehicle) {
 const group=new THREE.Group();
 const color=vehicle.color||"#e63946";
 const paint=MAT(color,0.25,0.35);
 const glass=MAT("#8fc7d9",0.35,0.2);
 const dark=MAT("#171b24");
 const tire=MAT("#17191e");
 const rim=MAT("#b9c5d2",0.7,0.3);
 const light=MAT("#fff0bd");

 const truck=vehicle.id==="car_fire";
 const length=truck?2.9:2.45;
 const width=truck?1.35:1.28;

 box(group,paint,0,0.55,0,width,0.55,length);
 box(group,glass,0,0.99,-0.12,width*0.78,0.58,length*0.48);
 box(group,paint,0,0.78,length*0.39,width*0.95,0.2,length*0.2);
 box(group,dark,0,0.36,length*0.52,width*1.03,0.16,0.12);

 for(const side of [-1,1]) {
  box(group,light,side*0.43,0.65,length*0.51,0.2,0.13,0.06);
  box(group,MAT("#d8323d"),side*0.43,0.65,-length*0.51,0.2,0.13,0.06);
 }

 const wheels=[];
 for(const x of [-width/2,width/2]) {
  for(const z of [-length*0.34,length*0.34]) {
   const wheel=mesh(group,new THREE.CylinderGeometry(0.32,0.32,0.18,18),tire,x,0.34,z);
   wheel.rotation.z=Math.PI/2;
   wheels.push(wheel);
   const hub=mesh(group,new THREE.CylinderGeometry(0.15,0.15,0.19,16),rim,x,0.34,z);
   hub.rotation.z=Math.PI/2;
  }
 }

 if(vehicle.id==="car_police") {
  box(group,MAT("#172c53"),0,0.93,0,0.12,0.1,0.65);
  box(group,MAT("#d8323d"),-0.22,1.31,0,0.25,0.12,0.22);
  box(group,MAT("#2878ff"),0.22,1.31,0,0.25,0.12,0.22);
 }
 if(vehicle.id==="car_ambulance") {
  box(group,MAT("#d8323d"),0,0.96,0.55,0.12,0.45,0.04);
  box(group,MAT("#d8323d"),0,0.96,0.55,0.42,0.12,0.04);
 }
 if(vehicle.id==="car_fire") {
  box(group,MAT("#f3c94c"),0,0.88,0,0.12,0.12,2.2);
  box(group,MAT("#f3c94c"),0,1.35,0,0.75,0.12,0.18);
 }

 group.userData.wheels=wheels;
 group.userData.vehicleId=vehicle.id;
 group.userData.targetX=Number(vehicle.x)||0;
 group.userData.targetZ=Number(vehicle.z)||0;
 group.userData.targetRotation=Number(vehicle.rotation)||0;
 group.userData.driver=vehicle.driver||null;

 group.position.set(group.userData.targetX,0,group.userData.targetZ);
 group.rotation.y=group.userData.targetRotation;

 const label=makeLabel(vehicle.name,"VEHICLE");
 label.position.y=1.9;
 label.scale.set(1.8,0.45,1);
 group.add(label);

 return group;
}

function updateVehicles(list) {
 if(!Array.isArray(list)) return;
 const active=new Set();

 list.forEach(vehicle=>{
  active.add(vehicle.id);
  let car=cars.get(vehicle.id);

  if(!car) {
   car=makeCar(vehicle);
   scene.add(car);
   cars.set(vehicle.id,car);
  }

  car.userData.driver=vehicle.driver||null;

  if(vehicle.driver!==myId) {
   car.userData.targetX=Number(vehicle.x)||0;
   car.userData.targetZ=Number(vehicle.z)||0;
   car.userData.targetRotation=Number(vehicle.rotation)||0;
  }

  if(vehicle.driver===myId) localVehicleId=vehicle.id;
 });

 for(const [id,car] of cars.entries()) {
  if(!active.has(id)) {
   scene.remove(car);
   cars.delete(id);
  }
 }
}

/* THREE */

function initThree() {
 scene=new THREE.Scene();
 scene.background=new THREE.Color("#9bc6d5");
 scene.fog=new THREE.Fog("#9bc6d5",35,85);

 camera=new THREE.PerspectiveCamera(65,host.clientWidth/host.clientHeight,0.1,150);

 renderer=new THREE.WebGLRenderer({antialias:true});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
 renderer.setSize(host.clientWidth,host.clientHeight);
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=THREE.PCFSoftShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace;

 host.appendChild(renderer.domElement);
 clock=new THREE.Clock();

 addWorld();
 addControls();

 window.addEventListener("resize",resizeRenderer);
 animate();
}

function resizeRenderer() {
 if(!renderer||!camera) return;
 const w=host.clientWidth,h=host.clientHeight;
 if(!w||!h) return;
 camera.aspect=w/h;
 camera.updateProjectionMatrix();
 renderer.setSize(w,h);
}

/* ДЖОЙСТИК И БУТОНИ */

function addControls() {
 const ui=document.createElement("div");
 ui.id="mcControls";
 ui.innerHTML=`
  <div id="mcLookZone"></div>
  <div id="mcJoystick"><div id="mcJoystickKnob"></div></div>
  <button id="mcRun" type="button">БЕГАЙ БРЪЖЕ</button>
  <button id="mcBrake" type="button">СПИРАЧКА</button>
  <button id="mcEnter" type="button">ВЛЕЗ</button>
  <button id="mcExit" type="button">ИЗЛЕЗ</button>
 `;
 host.appendChild(ui);

 const joystick=$("mcJoystick");
 const knob=$("mcJoystickKnob");
 const look=$("mcLookZone");

 function updateStick(e) {
  const r=joystick.getBoundingClientRect();
  const cx=r.left+r.width/2,cy=r.top+r.height/2;
  let dx=e.clientX-cx,dy=e.clientY-cy;
  const max=42,d=Math.hypot(dx,dy);

  if(d>max) {dx=dx/d*max;dy=dy/d*max;}
  knob.style.transform=`translate(${dx}px,${dy}px)`;

  if(localVehicleId) {
   carInput.steer=dx/max;
   carInput.throttle=-dy/max;
  } else {
   walkInput.x=dx/max;
   walkInput.z=dy/max;
  }
 }

 joystick.addEventListener("pointerdown",e=>{
  e.preventDefault();e.stopPropagation();
  if(joystickPointer!==null) return;
  joystickPointer=e.pointerId;
  joystick.setPointerCapture(e.pointerId);
  updateStick(e);
 });

 joystick.addEventListener("pointermove",e=>{
  if(e.pointerId!==joystickPointer) return;
  e.preventDefault();
  updateStick(e);
 });

 function stopStick(e) {
  if(e.pointerId!==joystickPointer) return;
  joystickPointer=null;
  walkInput.x=walkInput.z=0;
  carInput.steer=carInput.throttle=0;
  knob.style.transform="translate(0px,0px)";
 }

 joystick.addEventListener("pointerup",stopStick);
 joystick.addEventListener("pointercancel",stopStick);
 joystick.addEventListener("lostpointercapture",stopStick);

 look.addEventListener("pointerdown",e=>{
  if(e.pointerType==="mouse"&&e.button!==0) return;
  e.preventDefault();
  lookPointer=e.pointerId;
  lastLookX=e.clientX;
  lastLookY=e.clientY;
  look.setPointerCapture(e.pointerId);
 });

 look.addEventListener("pointermove",e=>{
  if(e.pointerId!==lookPointer) return;
  const dx=e.clientX-lastLookX,dy=e.clientY-lastLookY;
  lastLookX=e.clientX;lastLookY=e.clientY;
  cameraAngle-=dx*0.006;
  cameraPitch=THREE.MathUtils.clamp(cameraPitch+dy*0.0025,-0.05,0.65);
 });

 const stopLook=e=>{if(e.pointerId===lookPointer) lookPointer=null;};
 look.addEventListener("pointerup",stopLook);
 look.addEventListener("pointercancel",stopLook);
 look.addEventListener("lostpointercapture",stopLook);

 function holdButton(button,callback) {
  button.addEventListener("pointerdown",e=>{
   e.preventDefault();e.stopPropagation();
   button.setPointerCapture(e.pointerId);
   callback(true);
  });
  button.addEventListener("pointerup",()=>callback(false));
  button.addEventListener("pointercancel",()=>callback(false));
  button.addEventListener("lostpointercapture",()=>callback(false));
 }

 holdButton($("mcRun"),v=>{
  if(localVehicleId) gas=v;
  else running=v;
 });
 holdButton($("mcBrake"),v=>brake=v);

 $("mcEnter").addEventListener("click",enterNearestVehicle);
 $("mcExit").addEventListener("click",exitVehicle);

 updateVehicleButtons();
}

function updateVehicleButtons() {
 const enter=$("mcEnter"),exit=$("mcExit");
 const run=$("mcRun"),brakeBtn=$("mcBrake");
 if(!enter||!exit) return;

 enter.style.display=joined&&!localVehicleId&&nearbyVehicleId?"block":"none";
 exit.style.display=localVehicleId?"block":"none";
 run.textContent=localVehicleId?"ГАЗ":"БЕГАЙ БРЪЖЕ";
 brakeBtn.style.display=localVehicleId?"block":"none";
}

/* МЕНЮТА И ИЗБОР НА ПОЛ */

function ensureGenderSelect() {
 let select=$("genderSelect");
 if(select) return select;

 const heroSelect=$("heroSelect");
 if(!heroSelect||!heroSelect.parentElement) return null;

 select=document.createElement("select");
 select.id="genderSelect";
 select.innerHTML=`
  <option value="male">Мъжки модел</option>
  <option value="female">Женски модел</option>
 `;
 select.style.margin="8px 0";
 select.style.padding="10px";
 select.style.width="100%";
 select.style.borderRadius="10px";
 select.style.background="#182434";
 select.style.color="#ffffff";
 select.style.border="1px solid #52677e";

 heroSelect.parentElement.insertBefore(select,heroSelect);
 return select;
}

function selectedHero() {
 const id=Number($("heroSelect")?.value||0);
 return HEROES[Math.max(0,Math.min(HEROES.length-1,id))]||HEROES[0];
}

function selectedGender() {
 return $("genderSelect")?.value==="female"?"female":"male";
}

function fillMenus() {
 const heroSelect=$("heroSelect");
 const modeSelect=$("modeSelect");

 if(heroSelect) {
  heroSelect.innerHTML="";
  HEROES.forEach(hero=>{
   const op=document.createElement("option");
   op.value=hero.id;
   op.textContent=`${hero.name} — ${hero.role}`;
   heroSelect.appendChild(op);
  });
 }

 if(modeSelect) {
  modeSelect.innerHTML="";
  MODES.forEach(mode=>{
   const op=document.createElement("option");
   op.value=mode.id;
   op.textContent=mode.name;
   modeSelect.appendChild(op);
  });
 }

 ensureGenderSelect();
 updateHeroPreview();
}

function updateHeroPreview() {
 const hero=selectedHero();
 if(!hero) return;
 if($("heroName")) $("heroName").textContent=hero.name;
 if($("heroRole")) $("heroRole").textContent=hero.role;
 if($("miniFigure")) $("miniFigure").style.setProperty("--hero",hero.color||"#55d6ff");
}

function setStatus(message) {
 if($("status")) $("status").textContent=message;
}

/* SOCKET */

function connectSocket() {
 if(socket) return socket;

 socket=io({transports:["websocket","polling"]});

 socket.on("connect",()=>{myId=socket.id;});
 socket.on("connect_error",()=>setStatus("Проблем с връзката със сървъра."));

 socket.on("room_created",data=>{
  roomCode=data.code;
  if($("roomCode")) $("roomCode").value=roomCode;
  joinCurrentRoom();
 });

 socket.on("room_joined",data=>{
  joined=true;
  roomCode=data.code;
  initialPositionSet=false;
  if($("roomPill")) $("roomPill").textContent="ROOM "+roomCode;
  setStatus("Влезе в стаята. Намери автомобил и се приближи до него.");
  renderRoom(data,true);
  loadMission(data.mode);
 });

 socket.on("room_update",data=>renderRoom(data,false));
 socket.on("mission_update",updateMission);

 socket.on("join_error",data=>setStatus(data.message||"Неуспешно присъединяване."));
 socket.on("vehicle_error",data=>setStatus(data.message||"Не можеш да използваш този автомобил."));

 socket.on("vehicle_entered",data=>{
  localVehicleId=data.vehicle_id;
  carPhysics.speed=0;
  setStatus("Караш автомобил. Използвай джойстика и газта.");
  updateVehicleButtons();
 });

 socket.on("vehicle_exited",()=>{
  localVehicleId=null;
  carPhysics.speed=0;
  gas=false;brake=false;
  updateVehicleButtons();
  setStatus("Слезе от автомобила.");
 });

 return socket;
}

function joinCurrentRoom() {
 if(!socket||!roomCode) return;
 const hero=selectedHero();

 socket.emit("join_room",{
  code:roomCode,
  name:($("playerName")?.value||"Player").trim().slice(0,16)||"Player",
  hero:hero?hero.id:0,
  gender:selectedGender()
 });
}


function createRoom() {
  if (!window.io) {
    setStatus("Грешка: Socket.IO не е зареден.");
    return;
  }

  const btn = $("createBtn");
  if (btn) btn.disabled = true;

  setStatus("Свързване със сървъра...");

  try {
    connectSocket();

    const sendCreateRequest = () => {
      setStatus("Създаване на стая...");

      socket.emit("create_room", {
        mode: $("modeSelect")?.value || "exploration"
      });
    };

    if (socket.connected) {
      sendCreateRequest();
    } else {
      socket.once("connect", sendCreateRequest);
    }
  } catch (error) {
    console.error("Create room error:", error);
    setStatus("Грешка при създаване на стаята.");
    if (btn) btn.disabled = false;
  }
}


function joinRoom() {
 const code=($("roomCode")?.value||"").trim().toUpperCase();

 if(code.length!==5) {
  setStatus("Въведи валиден 5-символен код.");
  return;
 }

 roomCode=code;
 connectSocket();
 setStatus("Свързване със стаята...");
 joinCurrentRoom();
}

/* СТАЯ */

function renderRoom(data,isInitial=false) {
 if(!data) return;
 roomCode=data.code||roomCode;

 if($("roomPill")&&roomCode)
  $("roomPill").textContent="ROOM "+roomCode;

 updateVehicles(data.vehicles||[]);

 const active=new Set();

 (data.players||[]).forEach(player=>{
  if(!player.id) return;
  active.add(player.id);

  if(player.id===myId) {
   if(!localFigure) {
    localFigure=makeFigure(player,true);
    scene.add(localFigure);
   }

   if(isInitial&&!initialPositionSet) {
    localFigure.position.set(Number(player.x)||0,0,Number(player.z)||0);
    initialPositionSet=true;
   }

   localFigure.visible=!player.vehicle_id;
   if(player.vehicle_id) localVehicleId=player.vehicle_id;
   else if(isInitial) localVehicleId=null;
   return;
  }

  let figure=figures.get(player.id);

  if(!figure||
   figure.userData.heroId!==Number(player.hero_id)||
   figure.userData.playerName!==player.name||
   figure.userData.gender!==(player.gender==="female"?"female":"male")) {

   if(figure) scene.remove(figure);
   figure=makeFigure(player,false);
   scene.add(figure);
   figures.set(player.id,figure);
  }

  figure.visible=!player.vehicle_id;
  figure.userData.targetX=Number(player.x)||0;
  figure.userData.targetZ=Number(player.z)||0;
 });

 for(const [id,figure] of figures.entries()) {
  if(!active.has(id)) {
   scene.remove(figure);
   figures.delete(id);
  }
 }

 updatePlayersList(data.players||[]);
 updateVehicleButtons();
}

function updatePlayersList(players) {
 const list=$("playersList");
 if(!list) return;
 list.innerHTML="";

 if(!players.length) {
  list.innerHTML='<p class="muted">Няма играчи.</p>';
  return;
 }

 players.forEach(player=>{
  const row=document.createElement("div");
  row.className="player";

  const dot=document.createElement("span");
  dot.className="dot";
  dot.style.background=player.color||"#55d6ff";

  const label=document.createElement("span");
  const gender=player.gender==="female"?"♀":"♂";
  label.textContent=`${gender} ${player.name} — ${player.role}${player.vehicle_id?" 🚗":""}`;

  row.append(dot,label);
  list.appendChild(row);
 });

}

/* АВТОМОБИЛИ */

function enterNearestVehicle() {
 if(!joined||!socket||!roomCode||localVehicleId||!nearbyVehicleId||!localFigure) {
  setStatus("Приближи се до свободен автомобил.");
  return;
 }

 socket.emit("move",{
  code:roomCode,
  x:localFigure.position.x,
  z:localFigure.position.z
 });

 socket.emit("enter_vehicle",{
  code:roomCode,
  vehicle_id:nearbyVehicleId,
  x:localFigure.position.x,
  z:localFigure.position.z
 });
}

function exitVehicle() {
 if(!localVehicleId||!socket) return;
 socket.emit("exit_vehicle",{code:roomCode});
}

function findNearbyVehicle() {
 const previous=nearbyVehicleId;
 nearbyVehicleId=null;

 if(localFigure&&!localVehicleId&&joined) {
  let closest=4.5;

  for(const [id,car] of cars.entries()) {
   if(car.userData.driver) continue;

   const distance=Math.hypot(
    localFigure.position.x-car.position.x,
    localFigure.position.z-car.position.z
   );

   if(distance<closest) {
    closest=distance;
    nearbyVehicleId=id;
   }
  }
 }

 if(nearbyVehicleId&&nearbyVehicleId!==previous)
  setStatus("До теб има свободна кола. Натисни „ВЛЕЗ“.");

 updateVehicleButtons();
}

/* МИСИИ */

function loadMission(mode) {
 fetch(`/api/mission/${encodeURIComponent(mode)}`)
  .then(r=>r.json())
  .then(updateMission)
  .catch(()=>setStatus("Не успях да заредя мисията."));
}

function updateMission(data) {
 if(!data) return;
 if($("missionTitle")) $("missionTitle").textContent=data.title||"Няма активна мисия";
 if($("missionDesc")) $("missionDesc").textContent="Режим: "+(data.mode||"");
 if($("reward")) $("reward").textContent=data.reward?data.reward+" XP":"—";
 if($("completeBtn")) $("completeBtn").disabled=!joined;
}

function completeMission() {
 if(joined&&socket&&roomCode)
  socket.emit("complete_mission",{code:roomCode});
}

/* ДВИЖЕНИЕ */

function keyboardWalk() {
 let x=0,z=0;
 if(keys.KeyA||keys.ArrowLeft) x-=1;
 if(keys.KeyD||keys.ArrowRight) x+=1;
 if(keys.KeyW||keys.ArrowUp) z-=1;
 if(keys.KeyS||keys.ArrowDown) z+=1;

 const len=Math.hypot(x,z);
 if(len>0) {x/=len;z/=len;}
 return {x,z};
}

function updateWalking(dt) {
 if(!localFigure||!joined||localVehicleId) {
  if(localFigure) animateFigure(localFigure,dt,false,false);
  return;
 }

 const keyboard=keyboardWalk();
 let ix=keyboard.x,iz=keyboard.z;

 if(Math.abs(walkInput.x)>0.05||Math.abs(walkInput.z)>0.05) {
  ix=walkInput.x;iz=walkInput.z;
 }

 const moving=Math.hypot(ix,iz)>0.05;
 animateFigure(localFigure,dt,moving,running);

 if(!moving) {
  localFigure.position.y=0;
  return;
 }

 const angle=cameraAngle;
 const fx=-Math.sin(angle),fz=-Math.cos(angle);
 const rx=Math.cos(angle),rz=-Math.sin(angle);
 const dx=rx*ix+fx*(-iz);
 const dz=rz*ix+fz*(-iz);

 const hero=selectedHero();
 const speed=(running?7.2:4.2)*Number(hero?.speed||1);

 localFigure.position.x=THREE.MathUtils.clamp(localFigure.position.x+dx*speed*dt,-24,24);
 localFigure.position.z=THREE.MathUtils.clamp(localFigure.position.z+dz*speed*dt,-24,24);

 let diff=Math.atan2(dx,dz)-localFigure.rotation.y;
 diff=Math.atan2(Math.sin(diff),Math.cos(diff));
 localFigure.rotation.y+=diff*Math.min(1,dt*12);

 localFigure.position.y=Math.abs(Math.sin(performance.now()*0.012))*0.035;
 sendPlayerPosition();
}

/* КАРАНЕ */

function updateDriving(dt) {
 if(!localVehicleId||!joined) {
  carPhysics.speed=0;
  return;
 }

 const car=cars.get(localVehicleId);
 if(!car) return;

 let throttle=0,steer=0;

 if(keys.KeyW||keys.ArrowUp||gas) throttle=1;
 if(keys.KeyS||keys.ArrowDown||brake) throttle=-1;
 if(keys.KeyA||keys.ArrowLeft) steer=-1;
 if(keys.KeyD||keys.ArrowRight) steer=1;

 if(Math.abs(carInput.throttle)>0.05) throttle=carInput.throttle;
 if(Math.abs(carInput.steer)>0.05) steer=carInput.steer;

 if(throttle>0) carPhysics.speed=Math.min(15,carPhysics.speed+12*dt);
 else if(throttle<0) {
  if(carPhysics.speed>0.5) carPhysics.speed=Math.max(0,carPhysics.speed-20*dt);
  else carPhysics.speed=Math.max(-6,carPhysics.speed-7*dt);
 } else {
  carPhysics.speed*=Math.pow(0.12,dt);
  if(Math.abs(carPhysics.speed)<0.04) carPhysics.speed=0;
 }

 const steerPower=Math.min(1,Math.abs(carPhysics.speed)/3);
 car.rotation.y+=steer*1.65*steerPower*dt*(carPhysics.speed>=0?1:-1);

 const forwardX=Math.sin(car.rotation.y);
 const forwardZ=Math.cos(car.rotation.y);

 car.position.x=THREE.MathUtils.clamp(car.position.x+forwardX*carPhysics.speed*dt,-24,24);
 car.position.z=THREE.MathUtils.clamp(car.position.z+forwardZ*carPhysics.speed*dt,-24,24);

 car.userData.wheels.forEach(w=>w.rotation.x+=carPhysics.speed*dt*2);
 sendVehiclePosition(car);
}

function sendPlayerPosition() {
 if(!socket||!roomCode||!localFigure) return;
 const now=performance.now();
 if(now-lastSend<100) return;

 const x=localFigure.position.x,z=localFigure.position.z;

 if(Math.abs(x-lastX)>0.02||Math.abs(z-lastZ)>0.02) {
  socket.emit("move",{code:roomCode,x,z});
  lastX=x;lastZ=z;
 }
 lastSend=now;
}

function sendVehiclePosition(car) {
 if(!socket||!roomCode||!localVehicleId) return;
 const now=performance.now();
 if(now-lastSend<80) return;

 socket.emit("drive_vehicle",{
  code:roomCode,
  vehicle_id:localVehicleId,
  x:car.position.x,
  z:car.position.z,
  rotation:car.rotation.y
 });
 lastSend=now;
}

/* КАМЕРА */

function updateCamera(dt) {
 let target=localFigure?localFigure.position:new THREE.Vector3(0,0,0);
 let distance=7,height=2.2;

 if(localVehicleId&&cars.has(localVehicleId)) {
  target=cars.get(localVehicleId).position;
  distance=9;height=2.6;
 }

 const horizontal=Math.cos(cameraPitch)*distance;
 const vertical=Math.sin(cameraPitch)*distance;

 const desired=new THREE.Vector3(
  target.x+Math.sin(cameraAngle)*horizontal,
  target.y+height+vertical,
  target.z+Math.cos(cameraAngle)*horizontal
 );

 camera.position.lerp(desired,Math.min(1,dt*7));
 camera.lookAt(target.x,target.y+1.1,target.z);
}

/* ГЛАВЕН ЦИКЪЛ */

function animate() {
 requestAnimationFrame(animate);
 const dt=Math.min(clock.getDelta(),0.05);

 updateWalking(dt);
 updateDriving(dt);

 for(const figure of figures.values()) {
  const tx=figure.userData.targetX??figure.position.x;
  const tz=figure.userData.targetZ??figure.position.z;

  const dx=tx-figure.position.x,dz=tz-figure.position.z;
  const moving=Math.hypot(dx,dz)>0.04;

  figure.position.x+=dx*Math.min(1,dt*9);
  figure.position.z+=dz*Math.min(1,dt*9);

  animateFigure(figure,dt,moving,false);

  if(moving) figure.rotation.y=Math.atan2(dx,dz);
 }

 for(const [id,car] of cars.entries()) {
  if(id===localVehicleId) continue;

  const tx=car.userData.targetX??car.position.x;
  const tz=car.userData.targetZ??car.position.z;
  const tr=car.userData.targetRotation??car.rotation.y;

  car.position.x+=(tx-car.position.x)*Math.min(1,dt*8);
  car.position.z+=(tz-car.position.z)*Math.min(1,dt*8);

  let diff=tr-car.rotation.y;
  diff=Math.atan2(Math.sin(diff),Math.cos(diff));
  car.rotation.y+=diff*Math.min(1,dt*8);
 }

 findNearbyVehicle();
 updateCamera(dt);
 renderer.render(scene,camera);
}

/* КЛАВИАТУРА */

window.addEventListener("keydown",e=>{
 keys[e.code]=true;

 if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(e.code))
  e.preventDefault();

 if(e.code==="KeyE"&&!e.repeat) {
  if(localVehicleId) exitVehicle();
  else enterNearestVehicle();
 }
});

window.addEventListener("keyup",e=>{keys[e.code]=false;});

window.addEventListener("blur",()=>{
 Object.keys(keys).forEach(k=>keys[k]=false);
 running=gas=brake=false;
 walkInput.x=walkInput.z=0;
 carInput.steer=carInput.throttle=0;
});

if($("heroSelect")) $("heroSelect").addEventListener("change",updateHeroPreview);
if($("createBtn")) $("createBtn").addEventListener("click",createRoom);
if($("joinBtn")) $("joinBtn").addEventListener("click",joinRoom);
if($("completeBtn")) $("completeBtn").addEventListener("click",completeMission);

fillMenus();

if (!THREE || !window.io) {
 setStatus("Грешка при зареждане на 3D системата. Менютата са заредени.");
 return;
}

initThree();

})();
