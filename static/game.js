
(() => {
"use strict";

const DATA = window.GAME_DATA || {};
const HEROES = DATA.heroes || [];
const MODES = DATA.modes || [];

const $ = id => document.getElementById(id);

const playerName = $("playerName");
const heroSelect = $("heroSelect");
const modeSelect = $("modeSelect");
const createBtn = $("createBtn");
const joinBtn = $("joinBtn");
const roomCodeInput = $("roomCode");
const statusText = $("status");
const roomPill = $("roomPill");
const canvasHost = $("gameCanvas");

if (!canvasHost || !window.THREE || !window.io) {
  if (statusText) statusText.textContent = "Неуспешно зареждане на игровите библиотеки.";
  return;
}

let socket = null;
let roomCode = null;
let myId = null;
let joined = false;
let selectedMode = "exploration";

let scene, camera, renderer, clock;
let localFigure = null;

const figures = new Map();
const keys = {};
const movement = { x: 0, z: 0 };

let cameraAngle = 0;
let cameraPitch = 0.18;
let cameraDistance = 7;
let running = false;
let joystickPointer = null;
let lookPointer = null;
let previousLookX = 0;
let previousLookY = 0;
let lastMoveSent = 0;
let lastSentX = 0;
let lastSentZ = 0;

const JOYSTICK_RADIUS = 42;
const PLAYER_HEIGHT = 1.85;

const ROLE_STYLE = {
  Explorer:      { type:"adventure", hat:"cap", item:"compass", pants:"#263b48" },
  Racer:         { type:"racer", hat:"helmet", item:"number", pants:"#252b3b" },
  Engineer:      { type:"engineer", hat:"goggles", item:"tool", pants:"#303047" },
  Builder:       { type:"builder", hat:"hardhat", item:"hammer", pants:"#493b26" },
  Medic:         { type:"medic", hat:"medical", item:"kit", pants:"#dce5ee" },
  Guard:         { type:"guard", hat:"cap", item:"badge", pants:"#202c40" },
  Scout:         { type:"scout", hat:"hood", item:"binoculars", pants:"#263d31" },
  Pilot:         { type:"pilot", hat:"pilot", item:"wings", pants:"#26334a" },
  Scientist:    { type:"scientist", hat:"goggles", item:"vial", pants:"#e3e7ed" },
  Mechanic:      { type:"mechanic", hat:"cap", item:"wrench", pants:"#3d3030" },
  Survivor:      { type:"survivor", hat:"hood", item:"backpack", pants:"#34414b" },
  Captain:       { type:"captain", hat:"captain", item:"badge", pants:"#27334a" },
  Tracker:       { type:"tracker", hat:"ranger", item:"binoculars", pants:"#35432b" },
  Courier:       { type:"courier", hat:"helmet", item:"package", pants:"#263b50" },
  Miner:         { type:"miner", hat:"lamp", item:"pickaxe", pants:"#353535" },
  Farmer:        { type:"farmer", hat:"straw", item:"basket", pants:"#37452d" },
  Driver:        { type:"driver", hat:"racer", item:"keys", pants:"#3a2930" },
  Hacker:        { type:"hacker", hat:"hood", item:"device", pants:"#202c2b" },
  Heavy:         { type:"heavy", hat:"armor", item:"shield", pants:"#30343b" },
  Aviator:       { type:"aviator", hat:"pilot", item:"wings", pants:"#29394b" },
  Firefighter:   { type:"firefighter", hat:"fire", item:"axe", pants:"#493020" },
  Artist:        { type:"artist", hat:"beret", item:"brush", pants:"#493047" },
  Infiltrator:   { type:"infiltrator", hat:"ninja", item:"blade", pants:"#20202b" },
  Leader:        { type:"leader", hat:"cap", item:"badge", pants:"#413b27" },
  Athlete:       { type:"athlete", hat:"sport", item:"ball", pants:"#243c4b" },
  Nomad:         { type:"nomad", hat:"hood", item:"staff", pants:"#463b2d" },
  Rescue:        { type:"rescue", hat:"rescue", item:"radio", pants:"#30344b" },
  Inventor:      { type:"inventor", hat:"goggles", item:"gear", pants:"#253c3a" },
  Detective:     { type:"detective", hat:"detective", item:"magnifier", pants:"#292e3a" },
  Helper:        { type:"helper", hat:"cap", item:"heart", pants:"#44412b" }
};

const MATERIAL = (color, roughness = 0.8, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const mats = {
  skin: MATERIAL("#f0bd91"),
  darkSkin: MATERIAL("#9d6348"),
  black: MATERIAL("#171b26"),
  white: MATERIAL("#f2f3f5"),
  gold: MATERIAL("#f7c84b", 0.35, 0.55),
  silver: MATERIAL("#aeb9c8", 0.35, 0.65),
  red: MATERIAL("#df3948"),
  blue: MATERIAL("#2865a5"),
  green: MATERIAL("#347b55")
};

function addMesh(parent, geometry, material, x=0, y=0, z=0, sx=1, sy=1, sz=1) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x,y,z);
  mesh.scale.set(sx,sy,sz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function box(parent, material, x,y,z,sx,sy,sz) {
  return addMesh(parent, new THREE.BoxGeometry(1,1,1), material, x,y,z,sx,sy,sz);
}

function sphere(parent, material, x,y,z,sx,sy,sz) {
  return addMesh(parent, new THREE.SphereGeometry(0.5,16,12), material,x,y,z,sx,sy,sz);
}

function cylinder(parent, material, x,y,z,r1,r2,h) {
  return addMesh(parent, new THREE.CylinderGeometry(r1,r2,h,12),material,x,y,z);
}

function roundedLabel(name, role) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(8,12,22,0.82)";
  ctx.beginPath();
  ctx.roundRect(8,8,496,112,22);
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 43px Arial";
  ctx.fillText(String(name || "Player").slice(0,16),256,58);

  ctx.fillStyle = "#65e5dd";
  ctx.font = "bold 23px Arial";
  ctx.fillText(String(role || "Player").slice(0,22).toUpperCase(),256,91);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map:texture, transparent:true, depthTest:false })
  );

  sprite.scale.set(2.5,0.63,1);
  sprite.position.y = 2.55;
  return sprite;
}

