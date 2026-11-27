
"use strict";

/* =====================================================
   MISSION CITY — COMPLETE 3D MULTIPLAYER GAME
   30 CHARACTER COSTUMES • THIRD PERSON • MOBILE
===================================================== */

const $ = id => document.getElementById(id);

const heroes = window.GAME_DATA?.heroes || [];
const modes = window.GAME_DATA?.modes || [];

let socket = null;
let scene, camera, renderer, clock;

let myId = null;
let roomCode = null;
let myFigure = null;

const figures = {};
const remoteTargets = {};
const keys = {};

let position = { x: 0, z: 0 };
let joystick = { x: 0, z: 0 };
let cameraAngle = 0;
let cameraDistance = 8;
let cameraHeight = 4.2;
let moveTimer = 0;
let lastSent = { x: 0, z: 0 };
let gameStarted = false;
let currentMission = null;

const WALK_SPEED = 5;
const RUN_SPEED = 8;
const WORLD_LIMIT = 45;

/* =====================================================
   30 COSTUME DESIGNS
===================================================== */

const costumes = [
    { name: "Изследовател", color: "#29b6d1", pants: "#263c55", item: "backpack", hat: "cap" },
    { name: "Пожарникар", color: "#e34c35", pants: "#303947", item: "hose", hat: "fire" },
    { name: "Лекар", color: "#e9f2f4", pants: "#397b9a", item: "medical", hat: "medical" },
    { name: "Механик", color: "#e6a333", pants: "#384452", item: "tool", hat: "cap" },
    { name: "Полицай", color: "#2857a5", pants: "#1d3157", item: "badge", hat: "police" },
    { name: "Учен", color: "#b9d6e5", pants: "#35445d", item: "scanner", hat: "goggles" },
    { name: "Пилот", color: "#536c93", pants: "#303c4d", item: "wings", hat: "pilot" },
    { name: "Спасител", color: "#e2a72c", pants: "#344c4c", item: "medical", hat: "rescue" },
    { name: "Строител", color: "#e5bd25", pants: "#39414b", item: "tool", hat: "hardhat" },
    { name: "Хакер", color: "#39c878", pants: "#202b3d", item: "device", hat: "visor" },
    { name: "Детектив", color: "#655b85", pants: "#333447", item: "magnifier", hat: "detective" },
    { name: "Куриер", color: "#d96b32", pants: "#34455a", item: "backpack", hat: "cap" },
    { name: "Миньор", color: "#8c929c", pants: "#30343b", item: "pickaxe", hat: "lamp" },
    { name: "Фермер", color: "#57964d", pants: "#604b36", item: "basket", hat: "farmer" },
    { name: "Шофьор", color: "#467eac", pants: "#303e4d", item: "keys", hat: "cap" },
    { name: "Спортист", color: "#d64d69", pants: "#293d59", item: "ball", hat: "sport" },
    { name: "Пазител", color: "#9b9fae", pants: "#303544", item: "shield", hat: "armor" },
    { name: "Пътешественик", color: "#ba874e", pants: "#4b5145", item: "backpack", hat: "adventure" },
    { name: "Инженер", color: "#458a9a", pants: "#303d4a", item: "tool", hat: "goggles" },
    { name: "Астронавт", color: "#e2e8ee", pants: "#5c6e83", item: "oxygen", hat: "space" },
    { name: "Военен", color: "#667b48", pants: "#384333", item: "backpack", hat: "military" },
    { name: "Артист", color: "#b77acb", pants: "#46405a", item: "palette", hat: "beret" },
    { name: "Нинджа", color: "#343b50", pants: "#202535", item: "sword", hat: "ninja" },
    { name: "Капитан", color: "#254f85", pants: "#e2e4e9", item: "compass", hat: "captain" },
    { name: "Горски", color: "#477b4c", pants: "#3c493c", item: "binoculars", hat: "ranger" },
    { name: "Ветеринар", color: "#55a98b", pants: "#344d50", item: "medical", hat: "cap" },
    { name: "Изобретател", color: "#a77a4b", pants: "#3f4651", item: "device", hat: "antenna" },
    { name: "Космически рейнджър", color: "#5963bd", pants: "#34364f", item: "laser", hat: "space" },
    { name: "Кралски пазител", color: "#c59b35", pants: "#383c53", item: "shield", hat: "crown" },
    { name: "Ловец на съкровища", color: "#c47c3d", pants: "#514333", item: "map", hat: "adventure" }
];

