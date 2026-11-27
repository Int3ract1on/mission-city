
const heroes = GAME_DATA.heroes;
const modes = GAME_DATA.modes;
const $ = id => document.getElementById(id);

const heroSelect = $("heroSelect");
const modeSelect = $("modeSelect");

heroes.forEach(h => heroSelect.add(new Option(`${h.name} — ${h.role}`, h.id)));
modes.forEach(m => modeSelect.add(new Option(m.name, m.id)));

function updateHero() {
  const h = heroes.find(x => x.id === Number(heroSelect.value)) || heroes[0];
  if (!h) return;
  $("heroName").textContent = h.name;
  $("heroRole").textContent = h.role;
  $("miniFigure").style.setProperty("--hero", h.color);
}

heroSelect.addEventListener("change", updateHero);
updateHero();

const socket = io();

let roomCode = null;
let myId = null;
let scene, camera, renderer, clock;
let myFigure = null;
let figures = {};
let keys = {};
let moveTimer = 0;
let position = { x: 0, z: 0 };
let joystick = { x: 0, z: 0 };
let joystickPointer = null;

const sceneHost = $("gameCanvas");

function init3D() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9bcbd8);
  scene.fog = new THREE.Fog(0x9bcbd8, 28, 75);

  camera = new THREE.PerspectiveCamera(
    55,
    sceneHost.clientWidth / sceneHost.clientHeight,
    0.1,
    100
  );

  camera.position.set(0, 7, 9);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(sceneHost.clientWidth, sceneHost.clientHeight);
  renderer.shadowMap.enabled = true;
  sceneHost.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x61715f, 2));

  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-8, 15, 8);
  sun.castShadow = true;
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ color: 0x78966f, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 60),
    new THREE.MeshStandardMaterial({ color: 0x414b59 })
  );
  road.rotation.x = -Math.PI / 2;
  road.position.y = -0.08;
  scene.add(road);

  for (let z = -27; z < 30; z += 4) {
    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 1.8),
      new THREE.MeshBasicMaterial({ color: 0xf5d77b })
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, -0.06, z);
    scene.add(line);
  }

  for (let i = 0; i < 24; i++) {
    const x = (Math.random() - 0.5) * 48;
    const z = (Math.random() - 0.5) * 48;
    if (Math.abs(x) < 8) continue;

    const h = 2 + Math.random() * 5;
    const building = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, h, 2.5),
      new THREE.MeshStandardMaterial({
        color: [0x8795a7, 0xb6a9a0, 0x8c9caa, 0xc0b7a5][i % 4]
      })
    );

    building.position.set(x, h / 2, z);
    building.castShadow = true;
    building.receiveShadow = true;
    scene.add(building);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(2.65, 0.18, 2.65),
      new THREE.MeshStandardMaterial({ color: 0x45536a })
    );
    roof.position.set(x, h + 0.08, z);
    scene.add(roof);
  }

  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(1.2, 0.12, 8, 32),
    new THREE.MeshStandardMaterial({
      color: 0xffcf5a,
      emissive: 0x664400
    })
  );
  marker.rotation.x = Math.PI / 2;
  marker.position.set(5, 0.12, -5);
  scene.add(marker);

  createJoystick();
  clock = new THREE.Clock();
  animate();
}

function makeFigure(color) {
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color });

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.7, 4, 8),
    material
  );
  body.position.y = 1.05;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xffd5b5 })
  );
  head.position.y = 1.85;
  head.castShadow = true;
  group.add(head);

  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x172033 });

  for (const x of [-0.13, 0.13]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 8, 8),
      eyeMaterial
    );
    eye.position.set(x, 1.9, 0.33);
    group.add(eye);
  }

  for (const x of [-0.24, 0.24]) {
    const leg = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.12, 0.42, 3, 6),
      material
    );
    leg.position.set(x, 0.28, 0);
    group.add(leg);
  }

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.035, 6, 24),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  group.add(ring);

  return group;
}