function createHat(group, style, color) {
  const c = MATERIAL(color);
  const dark = MATERIAL("#202638");

  switch(style) {
    case "hardhat":
      sphere(group,c,0,1.93,0,0.58,0.26,0.52);
      box(group,c,0,1.79,0,1.25,0.07,0.8);
      box(group,MATERIAL("#fff0a0"),0,2.01,0.01,0.12,0.1,0.52);
      break;

    case "helmet":
      sphere(group,c,0,1.94,0,0.59,0.38,0.56);
      box(group,dark,0,1.79,0.05,1.15,0.06,0.16);
      break;

    case "fire":
      sphere(group,MATERIAL("#e45a22"),0,1.96,0,0.62,0.38,0.58);
      box(group,MATERIAL("#ffcf42"),0,1.83,0.02,1.2,0.07,0.18);
      box(group,MATERIAL("#ffcf42"),0,2.16,0,0.13,0.18,0.13);
      break;

    case "pilot":
      sphere(group,c,0,1.93,0,0.55,0.31,0.55);
      box(group,MATERIAL("#d4e5f4"),0,1.83,0.37,0.85,0.22,0.06);
      break;

    case "ranger":
      cylinder(group,c,0,1.91,0,0.38,0.38,0.2);
      cylinder(group,c,0,2.03,0,0.21,0.21,0.16);
      break;

    case "straw":
      cylinder(group,MATERIAL("#c99a45"),0,1.89,0,0.68,0.68,0.08);
      cylinder(group,MATERIAL("#e1bd6e"),0,2.01,0,0.36,0.36,0.2);
      break;

    case "hood":
    case "ninja":
      sphere(group,c,0,1.78,-0.02,0.7,0.76,0.62);
      if (style === "ninja") {
        box(group,MATERIAL("#151520"),0,1.68,0.48,0.75,0.19,0.12);
      }
      break;

    case "medical":
      cylinder(group,MATERIAL("#f4f6fa"),0,2.02,0,0.35,0.35,0.14);
      box(group,MATERIAL("#e14c59"),0,2.1,0,0.12,0.1,0.12);
      break;

    case "beret":
      sphere(group,c,0,1.95,0,0.6,0.19,0.55);
      break;

    case "detective":
      cylinder(group,c,0,1.94,0,0.34,0.34,0.14);
      box(group,c,0,1.88,0.17,0.95,0.06,0.48);
      break;

    case "lamp":
      sphere(group,c,0,1.96,0,0.57,0.3,0.55);
      box(group,MATERIAL("#fff3a0"),0,1.91,0.49,0.22,0.13,0.08);
      break;

    case "armor":
      sphere(group,c,0,1.94,0,0.6,0.4,0.58);
      box(group,MATERIAL("#e2e8f0"),0,1.77,0.48,0.55,0.12,0.08);
      break;

    case "sport":
    case "racer":
      sphere(group,c,0,1.94,0,0.58,0.31,0.55);
      box(group,MATERIAL("#111827"),0,1.85,0.43,0.7,0.12,0.07);
      break;

    case "goggles":
      sphere(group,c,0,1.91,0,0.58,0.26,0.55);
      box(group,MATERIAL("#111827"),0,1.91,0.47,0.72,0.16,0.1);
      box(group,MATERIAL("#63e4e0"),0,1.92,0.54,0.23,0.1,0.04);
      break;

    case "captain":
      cylinder(group,c,0,1.97,0,0.36,0.36,0.18);
      box(group,MATERIAL("#f1cf68"),0,1.88,0.16,0.95,0.06,0.38);
      break;

    default:
      cylinder(group,c,0,1.91,0,0.33,0.33,0.12);
      box(group,c,0,1.86,0.18,0.9,0.06,0.35);
  }
}

