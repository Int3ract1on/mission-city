
from flask import Flask, render_template, request, jsonify
from flask_socketio import SocketIO, join_room, emit
from uuid import uuid4
from threading import Lock
import random
import time
import math

app = Flask(__name__)
app.config["SECRET_KEY"] = "mission-city-secret-key"

socketio = SocketIO(
    app,
    cors_allowed_origins="*",
    async_mode="threading"
)

lock = Lock()

# ---------------- HEROES ----------------

HEROES = [
    {"id": i, "name": name, "role": role, "color": color, "speed": speed}
    for i, (name, role, color, speed) in enumerate([
        ("Nova", "Explorer", "#55d6ff", 1.10),
        ("Blaze", "Racer", "#ff554f", 1.20),
        ("Pixel", "Engineer", "#a78bfa", 1.00),
        ("Atlas", "Builder", "#f59e0b", .95),
        ("Luna", "Medic", "#f9a8d4", 1.00),
        ("Rex", "Guard", "#94a3b8", 1.05),
        ("Echo", "Scout", "#34d399", 1.15),
        ("Zed", "Pilot", "#facc15", 1.15),
        ("Mira", "Scientist", "#c084fc", 1.00),
        ("Bolt", "Mechanic", "#fb923c", 1.10),
        ("Frost", "Survivor", "#7dd3fc", 1.00),
        ("Vega", "Captain", "#e879f9", 1.05),
        ("Cobra", "Tracker", "#a3e635", 1.15),
        ("Kite", "Courier", "#38bdf8", 1.20),
        ("Orion", "Miner", "#d4d4d8", .95),
        ("Juno", "Farmer", "#86efac", 1.00),
        ("Drift", "Driver", "#f87171", 1.20),
        ("Sage", "Hacker", "#4ade80", 1.05),
        ("Titan", "Heavy", "#cbd5e1", .90),
        ("Skye", "Aviator", "#60a5fa", 1.15),
        ("Ash", "Firefighter", "#f97316", 1.05),
        ("Iris", "Artist", "#e879f9", 1.00),
        ("Ghost", "Infiltrator", "#a1a1aa", 1.15),
        ("Chief", "Leader", "#fbbf24", 1.00),
        ("Comet", "Athlete", "#22d3ee", 1.20),
        ("Dune", "Nomad", "#d6a77a", 1.00),
        ("Storm", "Rescue", "#818cf8", 1.10),
        ("Chip", "Inventor", "#2dd4bf", 1.00),
        ("Raven", "Detective", "#64748b", 1.05),
        ("Sunny", "Helper", "#fde047", 1.00),
    ])
]

# ---------------- GAME MODES ----------------

MODES = [
    {"id": "exploration", "name": "Exploration", "desc": "Изследвай картата и откривай точки."},
    {"id": "delivery", "name": "Delivery Rush", "desc": "Доставяй пакети преди времето да изтече."},
    {"id": "rescue", "name": "Rescue Team", "desc": "Събирай екип и спасявай оцелели."},
    {"id": "construction", "name": "Builder Challenge", "desc": "Събирай материали и завършвай строежи."},
    {"id": "racing", "name": "Time Trial", "desc": "Стигни до целта възможно най-бързо."},
    {"id": "survival", "name": "Survival", "desc": "Изпълнявай задачи и оцелявай."},
]

# ---------------- MISSIONS ----------------

MISSION_TEMPLATES = {
    "exploration": [
        "Открий наблюдателната кула",
        "Намери скрития лагер",
        "Посети стария мост",
        "Открий 3 контролни точки",
        "Изследвай северната зона"
    ],
    "delivery": [
        "Достави медицинския пакет",
        "Занеси инструменти до гаража",
        "Достави хранителни запаси",
        "Пренеси важен документ",
        "Завърши експресна доставка"
    ],
    "rescue": [
        "Открий изгубения турист",
        "Помогни на блокиран работник",
        "Ескортирай екипа до базата",
        "Събери спасителния комплект",
        "Активирай спасителния сигнал"
    ],
    "construction": [
        "Събери 5 строителни части",
        "Поправи повредения генератор",
        "Изгради временен заслон",
        "Достави дървен материал",
        "Завърши ремонтната площадка"
    ],
    "racing": [
        "Премини през 5 маркера",
        "Постави нов личен рекорд",
        "Завърши градския маршрут",
        "Премини през тунела",
        "Финиширай без да спираш"
    ],
    "survival": [
        "Събери провизии",
        "Намери безопасна зона",
        "Активирай радиостанцията",
        "Събери вода и храна",
        "Стигни до евакуационната точка"
    ],
}

# ---------------- VEHICLES ----------------

