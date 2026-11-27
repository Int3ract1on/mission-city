
"use strict";

/* ==============================
   MISSION CITY — GAME ENGINE
   Third Person + Mobile Joystick
============================== */

const $ = id => document.getElementById(id);

const heroes = window.GAME_DATA?.heroes || [];
const modes = window.GAME_DATA?.modes || [];

const heroSelect = $("heroSelect");
const modeSelect = $("modeSelect");
const sceneHost = $("gameCanvas");

let socket;
let scene, camera, renderer, clock;
let myId = null;
let roomCode = null;
let myFigure = null;

let figures = {};
let remoteTargets = {};
let keys = {};

let position = { x: 0, z: 0 };
let moveDirection = { x: 0, z: 0 };

let joystick = { x: 0, z: 0, active: false };
let joystickPointer = null;

let moveTimer = 0;
let lastMove = { x: 0, z: 0 };

let currentMission = null;
let gameStarted = false;

const MOVE_SPEED = 5.5;
const RUN_SPEED = 8.5;

/* ==============================
   HERO AND MODE MENUS
============================== */

if (heroSelect) {
    heroSelect.innerHTML = "";

    heroes.forEach((hero, index) => {
        const option = new Option(
            `${hero.name} — ${hero.role}`,
            hero.id ?? index
        );

        heroSelect.add(option);
    });
}

if (modeSelect) {
    modeSelect.innerHTML = "";

    modes.forEach(mode => {
        modeSelect.add(
            new Option(mode.name, mode.id)
        );
    });
}

function selectedHero() {
    const index = Number(heroSelect?.selectedIndex || 0);
    return heroes[index] || {
        id: 0,
        name: "Nova",
        role: "Explorer",
        color: "#55d6ff"
    };
}

function updateHero() {
    const hero = selectedHero();

    if ($("heroName")) {
        $("heroName").textContent = hero.name;
    }

    if ($("heroRole")) {
        $("heroRole").textContent = hero.role || "Explorer";
    }

    if ($("miniFigure")) {
        $("miniFigure").style.setProperty(
            "--hero",
            hero.color || "#55d6ff"
        );
    }
}

heroSelect?.addEventListener("change", updateHero);
updateHero();

/* ==============================
   THREE.JS WORLD
============================== */

function init3D() {
    if (!sceneHost || typeof THREE === "undefined") {
        console.error("Three.js or gameCanvas is missing.");
        return;
    }

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x91c5d5);
    scene.fog = new THREE.Fog(0x91c5d5, 35, 100);

    camera = new THREE.PerspectiveCamera(
        65,
        Math.max(1, sceneHost.clientWidth) /
        Math.max(1, sceneHost.clientHeight),
        0.1,
        150
    );

    camera.position.set(0, 5, 9);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance"
    });

    renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, 2)
    );

    renderer.setSize(
        sceneHost.clientWidth || 800,
        sceneHost.clientHeight || 450
    );

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    sceneHost.appendChild(renderer.domElement);

    scene.add(
        new THREE.HemisphereLight(
            0xffffff,
            0x52634d,
            2
        )
    );

    const sunlight = new THREE.DirectionalLight(
        0xffffff,
        2.5
    );

    sunlight.position.set(-15, 25, 15);
    sunlight.castShadow = true;
    scene.add(sunlight);

    createWorld();

    clock = new THREE.Clock();

    window.addEventListener("resize", resizeGame);

    animate();
}