function addItem(group, item, color) {
  const metal = mats.silver;
  const bright = MATERIAL(color);

  switch(item) {
    case "hammer":
    case "wrench":
    case "tool":
      box(group, MATERIAL("#815b36"),0.69,0.58,0.1,0.09,0.65,0.09);
      box(group, metal,0.69,0.92,0.1,0.4,0.13,0.14);
      break;

    case "axe":
      box(group,MATERIAL("#805a37"),0.7,0.62,0.1,0.09,0.72,0.09);
      box(group,MATERIAL("#d2d8e0"),0.7,1.03,0.1,0.43,0.25,0.12);
      break;

    case "kit":
      box(group,MATERIAL("#e9edf4"),0.58,0.66,-0.28,0.42,0.38,0.23);
      box(group,MATERIAL("#d94c57"),0.58,0.66,-0.14,0.09,0.25,0.04);
      box(group,MATERIAL("#d94c57"),0.58,0.66,-0.14,0.27,0.08,0.04);
      break;

    case "package":
      box(group,MATERIAL("#b88750"),0.58,0.83,-0.25,0.48,0.48,0.42);
      box(group,MATERIAL("#e8d2a4"),0.58,0.83,-0.02,0.08,0.5,0.04);
      break;

    case "backpack":
      box(group,MATERIAL("#8b6846"),0,1.1,-0.48,0.75,0.8,0.32);
      break;

    case "shield":
      box(group,MATERIAL("#8e9ba9"),0.72,0.95,0.1,0.5,0.72,0.14);
      break;

    case "device":
    case "radio":
      box(group,MATERIAL("#202d3f"),0.62,0.86,0.12,0.28,0.43,0.13);
      box(group,MATERIAL("#52d7cf"),0.62,0.91,0.2,0.16,0.1,0.03);
      break;

    case "ball":
      sphere(group,MATERIAL("#f28a36"),0.7,0.6,0.12,0.3,0.3,0.3);
      break;

    case "heart":
      sphere(group,MATERIAL("#ed4e67"),0.65,0.8,0.12,0.22,0.22,0.18);
      break;

    case "magnifier":
      cylinder(group,MATERIAL("#8b9aaa"),0.68,0.77,0.15,0.07,0.07,0.36);
      sphere(group,MATERIAL("#7bdce9"),0.68,1.02,0.15,0.2,0.2,0.06);
      break;

    case "binoculars":
      box(group,MATERIAL("#202b3b"),0.68,0.8,0.15,0.4,0.2,0.2);
      break;

    case "compass":
      cylinder(group,MATERIAL("#e7c56e"),0.68,0.8,0.15,0.17,0.17,0.08);
      break;

    case "vial":
      cylinder(group,MATERIAL("#5ed5ca"),0.68,0.82,0.15,0.1,0.1,0.35);
      break;

    case "brush":
      box(group,MATERIAL("#b67c48"),0.68,0.75,0.15,0.09,0.55,0.09);
      break;

    case "staff":
      cylinder(group,MATERIAL("#9b7047"),0.75,0.9,0.1,0.045,0.045,1.2);
      break;

    case "gear":
      cylinder(group,MATERIAL("#d4a84e"),0.68,0.82,0.15,0.18,0.18,0.1);
      break;

    case "wings":
      box(group,MATERIAL("#d8e4f0"),0,1.35,-0.5,0.9,0.24,0.12);
      break;

    case "badge":
    case "number":
      box(group,MATERIAL("#f5d16b"),0.15,1.25,0.43,0.25,0.28,0.07);
      break;

    case "keys":
      cylinder(group,MATERIAL("#e3c36a"),0.68,0.72,0.15,0.09,0.09,0.08);
      break;

    case "pickaxe":
      box(group,MATERIAL("#805c3d"),0.7,0.75,0.1,0.08,0.9,0.08);
      box(group,MATERIAL("#c2cbd4"),0.7,1.18,0.1,0.55,0.12,0.12);
      break;

    case "basket":
      box(group,MATERIAL("#a87942"),0.62,0.65,0.12,0.42,0.32,0.3);
      break;

    case "blade":
      box(group,MATERIAL("#cbd5e1"),0.7,0.95,0.1,0.08,0.75,0.08);
      break;
  }
}