VEHICLE_TEMPLATES = [
    {"id": "car_sport", "name": "Sport", "color": "#e63946", "x": -8, "z": -10},
    {"id": "car_suv", "name": "SUV", "color": "#2878b5", "x": 0, "z": -10},
    {"id": "car_police", "name": "Police", "color": "#e8edf2", "x": 8, "z": -10},
    {"id": "car_ambulance", "name": "Ambulance", "color": "#f4f4f4", "x": 16, "z": -10},
    {"id": "car_fire", "name": "Fire Truck", "color": "#d9342b", "x": -16, "z": -10},
]

rooms = {}

def create_vehicles():
    vehicles = {}

    for template in VEHICLE_TEMPLATES:
        vehicle = dict(template)
        vehicle.update({
            "rotation": 0.0,
            "driver": None
        })
        vehicles[vehicle["id"]] = vehicle

    return vehicles

# ---------------- PUBLIC ROOM DATA ----------------

def public_room(code):
    room = rooms.get(code)

    if not room:
        return None

    return {
        "code": code,
        "mode": room["mode"],
        "players": [
            {
                "id": p["id"],
                "name": p["name"],
                "hero": p["hero"],
                "hero_id": p["hero_id"],
                "role": p["role"],
                "color": p["color"],
                "speed": p["speed"],
                "x": p["x"],
                "z": p["z"],
                "vehicle_id": p["vehicle_id"]
            }
            for p in room["players"].values()
        ],
        "vehicles": [
            dict(v)
            for v in room["vehicles"].values()
        ],
        "mission": room["mission"],
        "completed": room["completed"],
        "started": room["started"],
    }

def broadcast_room(code):
    data = public_room(code)
    if data:
        socketio.emit("room_update", data, to=code)

def release_player_vehicle(room, player):
    vehicle_id = player.get("vehicle_id")

    if vehicle_id and vehicle_id in room["vehicles"]:
        vehicle = room["vehicles"][vehicle_id]

        if vehicle["driver"] == player["id"]:
            vehicle["driver"] = None

    player["vehicle_id"] = None

# ---------------- WEBSITE ----------------

@app.route("/")
def index():
    return render_template(
        "index.html",
        heroes=HEROES,
        modes=MODES
    )

# ---------------- MISSION API ----------------

@app.route("/api/mission/<mode>")
def mission(mode):
    if mode not in MISSION_TEMPLATES:
        return jsonify({"error": "Unknown mode"}), 404

    return jsonify({
        "title": random.choice(MISSION_TEMPLATES[mode]),
        "mode": mode,
        "reward": random.choice([100, 150, 200, 250]),
        "id": str(uuid4())[:8]
    })

# ---------------- ROOM API ----------------

@app.route("/api/room/<code>")
def get_room(code):
    data = public_room(code.upper())

    if data:
        return jsonify(data), 200

    return jsonify({"error": "Room not found"}), 404

# ---------------- CREATE ROOM ----------------

@socketio.on("create_room")
def create_room(data):
    data = data or {}
    code = uuid4().hex[:5].upper()

    mode = data.get("mode", "exploration")

    if mode not in MISSION_TEMPLATES:
        mode = "exploration"

    with lock:
        rooms[code] = {
            "mode": mode,
            "players": {},
            "vehicles": create_vehicles(),
            "mission": random.choice(MISSION_TEMPLATES[mode]),
            "completed": 0,
            "started": True
        }

    join_room(code)
    emit("room_created", public_room(code))

# ---------------- JOIN ROOM ----------------

@socketio.on("join_room")
def on_join(data):
    data = data or {}
    code = str(data.get("code", "")).upper().strip()
    name = str(data.get("name", "Player"))[:16]

    try:
        hero = int(data.get("hero", 0))
    except (TypeError, ValueError):
        hero = 0

    hero = max(0, min(hero, len(HEROES) - 1))

    if not code or code not in rooms:
        emit("join_error", {"message": "Стаята не е намерена."})
        return

    hero_data = HEROES[hero]
    pid = request.sid

    with lock:
        rooms[code]["players"][pid] = {
            "id": pid,
            "name": name or "Player",
            "hero": hero_data["name"],
            "hero_id": hero_data["id"],
            "role": hero_data["role"],
            "color": hero_data["color"],
            "speed": hero_data["speed"],
            "x": random.uniform(-3, 3),
            "z": random.uniform(-3, 3),
            "vehicle_id": None,
            "last_seen": time.time()
        }

    join_room(code)
    emit("room_joined", public_room(code))
    broadcast_room(code)

# ---------------- PLAYER MOVEMENT ----------------