// Виртуален джойстик за телефон
function createJoystick() {
  const oldControls = document.querySelector(".mobile-controls");
  if (oldControls) oldControls.style.display = "none";

  const base = document.createElement("div");
  base.id = "virtualJoystick";

  Object.assign(base.style, {
    position: "absolute",
    left: "22px",
    bottom: "22px",
    width: "130px",
    height: "130px",
    borderRadius: "50%",
    background: "rgba(10,20,35,0.55)",
    border: "2px solid rgba(255,255,255,0.65)",
    zIndex: "20",
    touchAction: "none",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    userSelect: "none"
  });

  const knob = document.createElement("div");
  Object.assign(knob.style, {
    width: "52px",
    height: "52px",
    borderRadius: "50%",
    background: "rgba(255,255,255,0.85)",
    boxShadow: "0 2px 12px rgba(0,0,0,0.4)",
    pointerEvents: "none",
    transform: "translate(0px,0px)"
  });

  base.appendChild(knob);

  if (getComputedStyle(sceneHost).position === "static") {
    sceneHost.style.position = "relative";
  }

  sceneHost.appendChild(base);

  function reset() {
    joystick.x = 0;
    joystick.z = 0;
    knob.style.transform = "translate(0px,0px)";
    joystickPointer = null;
  }

  base.addEventListener("pointerdown", e => {
    e.preventDefault();
    joystickPointer = e.pointerId;
    base.setPointerCapture(e.pointerId);
    moveJoystick(e);
  });

  base.addEventListener("pointermove", e => {
    if (e.pointerId === joystickPointer) {
      e.preventDefault();
      moveJoystick(e);
    }
  });

  base.addEventListener("pointerup", e => {
    if (e.pointerId === joystickPointer) reset();
  });

  base.addEventListener("pointercancel", reset);
  base.addEventListener("lostpointercapture", reset);

  function moveJoystick(e) {
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = e.clientX - cx;
    let dy = e.clientY - cy;

    const max = 38;
    const length = Math.hypot(dx, dy);

    if (length > max) {
      dx = dx / length * max;
      dy = dy / length * max;
    }

    joystick.x = dx / max;
    joystick.z = dy / max;

    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  if (myFigure) {
    let dx = joystick.x;
    let dz = joystick.z;

    if (keys.w || keys.ArrowUp) dz -= 1;
    if (keys.s || keys.ArrowDown) dz += 1;
    if (keys.a || keys.ArrowLeft) dx -= 1;
    if (keys.d || keys.ArrowRight) dx += 1;

    const length = Math.hypot(dx, dz);

    if (length > 0.12) {
      dx /= Math.max(length, 1);
      dz /= Math.max(length, 1);

      const speed = 5;

      position.x += dx * speed * dt;
      position.z += dz * speed * dt;

      position.x = Math.max(-24, Math.min(24, position.x));
      position.z = Math.max(-24, Math.min(24, position.z));

      myFigure.position.set(position.x, 0, position.z);
      myFigure.rotation.y = Math.atan2(dx, dz);

      // Камерата следва героя отзад
      const angle = myFigure.rotation.y;
      const cameraDistance = 8;

      const targetX = position.x - Math.sin(angle) * cameraDistance;
      const targetZ = position.z - Math.cos(angle) * cameraDistance;

      camera.position.x += (targetX - camera.position.x) * 0.09;
      camera.position.z += (targetZ - camera.position.z) * 0.09;
      camera.position.y += (6 - camera.position.y) * 0.06;

      camera.lookAt(position.x, 1.1, position.z);
    }

    moveTimer += dt;

    if (moveTimer > 0.12 && roomCode) {
      socket.emit("move", {
        code: roomCode,
        x: position.x,
        z: position.z
      });
      moveTimer = 0;
    }
  }

  renderer.render(scene, camera);
}

function resize() {
  if (!renderer) return;
  camera.aspect = sceneHost.clientWidth / sceneHost.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(sceneHost.clientWidth, sceneHost.clientHeight);
}

window.addEventListener("resize", resize);

document.addEventListener("keydown", e => {
  keys[e.key] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
    e.preventDefault();
  }
});