function getHero(player) {
    const id = Number(player.hero_id ?? player.hero ?? 0);

    let found = heroes.find(h =>
        String(h.id) === String(player.hero_id) ||
        h.name === player.hero
    );

    if (!found && heroes.length) {
        found = heroes[Math.max(0, Math.min(id, heroes.length - 1))];
    }

    return found || {
        id: 0,
        name: "Nova",
        role: "Explorer",
        color: "#29b6d1"
    };
}

function getCostume(player) {
    const hero = getHero(player);
    const id = Number(hero.id ?? player.hero_id ?? 0);
    return costumes[((id % costumes.length) + costumes.length) % costumes.length];
}

/* =====================================================
   MENUS
===================================================== */

const heroSelect = $("heroSelect");
const modeSelect = $("modeSelect");

if (heroSelect) {
    heroSelect.innerHTML = "";

    heroes.forEach((hero, index) => {
        heroSelect.add(new Option(
            `${hero.name} — ${hero.role || "Герой"}`,
            hero.id ?? index
        ));
    });
}

if (modeSelect) {
    modeSelect.innerHTML = "";

    modes.forEach(mode => {
        modeSelect.add(new Option(mode.name, mode.id));
    });
}

function selectedHero() {
    return heroes[heroSelect?.selectedIndex || 0] || {
        id: 0,
        name: "Nova",
        role: "Explorer",
        color: "#29b6d1"
    };
}

function updateHeroPreview() {
    const hero = selectedHero();

    if ($("heroName")) $("heroName").textContent = hero.name;
    if ($("heroRole")) $("heroRole").textContent = hero.role || "Герой";

    if ($("miniFigure")) {
        $("miniFigure").style.setProperty(
            "--hero",
            hero.color || "#29b6d1"
        );
    }
}

heroSelect?.addEventListener("change", updateHeroPreview);
updateHeroPreview();

/* =====================================================
   THREE.JS SCENE
===================================================== */

function init3D() {
    if (!sceneHostExists() || typeof THREE === "undefined") {
        console.error("MISSION CITY: Three.js or gameCanvas missing.");
        setStatus("Не може да се зареди 3D играта.");
        return;
    }

    const host = $("gameCanvas");

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bcbdc);
    scene.fog = new THREE.Fog(0x9bcbdc, 45, 115);

    camera = new THREE.PerspectiveCamera(
        65,
        Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1),
        0.1,
        200
    );

    camera.position.set(0, 5, 9);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance"
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || 800, host.clientHeight || 450);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x65735d, 2));

    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(-15, 25, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    scene.add(sun);

    createCity();
    clock = new THREE.Clock();

    window.addEventListener("resize", resizeGame);
    animate();
}

function sceneHostExists() {
    return !!$("gameCanvas");
}

function resizeGame() {
    if (!renderer || !camera) return;

    const host = $("gameCanvas");
    const width = host.clientWidth || 800;
    const height = host.clientHeight || 450;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
}

function createCity() {
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(110, 110),
        new THREE.MeshStandardMaterial({ color: 0x78966f })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.1;
    ground.receiveShadow = true;
    scene.add(ground);

    addRoad(0, 0, 14, 110);
    addRoad(0, -15, 110, 9);
    addRoad(0, 18, 110, 9);

    for (let z = -50; z <= 50; z += 5) {
        addRoadLine(0, z);
    }

    for (let x = -48; x <= 48; x += 5) {
        addRoadLine(x, -15, true);
        addRoadLine(x, 18, true);
    }

    const colors = [
        0x8795a7, 0xb6a9a0, 0x8c9caa,
        0xc0b7a5, 0x687c91, 0x9a8b7b
    ];

    for (let i = 0; i < 48; i++) {
        const x = (Math.random() - 0.5) * 95;
        const z = (Math.random() - 0.5) * 95;

        if (Math.abs(x) < 10 || Math.abs(z + 15) < 6 ||
            Math.abs(z - 18) < 6) continue;

        const h = 4 + Math.random() * 12;
        const w = 3 + Math.random() * 2;

        const building = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, w),
            new THREE.MeshStandardMaterial({
                color: colors[i % colors.length],
                roughness: 0.9
            })
        );

        building.position.set(x, h / 2, z);
        building.castShadow = true;
        building.receiveShadow = true;
        scene.add(building);

        const roof = new THREE.Mesh(
            new THREE.BoxGeometry(w + 0.15, 0.2, w + 0.15),
            new THREE.MeshStandardMaterial({ color: 0x45536a })
        );

        roof.position.set(x, h + 0.1, z);
        scene.add(roof);

        addBuildingWindows(x, z, h, w);
    }

    for (let i = 0; i < 30; i++) {
        const x = (Math.random() - 0.5) * 90;
        const z = (Math.random() - 0.5) * 90;

        if (Math.abs(x) < 9) continue;
        createTree(x, z);
    }

    createMissionMarker(5, -5);
    createMissionMarker(-5, 24);
}