function createWorld() {
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(100, 100),
        new THREE.MeshStandardMaterial({
            color: 0x78966f,
            roughness: 1
        })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    const road = new THREE.Mesh(
        new THREE.PlaneGeometry(13, 100),
        new THREE.MeshStandardMaterial({
            color: 0x39434e,
            roughness: 0.9
        })
    );

    road.rotation.x = -Math.PI / 2;
    road.position.y = -0.06;
    scene.add(road);

    for (let z = -48; z < 50; z += 5) {
        const line = new THREE.Mesh(
            new THREE.PlaneGeometry(0.2, 2),
            new THREE.MeshBasicMaterial({
                color: 0xffd66b
            })
        );

        line.rotation.x = -Math.PI / 2;
        line.position.set(0, -0.045, z);
        scene.add(line);
    }

    const buildingColors = [
        0x8795a7,
        0xb6a9a0,
        0x8c9caa,
        0xc0b7a5,
        0x687c91,
        0x9a8b7b
    ];

    for (let i = 0; i < 38; i++) {
        const x = (Math.random() - 0.5) * 85;
        const z = (Math.random() - 0.5) * 85;

        if (Math.abs(x) < 10) continue;

        const height = 3 + Math.random() * 8;

        const building = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, height, 3.5),
            new THREE.MeshStandardMaterial({
                color: buildingColors[i % buildingColors.length]
            })
        );

        building.position.set(x, height / 2, z);
        building.castShadow = true;
        building.receiveShadow = true;
        scene.add(building);

        const roof = new THREE.Mesh(
            new THREE.BoxGeometry(3.65, 0.2, 3.65),
            new THREE.MeshStandardMaterial({
                color: 0x45536a
            })
        );

        roof.position.set(x, height + 0.1, z);
        scene.add(roof);

        for (let y = 1.5; y < height - 0.5; y += 1.7) {
            for (let side = -1; side <= 1; side += 2) {
                const windowMesh = new THREE.Mesh(
                    new THREE.BoxGeometry(0.65, 0.8, 0.08),
                    new THREE.MeshStandardMaterial({
                        color: 0x9ed9e8,
                        emissive: 0x18333d
                    })
                );

                windowMesh.position.set(
                    x + side * 1.78,
                    y,
                    z
                );

                scene.add(windowMesh);
            }
        }
    }

    createTree(-12, -8);
    createTree(12, -12);
    createTree(-14, 12);
    createTree(14, 15);
    createTree(-18, 2);
    createTree(18, -3);

    const missionMarker = new THREE.Mesh(
        new THREE.TorusGeometry(1.3, 0.12, 12, 40),
        new THREE.MeshStandardMaterial({
            color: 0xffcf5a,
            emissive: 0x664400
        })
    );

    missionMarker.rotation.x = Math.PI / 2;
    missionMarker.position.set(5, 0.15, -5);
    scene.add(missionMarker);
}

function createTree(x, z) {
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.3, 1.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x765034 })
    );

    trunk.position.set(x, 0.9, z);
    scene.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x347c48 })
    );

    leaves.position.set(x, 2.2, z);
    scene.add(leaves);
}

function resizeGame() {
    if (!renderer || !camera) return;

    const width = sceneHost.clientWidth || 800;
    const height = sceneHost.clientHeight || 450;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    renderer.setSize(width, height);
}

/* ==============================
   3D CHARACTER CREATION
============================== */

function makeFigure(player) {
    const group = new THREE.Group();

    const hero = heroes.find(h =>
        String(h.id) === String(player.hero_id) ||
        h.name === player.hero
    );

    const color = player.color ||
        hero?.color ||
        "#55d6ff";

    const material = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.75
    });

    const darkMaterial = new THREE.MeshStandardMaterial({
        color: 0x263344
    });

    const skinMaterial = new THREE.MeshStandardMaterial({
        color: 0xffc49b
    });

    const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.42, 0.65, 5, 10),
        material
    );

    body.position.y = 1.25;
    body.castShadow = true;
    group.add(body);

    const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.34, 16, 16),
        skinMaterial
    );

    head.position.y = 2.05;
    head.castShadow = true;
    group.add(head);

    const eyeMaterial = new THREE.MeshBasicMaterial({
        color: 0x17202b
    });

    for (const x of [-0.12, 0.12]) {
        const eye = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 8, 8),
            eyeMaterial
        );

        eye.position.set(x, 2.09, 0.29);
        group.add(eye);
    }

    const leftArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.12, 0.48, 4, 8),
        material
    );

    leftArm.position.set(-0.5, 1.3, 0);
    leftArm.rotation.z = -0.18;
    group.add(leftArm);

    const rightArm = leftArm.clone();
    rightArm.position.x = 0.5;
    rightArm.rotation.z = 0.18;
    group.add(rightArm);

    const leftLeg = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.14, 0.42, 4, 8),
        darkMaterial
    );

    leftLeg.position.set(-0.19, 0.42, 0);
    group.add(leftLeg);

    const rightLeg = leftLeg.clone();
    rightLeg.position.x = 0.19;
    group.add(rightLeg);

    const shoesMaterial = new THREE.MeshStandardMaterial({
        color: 0x151b26
    });

    for (const x of [-0.19, 0.19]) {
        const shoe = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.14, 0.42),
            shoesMaterial
        );

        shoe.position.set(x, 0.12, 0.08);
        group.add(shoe);
    }

    /* Different accessories for different heroes */

    const heroIndex = Math.abs(
        Number(player.hero_id ?? hero?.id ?? 0)
    ) % 10;

    if (heroIndex === 0) {
        addBackpack(group);
        addHat(group, 0x3c596b);
    } else if (heroIndex === 1) {
        addHelmet(group, 0xe9b833);
    } else if (heroIndex === 2) {
        addCross(group);
    } else if (heroIndex === 3) {
        addBackpack(group);
        addTool(group);
    } else if (heroIndex === 4) {
        addHelmet(group, 0x3b83ce);
        addVisor(group);
    } else if (heroIndex === 5) {
        addGoggles(group);
        addAntenna(group);
    } else if (heroIndex === 6) {
        addHat(group, 0x2d394b);
        addBackpack(group);
    } else if (heroIndex === 7) {
        addHelmet(group, 0xd64b37);
        addCross(group);
    } else if (heroIndex === 8) {
        addVisor(group);
        addTool(group);
    } else {
        addHat(group, 0x8a5ab5);
        addAntenna(group);
    }

    group.userData = {
        body,
        head,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        walking: false,
        walkTime: 0
    };

    return group;
}