function makeFigure(player, isLocal=false) {
  const heroId = Math.max(0,Math.min(HEROES.length-1,Number(player.hero_id ?? 0)));
  const hero = HEROES[heroId] || {};
  const role = player.role || hero.role || "Explorer";
  const color = player.color || hero.color || "#55d6ff";
  const style = ROLE_STYLE[role] || ROLE_STYLE.Explorer;

  const group = new THREE.Group();
  group.userData.playerId = player.id;
  group.userData.heroId = heroId;
  group.userData.role = role;

  const outfit = MATERIAL(color);
  const pants = MATERIAL(style.pants || "#29364a");
  const trim = MATERIAL("#dce6f2");
  const skin = mats.skin;

  // Крака и обувки
  const legShape = style.type === "heavy" ? [0.23,0.72,0.25] : [0.17,0.72,0.18];

  for (const side of [-1,1]) {
    const leg = box(group,pants,side*0.2,0.66,0,...legShape);
    leg.position.y = 0.65;

    box(group,MATERIAL("#20232c"),side*0.2,0.13,0.07,0.25,0.22,0.4);
  }

  // Торс според професията
  let torsoWidth = 0.66;
  let torsoDepth = 0.38;
  let torsoHeight = 0.77;

  if (style.type === "heavy") {
    torsoWidth = 0.92;
    torsoDepth = 0.5;
    torsoHeight = 0.83;
  }

  if (style.type === "scientist" || style.type === "medic") {
    torsoWidth = 0.72;
    torsoDepth = 0.42;
  }

  if (style.type === "athlete" || style.type === "racer") {
    torsoWidth = 0.61;
    torsoDepth = 0.36;
  }

  box(group,outfit,0,1.32,0,torsoWidth,torsoHeight,torsoDepth);

  // Ръце
  for (const side of [-1,1]) {
    const armMaterial = style.type === "scientist" ? mats.white : outfit;
    const arm = box(group,armMaterial,side*(torsoWidth/2+0.12),1.31,0,0.23,0.65,0.24);
    arm.rotation.z = side * -0.07;

    sphere(group,skin,side*(torsoWidth/2+0.12),0.94,0,0.14,0.14,0.14);
  }

  // Раменни и професионални детайли
  if (style.type === "firefighter" || style.type === "rescue" || style.type === "builder") {
    box(group,MATERIAL("#f8d64e"),0,1.38,0.205,torsoWidth*0.94,0.075,0.025);
    box(group,MATERIAL("#f8d64e"),0,1.1,0.205,torsoWidth*0.94,0.075,0.025);
  }

  if (style.type === "medic") {
    box(group,MATERIAL("#ffffff"),0.22,1.35,0.22,0.18,0.5,0.04);
    box(group,MATERIAL("#d94152"),0.22,1.35,0.25,0.07,0.27,0.03);
  }

  if (style.type === "scientist") {
    box(group,MATERIAL("#ffffff"),0,1.32,0.22,0.22,0.72,0.06);
    box(group,MATERIAL("#d8e0e9"),-0.18,1.1,0.23,0.17,0.2,0.04);
  }

  if (style.type === "guard" || style.type === "captain" || style.type === "leader") {
    box(group,MATERIAL("#f0c64e"),0.22,1.48,0.21,0.16,0.19,0.04);
  }

  if (style.type === "heavy") {
    sphere(group,MATERIAL("#697789"),-0.42,1.6,0,0.28,0.25,0.3);
    sphere(group,MATERIAL("#697789"),0.42,1.6,0,0.28,0.25,0.3);
    box(group,MATERIAL("#8a99a8"),0,1.33,0.22,0.55,0.34,0.12);
  }

  if (style.type === "racer" || style.type === "athlete") {
    box(group,MATERIAL("#ffffff"),0,1.35,0.205,0.1,0.62,0.035);
  }

  if (style.type === "hacker" || style.type === "infiltrator") {
    box(group,MATERIAL("#151a25"),0,1.34,0.21,0.7,0.18,0.04);
  }

  // Колан
  box(group,MATERIAL("#252b37"),0,0.99,0,torsoWidth*0.98,0.11,torsoDepth*1.1);

  if (style.type === "builder" || style.type === "mechanic" || style.type === "miner") {
    for (const side of [-1,1]) {
      box(group,MATERIAL("#8a6b45"),side*0.28,0.98,0.24,0.17,0.2,0.09);
    }
  }

  // Глава
  sphere(group,skin,0,1.91,0,0.34,0.38,0.32);

  // Лице
  sphere(group,MATERIAL("#202638"),-0.12,1.96,0.285,0.045,0.045,0.025);
  sphere(group,MATERIAL("#202638"),0.12,1.96,0.285,0.045,0.045,0.025);

  // Професионална шапка / каска
  createHat(group,style.hat,color);

  // Раница и предмети
  if (["adventure","scout","survivor","tracker","nomad"].includes(style.type)) {
    box(group,MATERIAL("#795d3c"),0,1.22,-0.29,0.56,0.65,0.27);
  }

  addItem(group,style.item,color);

  // Име и професия
  group.add(roundedLabel(player.name || "Player",role));

  // Локалният герой има леко подчертана светлина
  if (isLocal) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.48,0.56,32),
      new THREE.MeshBasicMaterial({color:0x5be3db,side:THREE.DoubleSide})
    );
    ring.rotation.x = -Math.PI/2;
    ring.position.y = 0.025;
    group.add(ring);
  }

  return group;
}