function addRoad(x, z, width, length) {
    const road = new THREE.Mesh(
        new THREE.PlaneGeometry(width, length),
        new THREE.MeshStandardMaterial({ color: 0x39434e })
    );

    road.rotation.x = -Math.PI / 2;
    road.position.set(x, -0.055, z);
    scene.add(road);
}

function addRoadLine(x, z, sideways = false) {
    const line = new THREE.Mesh(
        new THREE.PlaneGeometry(sideways ? 2 : 0.18, sideways ? 0.18 : 2),
        new THREE.MeshBasicMaterial({ color: 0xffd66b })
    );

    line.rotation.x = -Math.PI / 2;
    line.position.set(x, -0.035, z);
    scene.add(line);
}

function addBuildingWindows(x, z, height, width) {
    const windowMaterial = new THREE.MeshStandardMaterial({
        color: 0x9ed9e8,
        emissive: 0x18333d
    });

    for (let y = 1.5; y < height - 1; y += 2) {
        for (const side of [-1, 1]) {
            const windowMesh = new THREE.Mesh(
                new THREE.BoxGeometry(0.7, 0.9, 0.08),
                windowMaterial
            );

            windowMesh.position.set(
                x + side * (width / 2 + 0.045),
                y,
                z
            );

            scene.add(windowMesh);
        }
    }
}

function createTree(x, z) {
    const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.28, 1.7, 8),
        new THREE.MeshStandardMaterial({ color: 0x765034 })
    );

    trunk.position.set(x, 0.85, z);
    scene.add(trunk);

    const leaves = new THREE.Mesh(
        new THREE.SphereGeometry(1.05, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0x347c48 })
    );

    leaves.position.set(x, 2, z);
    scene.add(leaves);
}

function createMissionMarker(x, z) {
    const marker = new THREE.Group();

    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.2, 0.12, 10, 32),
        new THREE.MeshStandardMaterial({
            color: 0xffd04c,
            emissive: 0x664400
        })
    );

    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.15;
    marker.add(ring);

    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 2.5, 8),
        new THREE.MeshBasicMaterial({
            color: 0xffd04c,
            transparent: true,
            opacity: 0.4
        })
    );

    beam.position.y = 1.4;
    marker.add(beam);

    marker.position.set(x, 0, z);
    scene.add(marker);
}

/* =====================================================
   CHARACTER LABELS — NAME + ROLE
===================================================== */

function createNameLabel(name, role, color) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 160;

    const ctx = canvas.getContext("2d");

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "rgba(12, 20, 34, 0.88)";
    roundRect(ctx, 15, 12, 482, 136, 24);
    ctx.fill();

    ctx.fillStyle = color || "#ffffff";
    ctx.font = "bold 43px Arial";
    ctx.textAlign = "center";
    ctx.fillText(String(name || "Player").slice(0, 18), 256, 68);

    ctx.fillStyle = "#d7e5ef";
    ctx.font = "bold 27px Arial";
    ctx.fillText(String(role || "Играч").slice(0, 25), 256, 112);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false
    });

    const sprite = new THREE.Sprite(material);
    sprite.scale.set(2.4, 0.75, 1);
    sprite.position.y = 3.15;

    return sprite;
}

function roundRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(
        x + width, y + height,
        x + width - radius, y + height
    );
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

/* =====================================================
   CHARACTER COSTUME PARTS
===================================================== */

function makeMaterial(color, metalness = 0) {
    return new THREE.MeshStandardMaterial({
        color,
        roughness: 0.65,
        metalness
    });
}

function addPart(group, geometry, material, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    group.add(mesh);
    return mesh;
}

