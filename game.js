const heroes = GAME_DATA.heroes, modes = GAME_DATA.modes;
const $ = id => document.getElementById(id);
const heroSelect = $("heroSelect"), modeSelect = $("modeSelect");
heroes.forEach(h => heroSelect.add(new Option(`${h.name} — ${h.role}`, h.id)));
modes.forEach(m => modeSelect.add(new Option(m.name, m.id)));
function updateHero(){const h=heroes[+heroSelect.value];$("heroName").textContent=h.name;$("heroRole").textContent=h.role;$("miniFigure").style.setProperty("--hero",h.color)}
heroSelect.addEventListener("change",updateHero); updateHero();

const socket = io();
let roomCode=null, myId=null, scene, camera, renderer, clock, myFigure=null, figures={}, keys={}, moveTimer=0, position={x:0,z:0};
const sceneHost=$("gameCanvas");
function init3D(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x9bcbd8);scene.fog=new THREE.Fog(0x9bcbd8,28,75);
  camera=new THREE.PerspectiveCamera(55,sceneHost.clientWidth/sceneHost.clientHeight,.1,100);camera.position.set(0,12,19);camera.lookAt(0,0,0);
  renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(sceneHost.clientWidth,sceneHost.clientHeight);renderer.shadowMap.enabled=true;sceneHost.appendChild(renderer.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff,0x61715f,2));
  const sun=new THREE.DirectionalLight(0xffffff,2.2);sun.position.set(-8,15,8);sun.castShadow=true;scene.add(sun);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(60,60),new THREE.MeshStandardMaterial({color:0x78966f,roughness:1}));ground.rotation.x=-Math.PI/2;ground.position.y=-.12;ground.receiveShadow=true;scene.add(ground);
  const road=new THREE.Mesh(new THREE.PlaneGeometry(12,60),new THREE.MeshStandardMaterial({color:0x414b59}));road.rotation.x=-Math.PI/2;road.position.y=-.08;scene.add(road);
  for(let z=-27;z<30;z+=4){const line=new THREE.Mesh(new THREE.PlaneGeometry(.18,1.8),new THREE.MeshBasicMaterial({color:0xf5d77b}));line.rotation.x=-Math.PI/2;line.position.set(0,-.06,z);scene.add(line)}
  for(let i=0;i<24;i++){let x=(Math.random()-.5)*48,z=(Math.random()-.5)*48;if(Math.abs(x)<8)continue;const h=2+Math.random()*5;const b=new THREE.Mesh(new THREE.BoxGeometry(2.5,h,2.5),new THREE.MeshStandardMaterial({color:[0x8795a7,0xb6a9a0,0x8c9caa,0xc0b7a5][i%4]}));b.position.set(x,h/2,z);b.castShadow=true;b.receiveShadow=true;scene.add(b);const roof=new THREE.Mesh(new THREE.BoxGeometry(2.65,.18,2.65),new THREE.MeshStandardMaterial({color:0x45536a}));roof.position.set(x,h+.08,z);scene.add(roof)}
  const marker=new THREE.Mesh(new THREE.TorusGeometry(1.2,.12,8,32),new THREE.MeshStandardMaterial({color:0xffcf5a,emissive:0x664400}));marker.rotation.x=Math.PI/2;marker.position.set(5,.12,-5);scene.add(marker);
  clock=new THREE.Clock();animate();
}
function makeFigure(color){
  const g=new THREE.Group(),mat=new THREE.MeshStandardMaterial({color});
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.42,.7,4,8),mat);body.position.y=1.05;body.castShadow=true;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.38,16,12),new THREE.MeshStandardMaterial({color:0xffd5b5}));head.position.y=1.85;head.castShadow=true;g.add(head);
  const eyeMat=new THREE.MeshBasicMaterial({color:0x172033});
  for(let x of [-.13,.13]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),eyeMat);eye.position.set(x,1.9,.33);g.add(eye)}
  for(let x of [-.24,.24]){const leg=new THREE.Mesh(new THREE.CapsuleGeometry(.12,.42,3,6),mat);leg.position.set(x,.28,0);g.add(leg)}
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.56,.035,6,24),new THREE.MeshBasicMaterial({color:0xffffff}));ring.rotation.x=Math.PI/2;ring.position.y=.04;g.add(ring);
  return g;
}
function animate(){
  requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);
  if(myFigure){let dx=0,dz=0;if(keys.w||keys.ArrowUp)dz-=1;if(keys.s||keys.ArrowDown)dz+=1;if(keys.a||keys.ArrowLeft)dx-=1;if(keys.d||keys.ArrowRight)dx+=1;
    if(dx||dz){const len=Math.hypot(dx,dz);position.x+=dx/len*5*dt;position.z+=dz/len*5*dt;position.x=Math.max(-24,Math.min(24,position.x));position.z=Math.max(-24,Math.min(24,position.z));myFigure.position.set(position.x,0,position.z);myFigure.rotation.y=Math.atan2(dx,dz);camera.position.x+=(position.x-camera.position.x*.0)*.025;camera.position.z+=(position.z+18-camera.position.z)*.025;}
    moveTimer+=dt;if(moveTimer>.12&&roomCode){socket.emit("move",{code:roomCode,x:position.x,z:position.z});moveTimer=0}
  }
  Object.values(figures).forEach(f=>{f.rotation.y+=0;});
  renderer.render(scene,camera);
}
function resize(){if(!renderer)return;camera.aspect=sceneHost.clientWidth/sceneHost.clientHeight;camera.updateProjectionMatrix();renderer.setSize(sceneHost.clientWidth,sceneHost.clientHeight)}
window.addEventListener("resize",resize);init3D();
document.addEventListener("keydown",e=>{keys[e.key]=true;if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.preventDefault()});
document.addEventListener("keyup",e=>keys[e.key]=false);
document.querySelectorAll(".mobile-controls button").forEach(btn=>{
  const dir=btn.dataset.dir, map={up:"w",down:"s",left:"a",right:"d"};
  const start=e=>{e.preventDefault();keys[map[dir]]=true},end=e=>{e.preventDefault();keys[map[dir]]=false};
  btn.addEventListener("touchstart",start,{passive:false});btn.addEventListener("touchend",end,{passive:false});btn.addEventListener("mousedown",start);btn.addEventListener("mouseup",end);btn.addEventListener("mouseleave",end);
});
function setStatus(t){$("status").textContent=t}
function join(code){
  socket.emit("join_room",{code,name:$("playerName").value||"Player",hero:+heroSelect.value});
}
$("createBtn").onclick=()=>socket.emit("create_room",{mode:modeSelect.value});
$("joinBtn").onclick=()=>join($("roomCode").value);
socket.on("connect",()=>{myId=socket.id});
socket.on("room_created",data=>{roomCode=data.code;$("roomCode").value=data.code;join(data.code);setStatus("Стаята е създадена. Изпрати кода на приятел.")});
socket.on("join_error",d=>setStatus(d.message));
socket.on("room_joined",data=>{roomCode=data.code;$("roomPill").textContent="ROOM "+data.code;$("completeBtn").disabled=false;setStatus("Свързан си! Покани приятел с код "+data.code);renderRoom(data)});
socket.on("room_update",renderRoom);
socket.on("mission_update",d=>{showMission(d.mission,d.completed)});
function showMission(title,completed){$("missionTitle").textContent=title;$("missionDesc").textContent=`Общи завършени мисии: ${completed||0}. Работете заедно и се придвижете до маркера.`;$("reward").textContent="150 XP"}
function renderRoom(data){
  if(!data)return;
  showMission(data.mission,data.completed);
  $("playersList").innerHTML="";
  data.players.forEach(p=>{
    let el=document.createElement("div");el.className="player";el.innerHTML=`<span class="dot" style="background:${p.color}"></span><b></b><small></small>`;
    el.querySelector("b").textContent=p.name+(p.id===myId?" (ти)":"");el.querySelector("small").textContent=p.hero;$("playersList").appendChild(el);
    if(p.id===myId){if(!myFigure){myFigure=makeFigure(p.color);scene.add(myFigure)}position={x:p.x,z:p.z};myFigure.position.set(p.x,0,p.z)}
    else{if(!figures[p.id]){figures[p.id]=makeFigure(p.color);scene.add(figures[p.id])}figures[p.id].position.set(p.x,0,p.z)}
  });
  const ids=data.players.map(p=>p.id);Object.keys(figures).forEach(id=>{if(!ids.includes(id)){scene.remove(figures[id]);delete figures[id]}});
}
$("completeBtn").onclick=()=>{if(roomCode)socket.emit("complete_mission",{code:roomCode})};
function renderModes(){
  $("modeCards").innerHTML="";
  modes.forEach(m=>{const el=document.createElement("div");el.className="mode-card";const b=document.createElement("b"),s=document.createElement("small");b.textContent=m.name;s.textContent=m.desc;el.append(b,s);el.onclick=()=>{modeSelect.value=m.id;document.querySelectorAll(".mode-card").forEach(x=>x.classList.remove("active"));el.classList.add("active");setStatus("Избран режим: "+m.name+". Създай нова стая, за да го стартираш.")};$("modeCards").appendChild(el)});
}
renderModes();