function addWorld() {
  const hemi = new THREE.HemisphereLight(0xdff4ff,0x59614d,2.1);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff,2.2);
  sun.position.set(-12,20,10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024,1024);
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(100,100),
    MATERIAL("#718c79")
  );
  ground.rotation.x = -Math.PI/2;
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  scene.add(ground);

  // Площад и улици
  const roadMat = MATERIAL("#444c57");
  const road = new THREE.Mesh(new THREE.PlaneGeometry(100,9),roadMat);
  road.rotation.x = -Math.PI/2;
  road.position.set(0,0.005,-10);
  scene.add(road);

  const road2 = new THREE.Mesh(new THREE.PlaneGeometry(9,100),roadMat);
  road2.rotation.x = -Math.PI/2;
  road2.position.set(10,0.006,0);
  scene.add(road2);

  const lineMat = MATERIAL("#f6d66b");
  for (let i=-45;i<=45;i+=5) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.16,0.025,2.2),lineMat);
    line.position.set(i,0.03,-10);
    scene.add(line);
  }

  // Сгради
  const buildingColors = ["#9aabb3","#a7a08e","#758c9b","#b1a28e","#7c8e82"];

  for (let i=0;i<18;i++) {
    const x = (i%6)*12-30;
    const z = Math.floor(i/6)*13-28;
    if (Math.abs(x)<8 && Math.abs(z)<8) continue;

    const h = 3+Math.random()*5;
    const w = 4+Math.random()*2.5;

    const building = new THREE.Mesh(
      new THREE.BoxGeometry(w,h,4.5),
      MATERIAL(buildingColors[i%buildingColors.length])
    );

    building.position.set(x,h/2,z);
    building.castShadow = true;
    building.receiveShadow = true;
    scene.add(building);

    for (let y=1;y<h-0.5;y+=1.3) {
      for (let wx=-1;wx<=1;wx+=2) {
        const windowMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.55,0.55,0.05),
          MATERIAL("#bce9ee",0.3)
        );
        windowMesh.position.set(x+wx*w*0.25,y,z+2.28);
        scene.add(windowMesh);
      }
    }
  }

  // Дървета
  for (let i=0;i<22;i++) {
    const x = Math.random()*70-35;
    const z = Math.random()*70-35;

    if (Math.abs(x)<8 && Math.abs(z)<8) continue;

    cylinder(scene,MATERIAL("#65472e"),x,0.8,z,0.16,0.22,1.6);
    sphere(scene,MATERIAL("#347b55"),x,2,z,0.85,1.1,0.85);
  }
}

function initThree() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color("#9bc6d5");
  scene.fog = new THREE.Fog("#9bc6d5",35,85);

  camera = new THREE.PerspectiveCamera(
    65,
    canvasHost.clientWidth / canvasHost.clientHeight,
    0.1,
    150
  );

  renderer = new THREE.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,2));
  renderer.setSize(canvasHost.clientWidth,canvasHost.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  canvasHost.appendChild(renderer.domElement);
  clock = new THREE.Clock();

  addWorld();
  addControls();

  window.addEventListener("resize",resizeRenderer);
  animate();
}

function resizeRenderer() {
  if (!renderer || !camera) return;

  const w = canvasHost.clientWidth;
  const h = canvasHost.clientHeight;

  if (!w || !h) return;

  camera.aspect = w/h;
  camera.updateProjectionMatrix();
  renderer.setSize(w,h);
}