function addHeadwear(group, type, color) {
    const main = makeMaterial(color);
    const dark = makeMaterial(0x202c3b);
    const gold = makeMaterial(0xe4b93c, 0.35);

    if (type === "hardhat" || type === "fire" ||
        type === "police" || type === "rescue" ||
        type === "lamp" || type === "military" ||
        type === "ranger") {
        addPart(group, new THREE.SphereGeometry(0.39, 14, 10),
            main, 0, 2.32, 0).scale.y = 0.62;

        addPart(group, new THREE.CylinderGeometry(0.39, 0.39, 0.08, 14),
            main, 0, 2.28, 0);
    } else if (type === "space") {
        const helmet = addPart(group,
            new THREE.SphereGeometry(0.43, 16, 12),
            makeMaterial(0xdce9f2, 0.3), 0, 2.25, 0);
        helmet.scale.set(1, 0.95, 1);

        addPart(group, new THREE.SphereGeometry(0.29, 16, 12),
            makeMaterial(0x397d9f, 0.5), 0, 2.25, 0.24);
    } else if (type === "crown") {
        addPart(group, new THREE.CylinderGeometry(0.29, 0.37, 0.18, 12),
            gold, 0, 2.38, 0);

        for (let i = 0; i < 5; i++) {
            addPart(group, new THREE.ConeGeometry(0.09, 0.27, 5),
                gold, -0.25 + i * 0.125, 2.57, 0);
        }
    } else if (type === "detective" || type === "captain" ||
        type === "farmer" || type === "adventure" ||
        type === "cap" || type === "pilot" ||
        type === "beret" || type === "sport") {
        addPart(group, new THREE.CylinderGeometry(0.34, 0.37, 0.14, 14),
            main, 0, 2.36, 0);

        addPart(group, new THREE.CylinderGeometry(0.25, 0.3, 0.25, 14),
            main, 0, 2.52, 0);
    } else if (type === "visor" || type === "goggles") {
        addPart(group, new THREE.BoxGeometry(0.62, 0.17, 0.15),
            makeMaterial(0x17384d, 0.4), 0, 2.12, 0.29);
    } else if (type === "ninja") {
        addPart(group, new THREE.SphereGeometry(0.38, 14, 12),
            dark, 0, 2.05, 0);
        addPart(group, new THREE.BoxGeometry(0.58, 0.13, 0.12),
            makeMaterial(0xc9d2dc), 0, 2.12, 0.31);
    } else if (type === "antenna") {
        addPart(group, new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8),
            dark, 0.2, 2.58, 0);
        addPart(group, new THREE.SphereGeometry(0.09, 8, 8),
            makeMaterial(0xff4545), 0.2, 2.8, 0);
    } else {
        addPart(group, new THREE.SphereGeometry(0.36, 12, 8),
            main, 0, 2.3, 0).scale.y = 0.5;
    }
}