function addBackpack(group) {
    const bag = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.65, 0.28),
        new THREE.MeshStandardMaterial({ color: 0x394e48 })
    );

    bag.position.set(0, 1.25, -0.43);
    group.add(bag);
}

function addHat(group, color) {
    const hat = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.4, 0.16, 16),
        new THREE.MeshStandardMaterial({ color })
    );

    hat.position.y = 2.4;
    group.add(hat);

    const top = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.3, 0.28, 16),
        new THREE.MeshStandardMaterial({ color })
    );

    top.position.y = 2.58;
    group.add(top);
}

function addHelmet(group, color) {
    const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.39, 16, 12),
        new THREE.MeshStandardMaterial({
            color,
            metalness: 0.15
        })
    );

    helmet.position.y = 2.28;
    helmet.scale.y = 0.65;
    group.add(helmet);
}

function addCross(group) {
    const red = new THREE.MeshStandardMaterial({
        color: 0xe53935
    });

    const vertical = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.42, 0.08),
        red
    );

    vertical.position.set(0, 1.35, 0.43);
    group.add(vertical);

    const horizontal = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.12, 0.08),
        red
    );

    horizontal.position.set(0, 1.35, 0.43);
    group.add(horizontal);
}

function addTool(group) {
    const tool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.8, 8),
        new THREE.MeshStandardMaterial({ color: 0xaaaaaa })
    );

    tool.position.set(0.65, 1.25, 0.05);
    tool.rotation.z = -0.6;
    group.add(tool);
}

function addVisor(group) {
    const visor = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.16, 0.12),
        new THREE.MeshStandardMaterial({
            color: 0x183b55,
            metalness: 0.6,
            roughness: 0.2
        })
    );

    visor.position.set(0, 2.12, 0.31);
    group.add(visor);
}

function addGoggles(group) {
    const goggles = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.045, 8, 16),
        new THREE.MeshStandardMaterial({ color: 0x202c38 })
    );

    goggles.position.set(0, 2.13, 0.32);
    group.add(goggles);
}

function addAntenna(group) {
    const antenna = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x333333 })
    );

    antenna.position.set(0.2, 2.65, 0);
    group.add(antenna);

    const light = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xff4444 })
    );

    light.position.set(0.2, 2.87, 0);
    group.add(light);
}

/* ==============================
   PLAYER CREATION
============================== */

function ensureMyFigure(player = {}) {
    if (!scene) return;

    if (!myFigure) {
        myFigure = makeFigure({
            ...player,
            color: player.color || selectedHero().color,
            hero: player.hero || selectedHero().name,
            hero_id: player.hero_id ?? selectedHero().id
        });

        scene.add(myFigure);
    }

    myFigure.visible = true;

    myFigure.position.set(
        Number(player.x ?? position.x),
        0,
        Number(player.z ?? position.z)
    );

    position.x = myFigure.position.x;
    position.z = myFigure.position.z;

    gameStarted = true;
}