document.addEventListener("keyup", e => {
  keys[e.key] = false;
});

window.addEventListener("blur", () => {
  keys = {};
  joystick.x = 0;
  joystick.z = 0;
});

function setStatus(text) {
  $("status").textContent = text;
}

function join(code) {
  socket.emit("join_room", {
    code,
    name: $("playerName").value || "Player",
    hero: Number(heroSelect.value)
  });
}

$("createBtn").onclick = () => {
  socket.emit("create_room", { mode: modeSelect.value });
};

$("joinBtn").onclick = () => join($("roomCode").value);

socket.on("connect", () => {
  myId = socket.id;
});

socket.on("room_created", data => {
  roomCode = data.code;
  $("roomCode").value = data.code;
  join(data.code);
  setStatus("Стаята е създадена. Изпрати кода на приятел.");
});

socket.on("join_error", data => setStatus(data.message));

socket.on("room_joined", data => {
  roomCode = data.code;
  $("roomPill").textContent = "ROOM " + data.code;
  $("completeBtn").disabled = false;
  setStatus("Свързан си! Покани приятел с код " + data.code);
  renderRoom(data);
});

socket.on("room_update", renderRoom);

socket.on("mission_update", data => {
  showMission(data.mission, data.completed);
});

function showMission(title, completed) {
  $("missionTitle").textContent = title;
  $("missionDesc").textContent =
    `Общи завършени мисии: ${completed || 0}. Работете заедно и се придвижете до маркера.`;
  $("reward").textContent = "150 XP";
}

function renderRoom(data) {
  if (!data) return;

  showMission(data.mission, data.completed);
  $("playersList").innerHTML = "";

  data.players.forEach(p => {
    const el = document.createElement("div");
    el.className = "player";

    const dot = document.createElement("span");
    dot.className = "dot";
    dot.style.background = p.color;

    const name = document.createElement("b");
    name.textContent = p.name + (p.id === myId ? " (ти)" : "");

    const hero = document.createElement("small");
    hero.textContent = p.hero;

    el.append(dot, name, hero);
    $("playersList").appendChild(el);

    if (p.id === myId) {
      if (!myFigure) {
        myFigure = makeFigure(p.color);
        scene.add(myFigure);
      }

      position = { x: p.x, z: p.z };
      myFigure.position.set(p.x, 0, p.z);
    } else {
      if (!figures[p.id]) {
        figures[p.id] = makeFigure(p.color);
        scene.add(figures[p.id]);
      }

      figures[p.id].position.set(p.x, 0, p.z);
    }
  });

  const ids = data.players.map(p => p.id);

  Object.keys(figures).forEach(id => {
    if (!ids.includes(id)) {
      scene.remove(figures[id]);
      delete figures[id];
    }
  });
}

$("completeBtn").onclick = () => {
  if (roomCode) {
    socket.emit("complete_mission", { code: roomCode });
  }
};

function renderModes() {
  $("modeCards").innerHTML = "";

  modes.forEach(m => {
    const el = document.createElement("div");
    el.className = "mode-card";

    const title = document.createElement("b");
    title.textContent = m.name;

    const desc = document.createElement("small");
    desc.textContent = m.desc;

    el.append(title, desc);

    el.onclick = () => {
      modeSelect.value = m.id;

      document.querySelectorAll(".mode-card").forEach(card => {
        card.classList.remove("active");
      });

      el.classList.add("active");
      setStatus("Избран режим: " + m.name + ". Създай нова стая, за да го стартираш.");
    };

    $("modeCards").appendChild(el);
  });
}

init3D();
renderModes();