function addControls() {
  const controls = document.createElement("div");
  controls.id = "mcControls";

  controls.innerHTML = `
    <div id="mcLookZone"></div>
    <div id="mcJoystick">
      <div id="mcJoystickKnob"></div>
    </div>
    <button id="mcRun" type="button">RUN</button>
  `;

  canvasHost.appendChild(controls);

  const joystick = $("mcJoystick");
  const knob = $("mcJoystickKnob");
  const lookZone = $("mcLookZone");
  const runButton = $("mcRun");

  function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const cx = rect.left + rect.width/2;
    const cy = rect.top + rect.height/2;

    let dx = event.clientX-cx;
    let dy = event.clientY-cy;

    const distance = Math.hypot(dx,dy);
    const limit = JOYSTICK_RADIUS;

    if (distance > limit) {
      dx = dx/distance*limit;
      dy = dy/distance*limit;
    }

    knob.style.transform = `translate(${dx}px,${dy}px)`;

    movement.x = dx/limit;
    movement.z = dy/limit;
  }

  joystick.addEventListener("pointerdown",event => {
    event.preventDefault();
    event.stopPropagation();

    if (joystickPointer !== null) return;

    joystickPointer = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    updateJoystick(event);
  });

  joystick.addEventListener("pointermove",event => {
    if (event.pointerId !== joystickPointer) return;
    event.preventDefault();
    updateJoystick(event);
  });

  function stopJoystick(event) {
    if (event.pointerId !== joystickPointer) return;

    joystickPointer = null;
    movement.x = 0;
    movement.z = 0;
    knob.style.transform = "translate(0px,0px)";
  }

  joystick.addEventListener("pointerup",stopJoystick);
  joystick.addEventListener("pointercancel",stopJoystick);
  joystick.addEventListener("lostpointercapture",stopJoystick);

  lookZone.addEventListener("pointerdown",event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    event.preventDefault();
    lookPointer = event.pointerId;
    previousLookX = event.clientX;
    previousLookY = event.clientY;
    lookZone.setPointerCapture(event.pointerId);
  });

  lookZone.addEventListener("pointermove",event => {
    if (event.pointerId !== lookPointer) return;

    const dx = event.clientX-previousLookX;
    const dy = event.clientY-previousLookY;

    previousLookX = event.clientX;
    previousLookY = event.clientY;

    cameraAngle -= dx*0.006;
    cameraPitch = Math.max(-0.05,Math.min(0.65,cameraPitch+dy*0.0025));
  });

  function stopLook(event) {
    if (event.pointerId === lookPointer) lookPointer = null;
  }

  lookZone.addEventListener("pointerup",stopLook);
  lookZone.addEventListener("pointercancel",stopLook);
  lookZone.addEventListener("lostpointercapture",stopLook);

  runButton.addEventListener("pointerdown",event => {
    event.preventDefault();
    running = true;
  });

  runButton.addEventListener("pointerup",() => running=false);
  runButton.addEventListener("pointercancel",() => running=false);
  runButton.addEventListener("lostpointercapture",() => running=false);
  runButton.addEventListener("contextmenu",event => event.preventDefault());
}

function selectedHero() {
  const id = Number(heroSelect?.value || 0);
  return HEROES[Math.max(0,Math.min(HEROES.length-1,id))] || HEROES[0];
}

function fillMenus() {
  if (heroSelect) {
    heroSelect.innerHTML = "";

    HEROES.forEach(hero => {
      const option = document.createElement("option");
      option.value = hero.id;
      option.textContent = `${hero.name} — ${hero.role}`;
      heroSelect.appendChild(option);
    });
  }

  if (modeSelect) {
    modeSelect.innerHTML = "";

    MODES.forEach(mode => {
      const option = document.createElement("option");
      option.value = mode.id;
      option.textContent = mode.name;
      modeSelect.appendChild(option);
    });
  }

  updateHeroPreview();
}

function updateHeroPreview() {
  const hero = selectedHero();
  if (!hero) return;

  if ($("heroName")) $("heroName").textContent = hero.name;
  if ($("heroRole")) $("heroRole").textContent = hero.role;

  const mini = $("miniFigure");
  if (mini) mini.style.setProperty("--hero",hero.color || "#55d6ff");
}

function setStatus(message) {
  if (statusText) statusText.textContent = message;
}