function renderRoom(data) {
    if (!data || !Array.isArray(data.players)) return;

    const present = new Set();

    let selfFound = false;

    data.players.forEach(player => {
        if (!player || !player.id) return;

        present.add(player.id);

        if (player.id === myId) {
            ensureMyFigure(player);
            selfFound = true;
            return;
        }

        if (!figures[player.id]) {
            figures[player.id] = makeFigure(player);
            scene.add(figures[player.id]);
        }

        remoteTargets[player.id] = {
            x: Number(player.x || 0),
            z: Number(player.z || 0)
        };
    });

    if (!selfFound && !myFigure) {
        ensureMyFigure({
            name: $("playerName")?.value || "Player",
            hero: selectedHero().name,
            hero_id: selectedHero().id,
            color: selectedHero().color,
            x: 0,
            z: 0
        });
    }

    Object.keys(figures).forEach(id => {
        if (!present.has(id)) {
            scene.remove(figures[id]);
            delete figures[id];
            delete remoteTargets[id];
        }
    });

    updatePlayersList(data.players);
}

/* ==============================
   THIRD PERSON CAMERA
============================== */

function updateCamera(delta) {
    if (!myFigure || !camera) return;

    const direction = new THREE.Vector3(0, 4.5, 8);

    direction.applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        myFigure.rotation.y
    );

    const target = new THREE.Vector3(
        myFigure.position.x + direction.x,
        4.5,
        myFigure.position.z + direction.z
    );

    const smooth = 1 - Math.pow(0.001, delta);

    camera.position.lerp(target, smooth);

    camera.lookAt(
        myFigure.position.x,
        1.3,
        myFigure.position.z
    );
}

/* ==============================
   MOVEMENT
============================== */

function readMovement() {
    let x = 0;
    let z = 0;

    if (keys["w"] || keys["arrowup"]) z -= 1;
    if (keys["s"] || keys["arrowdown"]) z += 1;
    if (keys["a"] || keys["arrowleft"]) x -= 1;
    if (keys["d"] || keys["arrowright"]) x += 1;

    x += joystick.x;
    z += joystick.z;

    const length = Math.hypot(x, z);

    if (length > 1) {
        x /= length;
        z /= length;
    }

    return { x, z };
}

function updateMovement(delta) {
    if (!myFigure || !gameStarted) return;

    const direction = readMovement();

    moveDirection = direction;

    const moving = Math.abs(direction.x) > 0.01 ||
        Math.abs(direction.z) > 0.01;

    const running = !!keys["shift"];

    if (moving) {
        const speed = running ? RUN_SPEED : MOVE_SPEED;

        position.x += direction.x * speed * delta;
        position.z += direction.z * speed * delta;

        position.x = THREE.MathUtils.clamp(position.x, -45, 45);
        position.z = THREE.MathUtils.clamp(position.z, -45, 45);

        myFigure.position.set(position.x, 0, position.z);

        myFigure.rotation.y = Math.atan2(
            direction.x,
            direction.z
        );
    }

    animateFigure(myFigure, moving, delta);

    Object.keys(figures).forEach(id => {
        const figure = figures[id];
        const target = remoteTargets[id];

        if (!target || !figure) return;

        const dx = target.x - figure.position.x;
        const dz = target.z - figure.position.z;

        figure.position.x += dx * Math.min(1, delta * 10);
        figure.position.z += dz * Math.min(1, delta * 10);

        if (Math.abs(dx) + Math.abs(dz) > 0.02) {
            figure.rotation.y = Math.atan2(dx, dz);
            animateFigure(figure, true, delta);
        } else {
            animateFigure(figure, false, delta);
        }
    });

    moveTimer += delta;

    if (moveTimer > 0.07) {
        moveTimer = 0;

        if (
            Math.abs(position.x - lastMove.x) > 0.03 ||
            Math.abs(position.z - lastMove.z) > 0.03
        ) {
            socket?.emit("move", {
                code: roomCode,
                x: position.x,
                z: position.z
            });

            lastMove = {
                x: position.x,
                z: position.z
            };
        }
    }
}

