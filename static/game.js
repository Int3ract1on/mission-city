
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const heroes = GAME_DATA.heroes || [];
  const modes = GAME_DATA.modes || [];

  const heroSelect = $("heroSelect");
  const modeSelect = $("modeSelect");
  const sceneHost = $("gameCanvas");

  // ---------------- HEROES AND MODES ----------------

  heroSelect.innerHTML = "";
  modeSelect.innerHTML = "";

  heroes.forEach(hero => {
    heroSelect.add(new Option(`${hero.name} — ${hero.role}`, hero.id));
  });

  modes.forEach(mode => {
    modeSelect.add(new Option(mode.name, mode.id));
  });

  function updateHero() {
    const hero = heroes.find(
      h => h.id === Number(heroSelect.value)
    ) || heroes[0];

    if (!hero) return;

    $("heroName").textContent = hero.name;
    $("heroRole").textContent = hero.role;
    $("miniFigure").style.setProperty("--hero", hero.color);
  }

  heroSelect.addEventListener("change", updateHero);
  updateHero();

  // ---------------- MULTIPLAYER ----------------

  const socket = io();

  let roomCode = null;
  let myId = null;

  // ---------------- GAME STATE ----------------

  let scene;
  let camera;
  let renderer;
  let clock;

  let myFigure = null;
  const figures = {};
  const remoteTargets = {};

  const keys = {};

  let position = { x: 0, z: 0 };
  let moveTimer = 0;

  let joystickX = 0;
  let joystickY = 0;
  let joystickPointer = null;

  let isRunning = false;
  let currentRotation = Math.PI;

  const WALK_SPEED = 4.2;
  const RUN_SPEED = 7.2;
  const CAMERA_DISTANCE = 7.5;
  const CAMERA_HEIGHT = 4.5;

  // ---------------- SCENE ----------------

  function init3D() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bcbd8);
    scene.fog = new THREE.Fog(0x9bcbd8, 35, 90);

    camera = new THREE.PerspectiveCamera(
      60,
      sceneHost.clientWidth / sceneHost.clientHeight,
      0.1,
      150
    );

    camera.position.set(0, CAMERA_HEIGHT, CAMERA_DISTANCE);

    renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance"
    });

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 1.7)
    );

    renderer.setSize(
      sceneHost.clientWidth,
      sceneHost.clientHeight
    );

    renderer.shadowMap.enabled = false;
    sceneHost.appendChild(renderer.domElement);

    scene.add(
      new THREE.HemisphereLight(0xffffff, 0x61715f, 2)
    );

    const sunlight = new THREE.DirectionalLight(0xffffff, 2);
    sunlight.position.set(-8, 15, 8);
    scene.add(sunlight);

    // Ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(70, 70),
      new THREE.MeshStandardMaterial({
        color: 0x78966f,
        roughness: 1
      })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.12;
    scene.add(ground);

    // Road
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 70),
      new THREE.MeshStandardMaterial({
        color: 0x414b59
      })
    );

    road.rotation.x = -Math.PI / 2;
    road.position.y = -0.07;
    scene.add(road);

    // Road markings
    for (let z = -32; z < 35; z += 4) {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.18, 1.8),
        new THREE.MeshBasicMaterial({
          color: 0xf5d77b
        })
      );

      line.rotation.x = -Math.PI / 2;
      line.position.set(0, -0.05, z);
      scene.add(line);
    }

    // Buildings
    const buildingColors = [
      0x8795a7,
      0xb6a9a0,
      0x8c9caa,
      0xc0b7a5
    ];

    for (let i = 0; i < 30; i++) {
      const x = (Math.random() - 0.5) * 55;
      const z = (Math.random() - 0.5) * 55;

      if (Math.abs(x) < 8) continue;

      const height = 2.5 + Math.random() * 5;

      const building = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, height, 2.8),
        new THREE.MeshStandardMaterial({
          color: buildingColors[i % buildingColors.length]
        })
      );

      building.position.set(x, height / 2, z);
      scene.add(building);

      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(2.95, 0.18, 2.95),
        new THREE.MeshStandardMaterial({
          color: 0x45536a
        })
      );

      roof.position.set(x, height + 0.08, z);
      scene.add(roof);
    }

    // Mission marker
    const marker = new THREE.Group();

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.09, 8, 32),
      new THREE.MeshStandardMaterial({
        color: 0xffcf5a,
        emissive: 0x664400
      })
    );

    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    marker.add(ring);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 2, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffcf5a
      })
    );

    beacon.position.y = 1.2;
    marker.add(beacon);

    marker.position.set(5, 0, -5);
    scene.add(marker);

    createMobileControls();

    clock = new THREE.Clock();

    animate();
  }

  // ---------------- CHARACTER ----------------

  function makeFigure(color) {
    const group = new THREE.Group();

    const material = new THREE.MeshStandardMaterial({
      color: color
    });

    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.38, 0.65, 4, 8),
      material
    );

    body.position.y = 1.05;
    group.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 16, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffd5b5
      })
    );

    head.position.y = 1.82;
    group.add(head);

    const eyes = new THREE.MeshBasicMaterial({
      color: 0x172033
    });

    for (const x of [-0.12, 0.12]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 8, 8),
        eyes
      );

      eye.position.set(x, 1.87, 0.3);
      group.add(eye);
    }

    for (const x of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.11, 0.38, 3, 6),
        material
      );

      leg.position.set(x, 0.3, 0);
      group.add(leg);
    }

    return group;
  }

  // ---------------- MOBILE JOYSTICK ----------------

  function createMobileControls() {
    const old = document.querySelector(".mobile-controls");

    if (old) old.style.display = "none";

    const controls = document.createElement("div");

    Object.assign(controls.style, {
      position: "absolute",
      inset: "0",
      pointerEvents: "none",
      zIndex: "30"
    });

    sceneHost.style.position = "relative";
    sceneHost.appendChild(controls);

    // Joystick base
    const base = document.createElement("div");
    base.id = "gameJoystick";

    Object.assign(base.style, {
      position: "absolute",
      left: "22px",
      bottom: "22px",
      width: "124px",
      height: "124px",
      borderRadius: "50%",
      background: "rgba(12,22,38,0.55)",
      border: "2px solid rgba(255,255,255,0.7)",
      boxShadow: "0 5px 20px rgba(0,0,0,0.25)",
      pointerEvents: "auto",
      touchAction: "none",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    });

    const knob = document.createElement("div");

    Object.assign(knob.style, {
      width: "52px",
      height: "52px",
      borderRadius: "50%",
      background: "linear-gradient(145deg,#ffffff,#b9c9dc)",
      boxShadow: "0 3px 12px rgba(0,0,0,0.35)",
      transform: "translate(0px,0px)",
      pointerEvents: "none"
    });

    base.appendChild(knob);
    controls.appendChild(base);

    // Run button
    const runButton = document.createElement("button");

    runButton.textContent = "RUN";

    Object.assign(runButton.style, {
      position: "absolute",
      right: "24px",
      bottom: "35px",
      width: "76px",
      height: "76px",
      borderRadius: "50%",
      border: "2px solid rgba(255,255,255,0.8)",
      background: "rgba(25,145,95,0.85)",
      color: "#ffffff",
      fontWeight: "900",
      fontSize: "15px",
      boxShadow: "0 5px 18px rgba(0,0,0,0.3)",
      pointerEvents: "auto",
      touchAction: "none"
    });

    controls.appendChild(runButton);

    function resetJoystick() {
      joystickX = 0;
      joystickY = 0;
      joystickPointer = null;
      knob.style.transform = "translate(0px,0px)";
    }

    function moveJoystick(event) {
      const rect = base.getBoundingClientRect();

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      let dx = event.clientX - centerX;
      let dy = event.clientY - centerY;

      const max = 38;
      const distance = Math.hypot(dx, dy);

      if (distance > max) {
        dx = dx / distance * max;
        dy = dy / distance * max;
      }

      joystickX = dx / max;
      joystickY = dy / max;

      knob.style.transform =
        `translate(${dx}px, ${dy}px)`;
    }

    base.addEventListener("pointerdown", event => {
      event.preventDefault();

      if (joystickPointer !== null) return;

      joystickPointer = event.pointerId;
      base.setPointerCapture(event.pointerId);

      moveJoystick(event);
    });

    base.addEventListener("pointermove", event => {
      if (event.pointerId !== joystickPointer) return;

      event.preventDefault();
      moveJoystick(event);
    });

    base.addEventListener("pointerup", event => {
      if (event.pointerId === joystickPointer) {
        resetJoystick();
      }
    });

    base.addEventListener("pointercancel", resetJoystick);
    base.addEventListener("lostpointercapture", resetJoystick);

    runButton.addEventListener("pointerdown", event => {
      event.preventDefault();
      isRunning = true;
    });

    runButton.addEventListener("pointerup", event => {
      event.preventDefault();
      isRunning = false;
    });

    runButton.addEventListener("pointercancel", () => {
      isRunning = false;
    });

    runButton.addEventListener("lostpointercapture", () => {
      isRunning = false;
    });

    runButton.addEventListener("contextmenu", e => {
      e.preventDefault();
    });
  }

  // ---------------- KEYBOARD ----------------

  document.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();
    keys[key] = true;

    if (key === "shift") isRunning = true;

    if (
      ["arrowup", "arrowdown", "arrowleft", "arrowright", " "]
        .includes(key)
    ) {
      event.preventDefault();
    }
  });

  document.addEventListener("keyup", event => {
    const key = event.key.toLowerCase();
    keys[key] = false;

    if (key === "shift") isRunning = false;
  });

  window.addEventListener("blur", () => {
    Object.keys(keys).forEach(key => keys[key] = false);
    joystickX = 0;
    joystickY = 0;
    isRunning = false;
  });

  // ---------------- MOVEMENT ----------------

  function lerpAngle(current, target, amount) {
    let difference = target - current;

    while (difference < -Math.PI) difference += Math.PI * 2;
    while (difference > Math.PI) difference -= Math.PI * 2;

    return current + difference * amount;
  }

  function updateMovement(dt) {
    if (!myFigure) return;

    let x = joystickX;
    let z = joystickY;

    if (keys.w || keys.arrowup) z -= 1;
    if (keys.s || keys.arrowdown) z += 1;
    if (keys.a || keys.arrowleft) x -= 1;
    if (keys.d || keys.arrowright) x += 1;

    const length = Math.hypot(x, z);

    if (length > 0.08) {
      x /= Math.max(length, 1);
      z /= Math.max(length, 1);

      const speed = isRunning ? RUN_SPEED : WALK_SPEED;

      position.x += x * speed * dt;
      position.z += z * speed * dt;

      position.x = Math.max(-28, Math.min(28, position.x));
      position.z = Math.max(-28, Math.min(28, position.z));

      const targetRotation = Math.atan2(x, z);

      currentRotation = lerpAngle(
        currentRotation,
        targetRotation,
        Math.min(1, dt * 10)
      );

      myFigure.rotation.y = currentRotation;
    }

    myFigure.position.x = position.x;
    myFigure.position.z = position.z;

    // Camera stays behind the character
    const cameraX =
      position.x - Math.sin(currentRotation) * CAMERA_DISTANCE;

    const cameraZ =
      position.z - Math.cos(currentRotation) * CAMERA_DISTANCE;

    camera.position.x +=
      (cameraX - camera.position.x) * Math.min(1, dt * 5);

    camera.position.z +=
      (cameraZ - camera.position.z) * Math.min(1, dt * 5);

    camera.position.y +=
      (CAMERA_HEIGHT - camera.position.y) * Math.min(1, dt * 4);

    camera.lookAt(
      position.x,
      1.2,
      position.z
    );

    moveTimer += dt;

    if (moveTimer >= 0.1 && roomCode) {
      socket.emit("move", {
        code: roomCode,
        x: position.x,
        z: position.z
      });

      moveTimer = 0;
    }
  }

  // ---------------- OTHER PLAYERS ----------------

  function updateRemotePlayers(dt) {
    Object.keys(figures).forEach(id => {
      const figure = figures[id];
      const target = remoteTargets[id];

      if (!target) return;

      figure.position.x +=
        (target.x - figure.position.x) * Math.min(1, dt * 9);

      figure.position.z +=
        (target.z - figure.position.z) * Math.min(1, dt * 9);
    });
  }

  // ---------------- GAME LOOP ----------------

  function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.05);

    updateMovement(dt);
    updateRemotePlayers(dt);

    renderer.render(scene, camera);
  }

  function resize() {
    if (!renderer) return;

    const width = sceneHost.clientWidth;
    const height = sceneHost.clientHeight;

    if (!width || !height) return;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
  }

  window.addEventListener("resize", resize);

  // ---------------- ROOM AND MISSIONS ----------------

  function setStatus(message) {
    $("status").textContent = message;
  }

  function join(code) {
    socket.emit("join_room", {
      code: code,
      name: $("playerName").value || "Player",
      hero: Number(heroSelect.value)
    });
  }

  $("createBtn").onclick = () => {
    socket.emit("create_room", {
      mode: modeSelect.value
    });
  };

  $("joinBtn").onclick = () => {
    join($("roomCode").value.trim());
  };

  socket.on("connect", () => {
    myId = socket.id;
  });

  socket.on("connect_error", () => {
    setStatus("Проблем с връзката със сървъра.");
  });

  socket.on("room_created", data => {
    roomCode = data.code;
    $("roomCode").value = data.code;

    join(data.code);

    setStatus("Стаята е създадена. Изпрати кода на приятел.");
  });

  socket.on("join_error", data => {
    setStatus(data.message);
  });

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

    data.players.forEach(player => {
      const element = document.createElement("div");
      element.className = "player";

      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = player.color;

      const name = document.createElement("b");
      name.textContent =
        player.name + (player.id === myId ? " (ти)" : "");

      const hero = document.createElement("small");
      hero.textContent = player.hero;

      element.append(dot, name, hero);
      $("playersList").appendChild(element);

      if (player.id === myId) {
        if (!myFigure) {
          myFigure = makeFigure(player.color);
          scene.add(myFigure);

          position.x = player.x;
          position.z = player.z;

          myFigure.position.set(player.x, 0, player.z);
        }
      } else {
        if (!figures[player.id]) {
          figures[player.id] = makeFigure(player.color);
          scene.add(figures[player.id]);

          figures[player.id].position.set(
            player.x,
            0,
            player.z
          );
        }

        remoteTargets[player.id] = {
          x: player.x,
          z: player.z
        };
      }
    });

    const ids = data.players.map(player => player.id);

    Object.keys(figures).forEach(id => {
      if (!ids.includes(id)) {
        scene.remove(figures[id]);
        delete figures[id];
        delete remoteTargets[id];
      }
    });
  }

  $("completeBtn").onclick = () => {
    if (roomCode) {
      socket.emit("complete_mission", {
        code: roomCode
      });
    }
  };

  // ---------------- MODE CARDS ----------------

  function renderModes() {
    $("modeCards").innerHTML = "";

    modes.forEach(mode => {
      const card = document.createElement("div");
      card.className = "mode-card";

      const title = document.createElement("b");
      title.textContent = mode.name;

      const description = document.createElement("small");
      description.textContent = mode.desc;

      card.append(title, description);

      card.onclick = () => {
        modeSelect.value = mode.id;

        document.querySelectorAll(".mode-card").forEach(item => {
          item.classList.remove("active");
        });

        card.classList.add("active");

        setStatus(
          "Избран режим: " + mode.name +
          ". Създай нова стая, за да го стартираш."
        );
      };

      $("modeCards").appendChild(card);
    });
  }

  // ---------------- START ----------------

  renderModes();
  init3D();

})();