@socketio.on("move")
def on_move(data):
    data = data or {}
    code = str(data.get("code", "")).upper()

    if code not in rooms:
        return

    with lock:
        player = rooms[code]["players"].get(request.sid)

        if not player or player.get("vehicle_id"):
            return

        try:
            x = float(data.get("x", 0))
            z = float(data.get("z", 0))
        except (TypeError, ValueError):
            return

        if not math.isfinite(x) or not math.isfinite(z):
            return

        player["x"] = max(-24, min(24, x))
        player["z"] = max(-24, min(24, z))
        player["last_seen"] = time.time()

    broadcast_room(code)

# ---------------- ENTER VEHICLE ----------------

@socketio.on("enter_vehicle")
def enter_vehicle(data):
    data = data or {}
    code = str(data.get("code", "")).upper()
    vehicle_id = str(data.get("vehicle_id", ""))

    if code not in rooms:
        emit("vehicle_error", {"message": "Стаята не е намерена."})
        return

    with lock:
        room = rooms[code]
        player = room["players"].get(request.sid)
        vehicle = room["vehicles"].get(vehicle_id)

        if not player or not vehicle:
            emit("vehicle_error", {"message": "Автомобилът не е намерен."})
            return

        if player.get("vehicle_id"):
            emit("vehicle_error", {"message": "Вече си в автомобил."})
            return

        if vehicle["driver"] is not None:
            emit("vehicle_error", {"message": "Този автомобил вече се управлява."})
            return

        distance = math.hypot(
            player["x"] - vehicle["x"],
            player["z"] - vehicle["z"]
        )

        if distance > 4.5:
            emit("vehicle_error", {"message": "Приближи се до автомобила."})
            return

        vehicle["driver"] = request.sid
        player["vehicle_id"] = vehicle_id
        player["x"] = vehicle["x"]
        player["z"] = vehicle["z"]

    emit("vehicle_entered", {"vehicle_id": vehicle_id})
    broadcast_room(code)

# ---------------- EXIT VEHICLE ----------------

@socketio.on("exit_vehicle")
def exit_vehicle(data):
    data = data or {}
    code = str(data.get("code", "")).upper()

    if code not in rooms:
        return

    with lock:
        room = rooms[code]
        player = room["players"].get(request.sid)

        if not player or not player.get("vehicle_id"):
            return

        vehicle = room["vehicles"].get(player["vehicle_id"])

        if vehicle:
            player["x"] = max(-24, min(24, vehicle["x"] + 2.2))
            player["z"] = max(-24, min(24, vehicle["z"] + 1.2))

        release_player_vehicle(room, player)
        player["last_seen"] = time.time()

    emit("vehicle_exited", {})
    broadcast_room(code)

# ---------------- DRIVE VEHICLE ----------------

@socketio.on("drive_vehicle")
def drive_vehicle(data):
    data = data or {}
    code = str(data.get("code", "")).upper()
    vehicle_id = str(data.get("vehicle_id", ""))

    if code not in rooms:
        return

    try:
        x = float(data.get("x"))
        z = float(data.get("z"))
        rotation = float(data.get("rotation"))
    except (TypeError, ValueError):
        return

    if not all(math.isfinite(v) for v in (x, z, rotation)):
        return

    with lock:
        room = rooms[code]
        player = room["players"].get(request.sid)
        vehicle = room["vehicles"].get(vehicle_id)

        if not player or not vehicle:
            return

        if vehicle["driver"] != request.sid:
            return

        vehicle["x"] = max(-24, min(24, x))
        vehicle["z"] = max(-24, min(24, z))
        vehicle["rotation"] = rotation
        player["x"] = vehicle["x"]
        player["z"] = vehicle["z"]
        player["last_seen"] = time.time()

    broadcast_room(code)

# ---------------- COMPLETE MISSION ----------------

@socketio.on("complete_mission")
def complete_mission(data):
    data = data or {}
    code = str(data.get("code", "")).upper()

    if code not in rooms:
        return

    if request.sid not in rooms[code]["players"]:
        return

    with lock:
        room = rooms[code]
        room["completed"] += 1
        room["mission"] = random.choice(
            MISSION_TEMPLATES[room["mode"]]
        )

        update = {
            "mission": room["mission"],
            "completed": room["completed"]
        }

    socketio.emit("mission_update", update, to=code)
    broadcast_room(code)

# ---------------- DISCONNECT ----------------

@socketio.on("disconnect")
def on_disconnect():
    with lock:
        for code, room in list(rooms.items()):
            if request.sid in room["players"]:
                player = room["players"][request.sid]
                release_player_vehicle(room, player)
                del room["players"][request.sid]

                if not room["players"]:
                    del rooms[code]
                else:
                    socketio.emit("room_update", public_room(code), to=code)

                break

# ---------------- START SERVER ----------------

if __name__ == "__main__":
    socketio.run(
        app,
        host="0.0.0.0",
        port=5000,
        debug=True
    )