function animateFigure(figure, moving, delta) {
    const data = figure.userData;

    if (!data) return;

    if (moving) {
        data.walkTime = (data.walkTime || 0) + delta * 11;

        const swing = Math.sin(data.walkTime) * 0.55;

        data.leftLeg.rotation.x = swing;
        data.rightLeg.rotation.x = -swing;

        data.leftArm.rotation.x = -swing * 0.65;
        data.rightArm.rotation.x = swing * 0.65;

        data.body.position.y = 1.25 +
            Math.abs(Math.sin(data.walkTime * 2)) * 0.05;
    } else {
        data.leftLeg.rotation.x = 0;
        data.rightLeg.rotation.x = 0;
        data.leftArm.rotation.x = 0;
        data.rightArm.rotation.x = 0;
        data.body.position.y = 1.25;
    }
}

/* ==============================
   MOBILE JOYSTICK
============================== */

function createMobileControls() {
    const controls = document.createElement("div");

    controls.id = "mobileJoystick";

    controls.style.cssText = `
        position:absolute;
        inset:0;
        pointer-events:none;
        z-index:20;
        display:none;
    `;

    const base = document.createElement("div");

    base.style.cssText = `
        position:absolute;
        left:25px;
        bottom:25px;
        width:125px;
        height:125px;
        border-radius:50%;
        background:rgba(15,25,40,.35);
        border:2px solid rgba(255,255,255,.55);
        pointer-events:auto;
        touch-action:none;
    `;

    const knob = document.createElement("div");

    knob.style.cssText = `
        position:absolute;
        width:55px;
        height:55px;
        left:33px;
        top:33px;
        border-radius:50%;
        background:rgba(255,255,255,.85);
        box-shadow:0 3px 12px rgba(0,0,0,.3);
    `;

    base.appendChild(knob);
    controls.appendChild(base);

    const run = document.createElement("button");

    run.textContent = "RUN";

    run.style.cssText = `
        position:absolute;
        right:25px;
        bottom:40px;
        width:75px;
        height:75px;
        border-radius:50%;
        border:2px solid white;
        background:rgba(30,130,220,.8);
        color:white;
        font-weight:bold;
        pointer-events:auto;
        touch-action:none;
    `;

    controls.appendChild(run);
    sceneHost.appendChild(controls);

    function showControls() {
        controls.style.display =
            window.matchMedia("(pointer: coarse)").matches
                ? "block"
                : "none";
    }

    showControls();
    window.addEventListener("resize", showControls);

    function resetJoystick() {
        joystick.x = 0;
        joystick.z = 0;
        joystick.active = false;
        joystickPointer = null;

        knob.style.transform = "translate(0px,0px)";
    }

    base.addEventListener("pointerdown", event => {
        event.preventDefault();

        joystickPointer = event.pointerId;
        joystick.active = true;

        base.setPointerCapture(event.pointerId);
        updateJoystick(event);
    });

    base.addEventListener("pointermove", event => {
        if (event.pointerId !== joystickPointer) return;

        event.preventDefault();
        updateJoystick(event);
    });

    base.addEventListener("pointerup", resetJoystick);
    base.addEventListener("pointercancel", resetJoystick);
    base.addEventListener("lostpointercapture", resetJoystick);

    function updateJoystick(event) {
        const rect = base.getBoundingClientRect();

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        let dx = event.clientX - centerX;
        let dy = event.clientY - centerY;

        const max = 38;
        const length = Math.hypot(dx, dy);

        if (length > max) {
            dx = dx / length * max;
            dy = dy / length * max;
        }

        joystick.x = dx / max;
        joystick.z = dy / max;

        knob.style.transform =
            `translate(${dx}px,${dy}px)`;
    }

    run.addEventListener("pointerdown", event => {
        event.preventDefault();
        keys["shift"] = true;
    });

    run.addEventListener("pointerup", () => {
        keys["shift"] = false;
    });

    run.addEventListener("pointercancel", () => {
        keys["shift"] = false;
    });
}

/* ==============================
   KEYBOARD
============================== */

window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if (
        ["arrowup", "arrowdown", "arrowleft", "arrowright", " "]
        .includes(key)
    ) {
        event.preventDefault();
    }

    keys[key] = true;
});

window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
    keys = {};
    joystick.x = 0;
    joystick.z = 0;
});

/* ==============================
   GAME LOOP
============================== */

function animate() {
    requestAnimationFrame(animate);

    if (!renderer || !scene || !camera) return;

    const delta = Math.min(clock.getDelta(), 0.05);

    updateMovement(delta);
    updateCamera(delta);

    renderer.render(scene, camera);
}

