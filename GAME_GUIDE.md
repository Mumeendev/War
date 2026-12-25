# WARFRONT

WARFRONT is a browser-based 3D action prototype built with HTML, CSS, JavaScript, Three.js, Express, and Socket.IO. It includes persistent player accounts, solo missions against bots, ranked online matches, squads, selectable weapons, and drivable vehicles.

## Run the game

1. Install Node.js 18 or later.
2. In the project folder, run `npm install`.
3. Start the server with `npm start`.
4. Open `http://localhost:3000` in a modern desktop or mobile browser.

For multiplayer, all players must connect to the same server address. To host outside your computer, deploy the project on a reachable Node.js host and configure its network/firewall to allow the server port.

## Deploy on Render

The server entry point is `server.js`; there is no `app.js`. In Render, create a **Web Service** for this project and use:

| Setting | Value |
| --- | --- |
| Root Directory | Leave blank when `package.json` is at the repository root |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/status` |

Do not enter `node app.js` or set `PORT` manually. The included `render.yaml` defines these settings for a Render Blueprint. Render's default filesystem is temporary; configure a persistent disk and set `WARFRONT_DATA_DIR` to its mount path if player accounts must survive redeploys or restarts.

## Accounts and progress

Create an account with a unique 3–18 character username, an in-game callsign, and a password of at least 8 characters. Sign in with the username and password; use **SIGN OUT** to revoke the current session. Passwords are stored as salted scrypt hashes. Account data and progress are stored in `data/profiles.json`, which is excluded from Git.

## Modes and missions

- **Normal** is solo PvE. Pick a field order, then fight eight bots. Solo mission progress and rewards are separate from ranked points.
- **Ranked** is online PvP. Players join the same matchmaking queue, can form squads, and earn or lose no points for Normal missions. Matchmaking waits for at least two separate groups so a squad is not matched against itself.
- Solo field orders include eliminating eight hostiles, driving while eliminating three, surviving 90 seconds while eliminating two, and eliminating five with the selected weapon.
- Normal missions begin with a transport plane drop. Use **SKIP DROP** if you want to land immediately.
- Squad voice is optional. Join/create a squad and enable the microphone in the lobby or from the in-game HUD. Each player must grant microphone permission.

The server keeps account, ranked, and solo mission records. Solo combat runs locally in the browser; mission completion is reported to the server for persistence.

## Controls

**Keyboard and mouse:** `W A S D` move, mouse aims, left mouse button fires, `R` reloads, `E` enters or exits a nearby vehicle, and `Esc` pauses. Use the lobby selectors to choose a weapon, vehicle skin, mission, or mode.

**Touch devices:** use the left virtual joystick to move, drag across the battlefield to aim, and use the Fire, Reload, and Enter/Exit Vehicle buttons.

## Install on a phone

### Install the web app

Deploy WARFRONT to a public HTTPS Node.js host, then open its URL on the phone. In Android Chrome choose **Install app** (or **Add to Home screen**); on iPhone/iPad Safari choose **Share → Add to Home Screen**. The service worker caches the app shell after the first visit, but accounts, matchmaking, and voice still need the hosted server and an internet connection.

### Build an Android APK with Capacitor

This packages the web interface in an Android app; it does not bundle or replace the multiplayer server. First deploy the Node.js server over HTTPS and set `app-config.js` to that public backend URL, for example:

```js
window.WARFRONT_SERVER_URL = "https://your-warfront-domain.example";
```

From the project folder in PowerShell, install Capacitor and create its Android project:

```powershell
npm install @capacitor/core @capacitor/android
npm install --save-dev @capacitor/cli
npx cap init WARFRONT com.apata.warfront --web-dir=www
New-Item -ItemType Directory -Force www
Copy-Item -Path index.html,style.css,game.js,app-config.js,manifest.webmanifest,app-icon.svg,service-worker.js -Destination www\
Copy-Item -Path img,iut -Destination www\ -Recurse
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio, build and sign an APK for direct installation, or an AAB for Google Play. Keep the web assets in `www` up to date and run `npx cap sync android` after changing them. The app needs network access to reach the hosted backend and the Three.js/font CDNs.

The server allows Capacitor's usual `https://localhost` and `capacitor://localhost` origins for REST API requests. If your Capacitor setup uses a different origin, set `WARFRONT_ALLOWED_ORIGINS` on the server to a comma-separated list of the exact allowed origins.

## Squad voice and networking

Phone microphone access requires HTTPS (or localhost during development) and the player's permission. Voice uses WebRTC with a public STUN server by default; some mobile networks need a TURN relay. Configure any additional ICE servers in `app-config.js`. TURN service credentials should be short-lived rather than permanent secrets embedded in the app. For public deployment, use HTTPS/WSS and keep the server reachable while players are online.

## Assets

In-game operators are built from 3D geometry and each account can select a male or female look; account-specific palettes give operators distinct appearances. Selected guns are modeled and held by the 3D characters. The lobby introduces Cipher, a level-one Code Warrior, and shows the character's HP, MP, attack, defense, speed, and three skills. The weapon gallery in `img/image.png` supplies the armory preview and weapon selector artwork. The 20 photos in the `iut/` vehicle gallery are cropped into in-game vehicle images and matched to the vehicle skins.

The lobby supports account-specific male/female operators and optional generated concept artwork. Set `OPENAI_API_KEY` only in the server environment; never in source or profile data. Generated images are saved under `data/generated-art`. The Image API provides concept references; it does not create an editable 3D mesh. Operators, vehicles, and weapons remain local Three.js game meshes, with the tactical shotgun assembled from named, separable parts for animation.

Three.js and the selected fonts load from public CDNs, so the first page load requires an internet connection. The offline cache is an app-shell convenience, not an offline game server.