function connectSocket() {
  if (!socket) {
    socket = io({
      transports:["websocket","polling"]
    });

    socket.on("connect",() => {
      myId = socket.id;
    });

    socket.on("connect_error",() => {
      setStatus("Проблем с връзката със сървъра.");
    });

    socket.on("room_created",data => {
      roomCode = data.code;
      if (roomCodeInput) roomCodeInput.value = roomCode;
      joinCurrentRoom();
    });

    socket.on("room_joined",data => {
      joined = true;
      roomCode = data.code;
      if (roomPill) roomPill.textContent = "ROOM " + roomCode;
      setStatus("Успешно влезе в стаята.");
      renderRoom(data);
      loadMission(data.mode);
    });

    socket.on("room_update",data => {
      renderRoom(data);
    });

    socket.on("mission_update",data => {
      updateMission(data);
    });

    socket.on("join_error",data => {
      setStatus(data.message || "Неуспешно присъединяване.");
    });
  }

  return socket;
}

function joinCurrentRoom() {
  if (!socket || !roomCode) return;

  const hero = selectedHero();

  socket.emit("join_room",{
    code:roomCode,
    name:(playerName?.value || "Player").trim().slice(0,16) || "Player",
    hero:hero ? hero.id : 0
  });
}

function createRoom() {
  const s = connectSocket();

  selectedMode = modeSelect?.value || "exploration";

  setStatus("Създаване на стая...");
  s.emit("create_room",{mode:selectedMode});
}

function joinRoom() {
  const code = (roomCodeInput?.value || "").trim().toUpperCase();

  if (code.length !== 5) {
    setStatus("Въведи валиден 5-символен код.");
    return;
  }

  roomCode = code;
  selectedMode = modeSelect?.value || "exploration";

  connectSocket();
  setStatus("Свързване със стаята...");
  joinCurrentRoom();
}

function renderRoom(data) {
  if (!data || !Array.isArray(data.players)) return;

  roomCode = data.code || roomCode;

  if (roomPill && roomCode) {
    roomPill.textContent = "ROOM " + roomCode;
  }

  const activeIds = new Set();

  data.players.forEach(player => {
    if (!player.id) return;

    activeIds.add(player.id);

    if (player.id === myId) {
      if (!localFigure) {
        localFigure = makeFigure(player,true);
        scene.add(localFigure);
        localFigure.position.set(player.x || 0,0,player.z || 0);
      }

      localFigure.userData.player = player;
      continue;
    }

    let figure = figures.get(player.id);

    if (!figure) {
      figure = makeFigure(player,false);
      scene.add(figure);
      figure.position.set(player.x || 0,0,player.z || 0);
      figure.userData.targetX = player.x || 0;
      figure.userData.targetZ = player.z || 0;
      figures.set(player.id,figure);
    } else {
      figure.userData.targetX = Number(player.x) || 0;
      figure.userData.targetZ = Number(player.z) || 0;

      // Ако героят или името се сменят, пресъздай модела.
      if (
        figure.userData.heroId !== Number(player.hero_id) ||
        figure.userData.playerName !== player.name
      ) {
        scene.remove(figure);
        figure = makeFigure(player,false);
        scene.add(figure);
        figure.position.set(player.x || 0,0,player.z || 0);
        figure.userData.targetX = player.x || 0;
        figure.userData.targetZ = player.z || 0;
        figures.set(player.id,figure);
      }
    }

    figure.userData.playerName = player.name;
  });

  for (const [id,figure] of figures.entries()) {
    if (!activeIds.has(id)) {
      scene.remove(figure);
      figures.delete(id);
    }
  }

  updatePlayersList(data.players);
}

function updatePlayersList(players) {
  const list = $("playersList");
  if (!list) return;

  list.innerHTML = "";

  if (!players.length) {
    list.innerHTML = '<p class="muted">Няма играчи.</p>';
    return;
  }

  players.forEach(player => {
    const row = document.createElement("div");
    row.className = "player";

    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = player.color || "#55d6ff";

    const label = document.createElement("span");
    label.textContent = `${player.name} — ${player.role}`;

    row.append(dot,label);
    list.appendChild(row);
  });
}

function loadMission(mode) {
  fetch(`/api/mission/${encodeURIComponent(mode)}`)
    .then(response => response.json())
    .then(data => updateMission(data))
    .catch(() => setStatus("Не успях да заредя мисията."));
}

function updateMission(data) {
  if (!data) return;

  if ($("missionTitle")) $("missionTitle").textContent = data.title || "Няма активна мисия";
  if ($("missionDesc")) $("missionDesc").textContent = `Режим: ${data.mode || selectedMode}`;
  if ($("reward")) $("reward").textContent = data.reward ? data.reward + " XP" : "—";

  const completeBtn = $("completeBtn");
  if (completeBtn) completeBtn.disabled = !joined;
}

function completeMission() {
  if (!joined || !socket || !roomCode) return;

  socket.emit("complete_mission",{code:roomCode});
}