/* ==============================
   SOCKET.IO
============================== */

function connectSocket() {
    if (typeof io === "undefined") {
        setStatus("Грешка: Socket.IO не е зареден.");
        return;
    }

    socket = io();

    socket.on("connect", () => {
        myId = socket.id;
        setStatus("Свързан със сървъра.");
    });

    socket.on("connect_error", () => {
        setStatus("Няма връзка със сървъра.");
    });

    socket.on("room_created", data => {
        roomCode = data.code || data.room;

        if ($("roomCode")) {
            $("roomCode").value = roomCode || "";
        }

        joinRoom(roomCode);
    });

    socket.on("room_joined", data => {
        roomCode = data.code || roomCode;

        if ($("roomPill")) {
            $("roomPill").textContent =
                "ROOM: " + (roomCode || "CONNECTED");
        }

        position = { x: 0, z: 0 };
        lastMove = { x: 0, z: 0 };

        ensureMyFigure({
            name: $("playerName")?.value || "Player",
            hero: selectedHero().name,
            hero_id: selectedHero().id,
            color: selectedHero().color,
            x: 0,
            z: 0
        });

        renderRoom(data);

        if (data.mission) {
            updateMission(data.mission);
        }

        if ($("completeBtn")) {
            $("completeBtn").disabled = false;
        }

        setStatus("Успешно влезе в играта!");
    });

    socket.on("room_update", data => {
        renderRoom(data);
    });

    socket.on("join_error", data => {
        setStatus(data.message || data.error || "Неуспешно влизане.");
    });

    socket.on("mission_update", data => {
        updateMission(data.mission || data);
    });

    socket.on("disconnect", () => {
        setStatus("Връзката със сървъра прекъсна.");
    });
}

/* ==============================
   ROOM ACTIONS
============================== */

function joinRoom(code) {
    if (!socket?.connected) {
        setStatus("Изчакай връзката със сървъра.");
        return;
    }

    if (!code) {
        setStatus("Невалиден код на стаята.");
        return;
    }

    const hero = selectedHero();

    socket.emit("join_room", {
        code: String(code).toUpperCase(),
        name: $("playerName")?.value.trim() || "Player",
        hero: hero.id ?? heroSelect?.selectedIndex ?? 0
    });
}

$("createBtn")?.addEventListener("click", () => {
    if (!socket?.connected) {
        setStatus("Изчакай връзката със сървъра.");
        return;
    }

    const mode = modeSelect?.value;

    setStatus("Създаване на стая...");

    socket.emit("create_room", {
        mode
    });
});

$("joinBtn")?.addEventListener("click", () => {
    const code = $("roomCode")?.value.trim();

    if (!code) {
        setStatus("Въведи код на стаята.");
        return;
    }

    joinRoom(code);
});

$("completeBtn")?.addEventListener("click", () => {
    if (!roomCode || !socket?.connected) return;

    socket.emit("complete_mission", {
        code: roomCode
    });
});

/* ==============================
   INTERFACE
============================== */

function setStatus(message) {
    if ($("status")) {
        $("status").textContent = message;
    }
}

function updatePlayersList(players) {
    const list = $("playersList");

    if (!list) return;

    if (!players || players.length === 0) {
        list.innerHTML = '<p class="muted">Няма играчи.</p>';
        return;
    }

    list.innerHTML = "";

    players.forEach(player => {
        const item = document.createElement("div");

        item.className = "player-item";

        const name = document.createElement("b");
        name.textContent = player.name || "Player";

        const hero = document.createElement("small");
        hero.textContent = player.hero || "Explorer";

        item.appendChild(name);
        item.appendChild(hero);

        list.appendChild(item);
    });
}

function updateMission(mission) {
    if (!mission) return;

    currentMission = mission;

    if ($("missionTitle")) {
        $("missionTitle").textContent =
            mission.title || mission.name || "Активна мисия";
    }

    if ($("missionDesc")) {
        $("missionDesc").textContent =
            mission.description || mission.desc || "Изпълни задачата!";
    }

    if ($("reward")) {
        $("reward").textContent =
            mission.reward ?? "—";
    }
}

/* ==============================
   START
============================== */

init3D();
createMobileControls();
connectSocket();
