# MISSION CITY — 3D Multiplayer Simulator

A browser-based 3D multiplayer simulator prototype powered by Python, Flask, Flask-SocketIO and Three.js.

## Included
- 30 selectable heroes with different roles and colors.
- Six game modes: Exploration, Delivery Rush, Rescue Team, Builder Challenge, Time Trial and Survival.
- 3D world with geometric characters, buildings, roads and a mission marker.
- Multiplayer rooms using a short join code.
- Shared player positions and shared mission completion.
- Keyboard controls (WASD / arrow keys) and touch controls on phones.
- Responsive browser interface.

## Requirements
- Python 3.10 or newer
- Internet connection for the CDN-hosted Three.js, Socket.IO client and Google Fonts.
- For multiplayer over the internet, deploy the app to a public Python host. Localhost is only accessible on the device running the server.

## Run locally (Windows / macOS / Linux)
1. Extract the ZIP.
2. Open a terminal in the extracted `cart3r_3d_mission_simulator` folder.
3. Create a virtual environment:

   Windows:
   ```bash
   py -m venv .venv
   .venv\Scripts\activate
   ```

   macOS / Linux:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

4. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
5. Start the server:
   ```bash
   python app.py
   ```
6. Open `http://127.0.0.1:5000` in a browser.

## Play with a friend
- Both players must open the same public server address.
- One player creates a room and shares the five-character room code.
- The other player enters the code and presses "ПРИСЪЕДИНИ СЕ".
- Both players select their own hero before joining.

## Important prototype limitations
- Room/player data is stored in server memory. Restarting the server clears rooms.
- This is a playable prototype, not a production-scale MMO. There is no account system, persistent save data, anti-cheat, voice chat or matchmaking.
- Missions are shared text objectives. The "complete mission" button currently advances the shared mission; it does not yet validate in-world objectives.
- Hero differences are currently represented by role, color and metadata; unique 3D meshes, animations, abilities and mission-specific skills are future development.
- The game uses procedural primitive 3D models, not imported character art.
- For production deployment, set a strong SECRET_KEY, restrict CORS, add authentication/rate limits, persistent storage, server-side movement validation and HTTPS.