function addCostumeAccessory(group, type) {
    const metal = makeMaterial(0xb7c7d4, 0.55);
    const red = makeMaterial(0xe53e43);
    const white = makeMaterial(0xf2f5f7);
    const brown = makeMaterial(0x795335);
    const blue = makeMaterial(0x397eb2);

    if (type === "backpack" || type === "oxygen") {
        addPart(group, new THREE.BoxGeometry(0.55, 0.7, 0.28),
            type === "oxygen" ? white : brown, 0, 1.3, -0.42);

        if (type === "oxygen") {
            addPart(group, new THREE.CylinderGeometry(0.12, 0.12, 0.75, 10),
                blue, -0.2, 1.3, -0.58);
            addPart(group, new THREE.CylinderGeometry(0.12, 0.12, 0.75, 10),
                blue, 0.2, 1.3, -0.58);
        }
    }

    if (type === "medical") {
        addPart(group, new THREE.BoxGeometry(0.45, 0.5, 0.12),
            white, 0, 1.35, 0.42);
        addPart(group, new THREE.BoxGeometry(0.11, 0.34, 0.04),
            red, 0, 1.35, 0.5);
        addPart(group, new THREE.BoxGeometry(0.3, 0.11, 0.04),
            red, 0, 1.35, 0.5);
    }

    if (type === "tool" || type === "hose" || type === "pickaxe") {
        addPart(group, new THREE.CylinderGeometry(0.045, 0.045, 0.85, 8),
            brown, 0.62, 1.2, 0.1);

        addPart(group, new THREE.BoxGeometry(0.42, 0.12, 0.12),
            metal, 0.62, 1.62, 0.1);
    }

    if (type === "badge") {
        addPart(group, new THREE.CircleGeometry(0.13, 6),
            makeMaterial(0xffd54a, 0.4), 0.22, 1.55, 0.4);
    }

    if (type === "wings") {
        addPart(group, new THREE.BoxGeometry(0.5, 0.22, 0.08),
            white, -0.48, 1.65, -0.38);
        addPart(group, new THREE.BoxGeometry(0.5, 0.22, 0.08),
            white, 0.48, 1.65, -0.38);
    }

    if (type === "device" || type === "scanner") {
        addPart(group, new THREE.BoxGeometry(0.32, 0.45, 0.1),
            makeMaterial(0x1e293b), 0.56, 1.35, 0.15);
        addPart(group, new THREE.BoxGeometry(0.22, 0.27, 0.04),
            makeMaterial(0x36d5bc), 0.56, 1.36, 0.22);
    }

    if (type === "shield") {
        const shield = addPart(group,
            new THREE.CylinderGeometry(0.35, 0.35, 0.12, 6),
            blue, -0.65, 1.3, 0.05);
        shield.rotation.z = Math.PI / 2;
    }

    if (type === "ball") {
        addPart(group, new THREE.SphereGeometry(0.22, 12, 12),
            makeMaterial(0xe7e7e7), 0.6, 0.65, 0.15);
    }

    if (type === "palette" || type === "map") {
        addPart(group, new THREE.BoxGeometry(0.4, 0.32, 0.07),
            makeMaterial(0xd7b16a), 0.55, 1.3, 0.1);
    }

    if (type === "sword" || type === "laser") {
        addPart(group, new THREE.BoxGeometry(0.08, 0.8, 0.08),
            type === "laser" ? blue : metal, 0.62, 1.35, 0.1);
        addPart(group, new THREE.BoxGeometry(0.25, 0.1, 0.1),
            brown, 0.62, 0.95, 0.1);
    }

    if (type === "magnifier" || type === "binoculars") {
        addPart(group, new THREE.TorusGeometry(0.13, 0.04, 8, 16),
            metal, 0.6, 1.5, 0.2);
    }

    if (type === "basket") {
        addPart(group, new THREE.BoxGeometry(0.4, 0.3, 0.3),
            brown, 0.55, 0.75, 0.15);
    }

    if (type === "keys" || type === "compass") {
        addPart(group, new THREE.TorusGeometry(0.12, 0.035, 8, 12),
            makeMaterial(0xf3c64e, 0.5), 0.58, 1.3, 0.2);
    }
}

/* =====================================================
   BUILD CHARACTER
===================================================== */

function makeFigure(player) {
    const hero = getHero(player);
    const costume = getCostume(player);

    const group = new THREE.Group();

    const bodyMaterial = makeMaterial(
        player.color || hero.color || costume.color
    );

    const pantsMaterial = makeMaterial(costume.pants);
    const skinMaterial = makeMaterial(0xf0bd98);
    const shoeMaterial = makeMaterial(0x202633);

    const body = addPart(
        group,
        new THREE.CapsuleGeometry(0.4, 0.62, 5, 12),
        bodyMaterial,
        0, 1.25, 0
    );

    const head = addPart(
        group,
        new THREE.SphereGeometry(0.34, 18, 14),
        skinMaterial,
        0, 2.05, 0
    );

    const eyes = makeMaterial(0x17202b);

    addPart(group, new THREE.SphereGeometry(0.045, 8, 8),
        eyes, -0.12, 2.1, 0.3);
    addPart(group, new THREE.SphereGeometry(0.045, 8, 8),
        eyes, 0.12, 2.1, 0.3);

    const leftArm = addPart(
        group,
        new THREE.CapsuleGeometry(0.12, 0.48, 4, 8),
        bodyMaterial,
        -0.48, 1.3, 0
    );

    const rightArm = addPart(
        group,
        new THREE.CapsuleGeometry(0.12, 0.48, 4, 8),
        bodyMaterial,
        0.48, 1.3, 0
    );

    const leftLeg = addPart(
        group,
        new THREE.CapsuleGeometry(0.14, 0.42, 4, 8),
        pantsMaterial,
        -0.18, 0.42, 0
    );

    const rightLeg = addPart(
        group,
        new THREE.CapsuleGeometry(0.14, 0.42, 4, 8),
        pantsMaterial,
        0.18, 0.42, 0
    );

    addPart(group, new THREE.BoxGeometry(0.28, 0.14, 0.42),
        shoeMaterial, -0.18, 0.12, 0.08);
    addPart(group, new THREE.BoxGeometry(0.28, 0.14, 0.42),
        shoeMaterial, 0.18, 0.12, 0.08);

    addHeadwear(group, costume.hat, costume.color);
    addCostumeAccessory(group, costume.item);

    const label = createNameLabel(
        player.name || "Player",
        player.role || hero.role || costume.name,
        player.color || hero.color || costume.color
    );

    group.add(label);

    group.userData = {
        body,
        head,
        leftArm,
        rightArm,
        leftLeg,
        rightLeg,
        label,
        walkTime: 0,
        heroName: hero.name,
        role: player.role || hero.role || costume.name
    };

    return group;
}