function readKeyboard() {
  let x = 0;
  let z = 0;

  if (keys["KeyA"] || keys["ArrowLeft"]) x -= 1;
  if (keys["KeyD"] || keys["ArrowRight"]) x += 1;
  if (keys["KeyW"] || keys["ArrowUp"]) z -= 1;
  if (keys["KeyS"] || keys["ArrowDown"]) z += 1;

  if (x || z) {
    const length = Math.hypot(x,z);
    x /= length;
    z /= length;
  }

  return {x,z};
}

function updateMovement(delta) {
  if (!localFigure || !joined) return;

  const keyboard = readKeyboard();

  let inputX = keyboard.x;
  let inputZ = keyboard.z;

  if (Math.abs(movement.x)>0.05 || Math.abs(movement.z)>0.05) {
    inputX = movement.x;
    inputZ = movement.z;
  }

  const length = Math.hypot(inputX,inputZ);

  if (length > 0.05) {
    const angle = cameraAngle;

    const forwardX = -Math.sin(angle);
    const forwardZ = -Math.cos(angle);
    const rightX = Math.cos(angle);
    const rightZ = -Math.sin(angle);

    const moveX = rightX*inputX + forwardX*(-inputZ);
    const moveZ = rightZ*inputX + forwardZ*(-inputZ);

    const hero = selectedHero();
    const speed = Number(hero?.speed || 1);
    const velocity = (running ? 7.5 : 4.2) * speed;

    localFigure.position.x += moveX*velocity*delta;
    localFigure.position.z += moveZ*velocity*delta;

    localFigure.position.x = THREE.MathUtils.clamp(localFigure.position.x,-24,24);
    localFigure.position.z = THREE.MathUtils.clamp(localFigure.position.z,-24,24);

    const targetRotation = Math.atan2(moveX,moveZ);
    let diff = targetRotation-localFigure.rotation.y;
    diff = Math.atan2(Math.sin(diff),Math.cos(diff));
    localFigure.rotation.y += diff*Math.min(1,delta*12);

    // Леко движение на тялото при ходене.
    const bob = Math.sin(performance.now()*0.012)*0.035;
    localFigure.position.y = Math.abs(bob);

    const now = performance.now();

    if (now-lastMoveSent > 90) {
      const x = localFigure.position.x;
      const z = localFigure.position.z;

      if (Math.abs(x-lastSentX)>0.015 || Math.abs(z-lastSentZ)>0.015) {
        socket.emit("move",{code:roomCode,x,z});
        lastSentX = x;
        lastSentZ = z;
      }

      lastMoveSent = now;
    }
  } else {
    localFigure.position.y = 0;
  }
}

function updateCamera(delta) {
  if (!localFigure) return;

  const target = localFigure.position;

  const horizontal = Math.cos(cameraPitch)*cameraDistance;
  const vertical = Math.sin(cameraPitch)*cameraDistance;

  const desired = new THREE.Vector3(
    target.x + Math.sin(cameraAngle)*horizontal,
    target.y + 2.2 + vertical,
    target.z + Math.cos(cameraAngle)*horizontal
  );

  camera.position.lerp(desired,Math.min(1,delta*7));

  const lookAt = new THREE.Vector3(
    target.x,
    target.y+1.25,
    target.z
  );

  camera.lookAt(lookAt);
}

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(),0.05);

  updateMovement(delta);

  for (const figure of figures.values()) {
    const tx = figure.userData.targetX ?? figure.position.x;
    const tz = figure.userData.targetZ ?? figure.position.z;

    figure.position.x += (tx-figure.position.x)*Math.min(1,delta*9);
    figure.position.z += (tz-figure.position.z)*Math.min(1,delta*9);
  }

  updateCamera(delta);

  if (renderer && scene && camera) {
    renderer.render(scene,camera);
  }
}

window.addEventListener("keydown",event => {
  keys[event.code] = true;

  if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(event.code)) {
    event.preventDefault();
  }
});

window.addEventListener("keyup",event => {
  keys[event.code] = false;
});

window.addEventListener("blur",() => {
  Object.keys(keys).forEach(key => keys[key]=false);
  running = false;
});

if (heroSelect) heroSelect.addEventListener("change",updateHeroPreview);
if (modeSelect) modeSelect.addEventListener("change",() => {
  selectedMode = modeSelect.value;
});

if (createBtn) createBtn.addEventListener("click",createRoom);
if (joinBtn) joinBtn.addEventListener("click",joinRoom);

if ($("completeBtn")) {
  $("completeBtn").addEventListener("click",completeMission);
}

fillMenus();
initThree();

})();