/* =====================================================
   LOCAL PLAYER
===================================================== */

function createMyFigure(player = {}) {
    if (!scene) return;

    if (myFigure) {
        scene.remove(myFigure);
    }

    const hero = selectedHero();

    myFigure = makeFigure({
        name: player.name || $("playerName")?.value || "Player",
        hero: hero.name,
        hero_id: hero.id,
        role: hero.role || getCostume({ hero_id: hero.id }).name,
        color: hero.color,
        x: player.x ?? 0,
        z: player.z ?? 0
    });

    scene.add(myFigure);

    position.x = Number(player.x || 0);
    position.z = Number(player.z || 0);

    myFigure.position.set(position.x, 0, position.z);

    gameStarted = true;
}

/* =====================================================
   MULTIPLAYER WORLD
===================================================== */

function renderRoom(data) {
    if (!data || !Array.isArray(data.players) || !scene) return;

    const activeIds = new Set();

    for (const player of data.players) {
        if (!player?.id) continue;

        activeIds.add(player.id);

        if (player.id === myId) {
            if (!myFigure) {
                createMyFigure(player);
            }
            continue;
        }

        if (!figures[player.id]) {
            figures[player.id] = makeFigure(player);
            scene.add(figures[player.id]);
        }

        remoteTargets[player.id] = {
            x: Number(player.x || 0),
            z: Number(player.z || 0)
        };
    }

    for (const id of Object.keys(figures)) {
        if (!activeIds.has(id)) {
            scene.remove(figures[id]);
            figures[id].traverse(obj => {
                if (obj.geometry) obj.geometry.dispose();
                if (obj.material) {
                    if (Array.isArray(obj.material)) {
                        obj.material.forEach(m => m.dispose());
                    } else {
                        obj.material.dispose();
                    }
                }
            });

            delete figures[id];
            delete remoteTargets[id];
        }
    }

    updatePlayersList(data.players);
}

/* =====================================================
   THIRD-PERSON CAMERA
===================================================== */

function updateCamera(delta) {
    if (!myFigure || !camera) return;

    const offset = new THREE.Vector3(
        Math.sin(cameraAngle) * cameraDistance,
        cameraHeight,
        Math.cos(cameraAngle) * cameraDistance
    );

    const target = new THREE.Vector3(
        myFigure.position.x + offset.x,
        offset.y,
        myFigure.position.z + offset.z
    );

    const smooth = 1 - Math.pow(0.001, delta);
    camera.position.lerp(target, smooth);

    camera.lookAt(
        myFigure.position.x,
        1.35,
        myFigure.position.z
    );
}

/* =====================================================
   CHARACTER ANIMATION
===================================================== */

function animateCharacter(figure, moving, delta, speed = 1) {
    const data = figure?.userData;
    if (!data) return;

    if (moving) {
        data.walkTime += delta * 10 * speed;

        const swing = Math.sin(data.walkTime) * 0.65;

        data.leftLeg.rotation.x = swing;
        data.rightLeg.rotation.x = -swing;

        data.leftArm.rotation.x = -swing * 0.7;
        data.rightArm.rotation.x = swing * 0.7;

        data.body.position.y =
            1.25 + Math.abs(Math.sin(data.walkTime * 2)) * 0.055;
    } else {
        data.leftLeg.rotation.x = 0;
        data.rightLeg.rotation.x = 0;
        data.leftArm.rotation.x = 0;
        data.rightArm.rotation.x = 0;
        data.body.position.y = 1.25;
    }
}

/* =====================================================
   PLAYER MOVEMENT
===================================================== */

function getMovement() {
    let x = 0;
    let z = 0;

    if (keys.w || keys.arrowup) z -= 1;
    if (keys.s || keys.arrowdown) z += 1;
    if (keys.a || keys.arrowleft) x -= 1;
    if (keys.d || keys.arrowright) x += 1;

    x += joystick.x;
    z += joystick.z;

    const length = Math.hypot(x, z);

    if (length > 1) {
        x /= length;
        z /= length;
    }

    // Movement relative to the camera
    const rotatedX =
        x * Math.cos(cameraAngle) -
        z * Math.sin(cameraAngle);

    const rotatedZ =
        x * Math.sin(cameraAngle) +
        z * Math.cos(cameraAngle);

    return { x: rotatedX, z: rotatedZ };
}

function updateMovement(delta) {
    if (!myFigure || !gameStarted) return;

    const direction = getMovement();

    const moving =
        Math.abs(direction.x) > 0.02 ||
        Math.abs(direction.z) > 0.02;

    const running = !!keys.shift;
    const speed = running ? RUN_SPEED : WALK_SPEED;

    if (moving) {
        position.x += direction.x * speed * delta;
        position.z += direction.z * speed * delta;

        position.x = THREE.MathUtils.clamp(position.x, -WORLD_LIMIT, WORLD_LIMIT);
        position.z = THREE.MathUtils.clamp(position.z, -WORLD_LIMIT, WORLD_LIMIT);

        myFigure.position.set(position.x, 0, position.z);

        myFigure.rotation.y = Math.atan2(direction.x, direction.z);
    }

    animateCharacter(myFigure, moving, delta, running ? 1.4 : 1);

    for (const id of Object.keys(figures)) {
        const figure = figures[id];
        const target = remoteTargets[id];

        if (!target) continue;

        const dx = target.x - figure.position.x;
        const dz = target.z - figure.position.z;

        figure.position.x += dx * Math.min(1, delta * 9);
        figure.position.z += dz * Math.min(1, delta * 9);

        const remoteMoving = Math.abs(dx) + Math.abs(dz) > 0.025;

        if (remoteMoving) {
            figure.rotation.y = Math.atan2(dx, dz);
        }

        animateCharacter(figure, remoteMoving, delta);
    }

    moveTimer += delta;

    if (moveTimer >= 0.08) {
        moveTimer = 0;

        if (
            Math.abs(position.x - lastSent.x) > 0.025 ||
            Math.abs(position.z - lastSent.z) > 0.025
        ) {
            socket?.emit("move", {
                code: roomCode,
                x: position.x,
                z: position.z
            });

            lastSent = { x: position.x, z: position.z };
        }
    }
}

/* =====================================================
   MOBILE CONTROLS
===================================================== */

function createMobileControls() {
    const host = $("gameCanvas");
    if (!host) return;

    host.style.position = "relative";

    const controls = document.createElement("div");
    controls.id = "missionMobileControls";

    controls.style.cssText = `
        position:absolute;
        inset:0;
        z-index:30;
        pointer-events:none;
        display:none;
        touch-action:none;
    `;

    const base = document.createElement("div");

    base.style.cssText = `
        position:absolute;
        left:22px;
        bottom:22px;
        width:130px;
        height:130px;
        border-radius:50%;
        border:2px solid rgba(255,255,255,.7);
        background:rgba(15,25,40,.35);
        pointer-events:auto;
        touch-action:none;
    `;

    const knob = document.createElement("div");

    knob.style.cssText = `
        position:absolute;
        left:36px;
        top:36px;
        width:54px;
        height:54px;
        border-radius:50%;
        background:rgba(255,255,255,.9);
        box-shadow:0 3px 14px rgba(0,0,0,.3);
    `;

    base.appendChild(knob);
    controls.appendChild(base);

    const run = document.createElement("button");
    run.type = "button";
    run.textContent = "SPRINT";

    run.style.cssText = `
        position:absolute;
        right:24px;
        bottom:34px;
        width:82px;
        height:82px;
        border-radius:50%;
        border:2px solid white;
        background:rgba(28,110,210,.85);
        color:white;
        font-weight:900;
        font-size:12px;
        pointer-events:auto;
        touch-action:none;
    `;

    controls.appendChild(run);
    host.appendChild(controls);

    function show() {
        controls.style.display =
            window.matchMedia("(pointer:coarse)").matches
                ? "block"
                : "none";
    }

    show();
    window.addEventListener("resize", show);

    let pointer = null;

    function reset() {
        joystick.x = 0;
        joystick.z = 0;
        pointer = null;
        knob.style.transform = "translate(0,0)";
    }

    base.addEventListener("pointerdown", event => {
        event.preventDefault();
        pointer = event.pointerId;
        base.setPointerCapture(event.pointerId);
        updateStick(event);
    });

    base.addEventListener("pointermove", event => {
        if (pointer !== event.pointerId) return;
        event.preventDefault();
        updateStick(event);
    });

    base.addEventListener("pointerup", reset);
    base.addEventListener("pointercancel", reset);
    base.addEventListener("lostpointercapture", reset);

    function updateStick(event) {
        const rect = base.getBoundingClientRect();

        let dx = event.clientX - (rect.left + rect.width / 2);
        let dy = event.clientY - (rect.top + rect.height / 2);

        const max = 40;
        const length = Math.hypot(dx, dy);

        if (length > max) {
            dx = dx / length * max;
            dy = dy / length * max;
        }

        joystick.x = dx / max;
        joystick.z = dy / max;

        knob.style.transform = `translate(${dx}px,${dy}px)`;
    }

    run.addEventListener("pointerdown", event => {
        event.preventDefault();
        keys.shift = true;
    });

    ["pointerup", "pointercancel", "lostpointercapture"].forEach(name => {
        run.addEventListener(name, () => {
            keys.shift = false;
        });
    });

    // Swipe on the right side to rotate the camera
    let lookPointer = null;
    let previousX = 0;

    host.addEventListener("pointerdown", event => {
        if (event.clientX < window.innerWidth * 0.45) return;
        if (event.target.closest("#missionMobileControls")) {
            if (event.target.closest("button")) return;
            if (event.target.closest("div")) return;
        }

        lookPointer = event.pointerId;
        previousX = event.clientX;
    });

    host.addEventListener("pointermove", event => {
        if (lookPointer !== event.pointerId) return;

        const dx = event.clientX - previousX;
        previousX = event.clientX;
        cameraAngle -= dx * 0.006;
    });

    const stopLook = event => {
        if (lookPointer === event.pointerId) lookPointer = null;
    };

    host.addEventListener("pointerup", stopLook);
    host.addEventListener("pointercancel", stopLook);
}

/* =====================================================
   KEYBOARD
===================================================== */

window.addEventListener("keydown", event => {
    const key = event.key.toLowerCase();

    if ([
        "arrowup", "arrowdown",
        "arrowleft", "arrowright", " "
    ].includes(key)) {
        event.preventDefault();
    }

    keys[key] = true;
});

window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
    Object.keys(keys).forEach(key => delete keys[key]);
    joystick.x = 0;
    joystick.z = 0;
});

/* =====================================================
   SOCKET.IO
===================================================== */

function connectSocket() {
    if (typeof io === "undefined") {
        setStatus("Socket.IO не е зареден.");
        return;
    }

    socket = io();

    socket.on("connect", () => {
        myId = socket.id;
        setStatus("Свързан със сървъра.");
    });

    socket.on("connect_error", () => {
        setStatus("Проблем с връзката със сървъра.");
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
            $("roomPill").textContent = "ROOM: " + (roomCode || "ACTIVE");
        }

        createMyFigure();

        renderRoom(data);

        if (data.mission) updateMission(data.mission);

        if ($("completeBtn")) {
            $("completeBtn").disabled = false;
        }

        setStatus("Влезе в MISSION CITY!");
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
        setStatus("Връзката е прекъсната.");
    });
}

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

    setStatus("Създаване на стая...");

    socket.emit("create_room", {
        mode: modeSelect?.value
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

/* =====================================================
   INTERFACE
===================================================== */

function setStatus(message) {
    if ($("status")) $("status").textContent = message;
}

function updatePlayersList(players) {
    const list = $("playersList");
    if (!list) return;

    list.innerHTML = "";

    if (!players?.length) {
        list.innerHTML = '<p class="muted">Няма играчи.</p>';
        return;
    }

    players.forEach(player => {
        const hero = getHero(player);
        const costume = getCostume(player);

        const item = document.createElement("div");
        item.className = "player-item";

        const name = document.createElement("b");
        name.textContent = player.name || "Player";

        const role = document.createElement("small");
        role.textContent =
            player.role || hero.role || costume.name;

        item.appendChild(name);
        item.appendChild(role);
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
        $("reward").textContent = mission.reward ?? "—";
    }
}

/* =====================================================
   MAIN LOOP
===================================================== */

function animate() {
    requestAnimationFrame(animate);

    if (!renderer || !scene || !camera) return;

    const delta = Math.min(clock.getDelta(), 0.05);

    updateMovement(delta);
    updateCamera(delta);

    renderer.render(scene, camera);
}

/* =====================================================
   START GAME
===================================================== */

init3D();
createMobileControls();
connectSocket();
