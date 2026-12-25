import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.WARFRONT_DATA_DIR || path.join(ROOT, "data");
const PROFILE_FILE = path.join(DATA_DIR, "profiles.json");
const GENERATED_ART_DIR = path.join(DATA_DIR, "generated-art");
const scrypt = promisify(crypto.scrypt);
const PORT = Number(process.env.PORT) || 3000;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY?.trim();
const OPENAI_IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-2.6-flare";
const MAX_PLAYERS = 12;
const PARTY_LIMIT = 4;
const OPERATOR_STYLES = 12;
const MOVE_SPEED = 8.2;
const ARENA_LIMIT = 88;
const DAMAGE = 34;
const GENERATED_ART_TYPES = ["operator", "vehicle", "weapon"];
const OPERATOR_ART_PROMPTS = {
  male: "Create an original, rugged male protagonist inspired by a modern coastal crime-game antihero. Late 20s to early 30s, athletic build, sun-kissed skin, short messy brown hair, light stubble, sharp jawline, calm and confident expression. Wearing an unbuttoned tropical linen shirt over a fitted white tank top, faded jeans, and a thin gold chain. Standing on a Miami-inspired Leonida boat dock or waterfront street at golden hour, palm trees, pastel art-deco buildings, and a classic convertible or speedboat nearby. Cinematic open-world game lighting, warm sunset rim light, crisp fabric and skin textures, 16:9 aspect ratio, no text or watermarks.",
  female: "Create a realistic, confident Latina female open-world crime-game protagonist inspired by Vice City promotional art. Dark wavy shoulder-length hair, sharp eyes, subtle beauty marks on her cheek and near her lower lip, wearing a black leather jacket over a fitted top, red paisley bandana, and gold hoops. Standing in a Miami-inspired coastal street at sunset with palm trees and glowing neon reflections. Bold dark ink outlines, smooth airbrushed shading, warm sunset rim lighting, vibrant pink and purple neon tones, detailed skin and fabric textures, 9:16 vertical framing.",
};
const VEHICLE_ART_PROMPT = "Photorealistic modern open-world crime game vehicle design, sleek 1980s-inspired Miami sports coupe in metallic deep teal, clearcoat paint with subtle micro-scratches, realistic brake calipers and alloy wheels, wet asphalt reflections, golden-hour neon magenta and cyan rim lighting, three-quarter front angle, clean studio-grade PBR look, no text, no logos, no brand badges, no watermarks.";
const RANKS = [
  { name: "ROOKIE", xp: 0 },
  { name: "BRONZE", xp: 100 },
  { name: "SILVER", xp: 300 },
  { name: "GOLD", xp: 650 },
  { name: "PLATINUM", xp: 1100 },
  { name: "DIAMOND", xp: 1800 },
  { name: "LEGEND", xp: 2800 },
];
const MISSIONS = [
  { id: "first-drop", title: "FIRST DROP", description: "Complete your first online match.", reward: 80 },
  { id: "headhunter", title: "HEADHUNTER", description: "Get 3 eliminations in one match.", reward: 120 },
  { id: "long-haul", title: "LONG HAUL", description: "Survive for 2 minutes in one match.", reward: 100 },
  { id: "squad-ops", title: "SQUAD OPERATIVE", description: "Deploy with a squad.", reward: 100 },
  { id: "zone-victor", title: "ZONE VICTOR", description: "Win an online match.", reward: 200 },
];
const SOLO_MISSIONS = [
  { id: "bot-clear", title: "BOT CLEAR", description: "Eliminate all 8 hostile bots.", reward: 100, kills: 8 },
  { id: "wheels-up", title: "WHEELS UP", description: "Drive for 30 seconds and eliminate 3 bots.", reward: 160, kills: 3, driveSeconds: 30 },
  { id: "last-light", title: "LAST LIGHT", description: "Survive for 90 seconds and eliminate 2 bots.", reward: 140, kills: 2, surviveSeconds: 90 },
  { id: "crack-shot", title: "CRACK SHOT", description: "Eliminate 5 bots with your chosen weapon.", reward: 180, kills: 5 },
];
const WEAPONS = [
  { id: "neon-revolver", name: "NEON REVOLVER", type: "Revolver", category: "pistol", damage: 38, fireMs: 280, range: 55, magazine: 8, reserve: 64, reloadMs: 1250, speed: 84, color: "#e47fff" },
  { id: "glacial-sniper", name: "GLACIAL SNIPER", type: "Sniper rifle", category: "sniper", damage: 95, fireMs: 900, range: 145, magazine: 5, reserve: 35, reloadMs: 1900, speed: 190, color: "#b6e8ff" },
  { id: "salvaged-shotgun", name: "SALVAGED SHOTGUN", type: "Shotgun", category: "shotgun", damage: 68, fireMs: 700, range: 30, magazine: 6, reserve: 42, reloadMs: 2100, speed: 72, color: "#ffc16b" },
  { id: "jade-pulse", name: "JADE PULSE RIFLE", type: "Pulse rifle", category: "energy", damage: 26, fireMs: 160, range: 80, magazine: 24, reserve: 120, reloadMs: 1550, speed: 135, color: "#64e7b5" },
  { id: "laser-smg", name: "LASER SMG", type: "Submachine gun", category: "smg", damage: 18, fireMs: 75, range: 55, magazine: 32, reserve: 160, reloadMs: 1400, speed: 118, color: "#68e5ff" },
  { id: "plasma-cannon", name: "PLASMA CANNON", type: "Heavy weapon", category: "heavy", damage: 84, fireMs: 900, range: 100, magazine: 8, reserve: 40, reloadMs: 2400, speed: 105, color: "#ff8b54" },
  { id: "castle-crossbow", name: "CASTLE CROSSBOW", type: "Crossbow", category: "crossbow", damage: 100, fireMs: 1200, range: 95, magazine: 1, reserve: 24, reloadMs: 1200, speed: 125, color: "#d8b07b" },
  { id: "aero-carbine", name: "AERO BEAM CARBINE", type: "Energy carbine", category: "energy", damage: 25, fireMs: 140, range: 100, magazine: 26, reserve: 130, reloadMs: 1500, speed: 165, color: "#e7da86" },
  { id: "hydro-harpoon", name: "HYDRO HARPOON", type: "Harpoon launcher", category: "harpoon", damage: 88, fireMs: 800, range: 90, magazine: 5, reserve: 30, reloadMs: 1850, speed: 95, color: "#65cae8" },
  { id: "dual-revolvers", name: "DUAL REVOLVERS", type: "Dual pistols", category: "pistol", damage: 28, fireMs: 170, range: 55, magazine: 16, reserve: 96, reloadMs: 1750, speed: 93, color: "#e5c26c" },
  { id: "gauss-pistol", name: "COMPACT GAUSS", type: "Gauss pistol", category: "pistol", damage: 40, fireMs: 260, range: 70, magazine: 10, reserve: 70, reloadMs: 1350, speed: 155, color: "#dbe9ff" },
  { id: "kalashnikov", name: "KALASHNIKOV VARIANT", type: "Assault rifle", category: "rifle", damage: 34, fireMs: 110, range: 90, magazine: 30, reserve: 150, reloadMs: 1350, speed: 132, color: "#f6c978" },
  { id: "fire-spitter", name: "FIRE SPITTER", type: "Multi-barrel gun", category: "heavy", damage: 55, fireMs: 350, range: 36, magazine: 12, reserve: 60, reloadMs: 1950, speed: 58, color: "#ff713b" },
  { id: "lever-rifle", name: "LEVER-ACTION RIFLE", type: "Lever-action rifle", category: "rifle", damage: 72, fireMs: 550, range: 110, magazine: 7, reserve: 56, reloadMs: 2050, speed: 145, color: "#ddb073" },
  { id: "bio-rifle", name: "ORGANIC BIO-RIFLE", type: "Biological rifle", category: "bio", damage: 29, fireMs: 210, range: 75, magazine: 18, reserve: 90, reloadMs: 1800, speed: 82, color: "#7bea73" },
  { id: "shipwreck-harpoon", name: "SHIPWRECK HARPOON", type: "Harpoon gun", category: "harpoon", damage: 95, fireMs: 1000, range: 100, magazine: 4, reserve: 28, reloadMs: 2200, speed: 108, color: "#62ddd0" },
  { id: "void-smg", name: "VOID ENERGY SMG", type: "Energy SMG", category: "energy", damage: 20, fireMs: 85, range: 65, magazine: 28, reserve: 140, reloadMs: 1450, speed: 175, color: "#7cdcff" },
];
const VEHICLES = [
  "APACHE", "RANGER", "OUTLANDER", "TITAN", "SCOUT", "VIPER", "NOMAD", "BRUISER",
  "FALCON", "WRAITH", "COBRA", "MARAUDER", "PHANTOM", "RECON", "PREDATOR", "STORM",
  "BADLANDS", "RAPTOR", "WARTHOG", "SENTINEL",
].map((name, index) => ({ id: index, name }));
const SOLIDS = [
  { x: -26, z: -18, hx: 8, hz: 6.5, height: 7 },
  { x: 27, z: 17, hx: 9.6, hz: 7, height: 8 },
  { x: -37, z: 32, hx: 5.4, hz: 5.4, height: 5.5 },
  { x: 40, z: -30, hx: 7, hz: 5.4, height: 6 },
  { x: -12, z: 14, hx: 5.2, hz: 1.9, height: 3.5 },
  { x: 12, z: -16, hx: 5.2, hz: 1.9, height: 3.5 },
  { x: 37, z: 1, hx: 5.2, hz: 1.9, height: 3.5 },
  { x: -42, z: -4, hx: 5.2, hz: 1.9, height: 3.5 },
  { x: 5, z: -35, hx: 3.2, hz: 1.7, height: 3.2 },
  { x: -7, z: 27, hx: 0.7, hz: 0.7, height: 1.4 },
  { x: 8, z: -31, hx: 0.7, hz: 0.7, height: 1.4 },
  { x: 44, z: -5, hx: 0.7, hz: 0.7, height: 1.4 },
  { x: 0, z: 23, hx: 1.9, hz: 0.7, height: 0.9 },
  { x: -8, z: -24, hx: 0.7, hz: 1.6, height: 0.9 },
];

const app = express();
const server = createServer(app);
const io = new Server(server, { cors: { origin: true } });
const profiles = new Map();
const authAttempts = new Map();
const connectedPlayers = new Map();
const parties = new Map();
const playerParty = new Map();
const queue = [];
const matches = new Map();

function persistProfiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temporary = `${PROFILE_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(Object.fromEntries(profiles), null, 2), "utf8");
  fs.renameSync(temporary, PROFILE_FILE);
}

function loadProfiles() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PROFILE_FILE)) return;
  const data = JSON.parse(fs.readFileSync(PROFILE_FILE, "utf8"));
  for (const saved of Object.values(data)) {
    const profile = {
      ...saved,
      rankPoints: saved.rankPoints ?? saved.xp ?? 0,
      xp: saved.xp ?? 0,
      missions: saved.missions || {},
      soloMissions: saved.soloMissions || {},
      weaponId: WEAPONS.some((weapon) => weapon.id === saved.weaponId) ? saved.weaponId : "kalashnikov",
      vehicleId: Number.isInteger(saved.vehicleId) ? saved.vehicleId : 0,
      gender: saved.gender === "female" ? "female" : "male",
      artwork: Object.fromEntries(GENERATED_ART_TYPES.map((type) => [
        type,
        typeof saved.artwork?.[type] === "string" && new RegExp(`^${type}-[a-f0-9-]{36}\\.png$`).test(saved.artwork[type])
          ? saved.artwork[type]
          : null,
      ])),
    };
    profiles.set(profile.id, profile);
  }
}

function cleanName(value) {
  return typeof value === "string"
    ? value.replace(/[<>\u0000-\u001f\u007f]/g, "").trim().slice(0, 18)
    : "";
}

function cleanUsername(value) {
  return typeof value === "string" && /^[A-Za-z0-9_.-]{3,18}$/.test(value.trim())
    ? value.trim()
    : "";
}

function validId(value) {
  return typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function verifyToken(hash, token) {
  if (typeof token !== "string" || typeof hash !== "string") return false;
  const expected = Buffer.from(hash, "hex");
  const supplied = Buffer.from(hashToken(token), "hex");
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}

function authenticateHttpRequest(req, res) {
  const profileId = req.get("x-profile-id");
  const token = req.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const profile = validId(profileId) ? profiles.get(profileId) : null;
  if (!profile || !verifyToken(profile.tokenHash, token)) {
    res.status(401).json({ error: "Sign in to manage generated artwork." });
    return null;
  }
  return profile;
}

function generatedArtworkPath(profile, type) {
  const filename = profile.artwork?.[type];
  if (!filename || !new RegExp(`^${type}-[a-f0-9-]{36}\\.png$`).test(filename)) return null;
  return path.join(GENERATED_ART_DIR, profile.id, filename);
}

function createAccountProfile(username, callsign, passwordSalt, passwordHash) {
  const id = crypto.randomBytes(16).toString("hex");
  return {
    id,
    username,
    usernameKey: username.toLowerCase(),
    passwordSalt,
    passwordHash,
    tokenHash: null,
    name: callsign,
    xp: 0,
    rankPoints: 0,
    wins: 0,
    kills: 0,
    games: 0,
    soloGames: 0,
    soloKills: 0,
    missions: {},
    soloMissions: {},
    weaponId: "kalashnikov",
    vehicleId: 0,
    gender: "male",
    artwork: Object.fromEntries(GENERATED_ART_TYPES.map((type) => [type, null])),
  };
}

function profileView(profile) {
  const tier = [...RANKS].reverse().find((rank) => profile.rankPoints >= rank.xp) || RANKS[0];
  return {
    id: profile.id,
    username: profile.username,
    name: profile.name,
    xp: profile.rankPoints,
    totalXp: profile.xp,
    rank: tier.name,
    rankXp: tier.xp,
    nextRankXp: RANKS.find((rank) => rank.xp > tier.xp)?.xp ?? tier.xp,
    wins: profile.wins,
    kills: profile.kills,
    games: profile.games,
    soloGames: profile.soloGames || 0,
    soloKills: profile.soloKills || 0,
    style: parseInt(profile.id.slice(-2), 16) % OPERATOR_STYLES,
    gender: profile.gender,
    artwork: Object.fromEntries(GENERATED_ART_TYPES.map((type) => [type, Boolean(profile.artwork?.[type])])),
    weaponId: profile.weaponId,
    vehicleId: profile.vehicleId,
    weapons: WEAPONS,
    vehicles: VEHICLES,
    missions: MISSIONS.map((mission) => ({
      ...mission,
      complete: Boolean(profile.missions[mission.id]),
    })),
    soloMissions: SOLO_MISSIONS.map((mission) => ({
      ...mission,
      complete: Boolean(profile.soloMissions[mission.id]),
    })),
  };
}

function issueSession(profile) {
  const previousSocket = socketFor(profile.id);
  if (previousSocket) {
    previousSocket.emit("auth:revoked", { message: "Your account signed in on another device." });
    previousSocket.disconnect(true);
  }
  const token = crypto.randomBytes(32).toString("hex");
  profile.tokenHash = hashToken(token);
  return token;
}

function authRateLimit(req, res, next) {
  const key = req.socket.remoteAddress || "unknown";
  const now = Date.now();
  let attempt = authAttempts.get(key);
  if (!attempt || now - attempt.startedAt >= 15 * 60 * 1000) {
    attempt = { startedAt: now, count: 0 };
    authAttempts.set(key, attempt);
  }
  attempt.count += 1;
  if (attempt.count > 12) {
    res.status(429).json({ error: "Too many sign-in attempts. Try again later." });
    return;
  }
  next();
}

function socketFor(playerId) {
  const id = connectedPlayers.get(playerId);
  return id ? io.sockets.sockets.get(id) : undefined;
}

function onlinePartyMembers(party) {
  return [...party.members].filter((id) => connectedPlayers.has(id));
}

function emitParty(party) {
  const members = [...party.members].map((id) => {
    const profile = profiles.get(id);
    return {
      id,
      name: profile?.name || "Operator",
      online: connectedPlayers.has(id),
      leader: party.owner === id,
      style: profile ? profileView(profile).style : 0,
      gender: profile?.gender || "male",
    };
  });
  for (const id of party.members) socketFor(id)?.emit("squad:state", { code: party.code, members });
}

function createPartyCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 5 }, () => alphabet[crypto.randomInt(alphabet.length)]).join("");
  } while (parties.has(code));
  return code;
}

function removeQueueGroup(id) {
  const index = queue.findIndex((group) => group.id === id);
  if (index !== -1) queue.splice(index, 1);
}

function leaveVoice(socket) {
  if (!socket.data.voiceJoined) return;
  socket.data.voiceJoined = false;
  const playerId = socket.data.playerId;
  const code = playerParty.get(playerId);
  const party = code ? parties.get(code) : null;
  socket.emit("voice:session-ended");
  if (!party) return;
  for (const memberId of party.members) {
    if (memberId !== playerId) socketFor(memberId)?.emit("voice:peer-left", { id: playerId });
  }
}

function leaveParty(playerId) {
  const code = playerParty.get(playerId);
  if (!code) return;
  const activeSocket = socketFor(playerId);
  if (activeSocket) leaveVoice(activeSocket);
  const party = parties.get(code);
  playerParty.delete(playerId);
  if (!party) return;
  party.members.delete(playerId);
  if (party.owner === playerId && party.members.size > 0) {
    party.owner = party.members.values().next().value;
    removeQueueGroup(`party:${code}`);
    party.queued = false;
  }
  if (party.members.size === 0) {
    removeQueueGroup(`party:${code}`);
    parties.delete(code);
  } else {
    emitParty(party);
  }
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    weaponId: player.weaponId,
    vehicleId: player.vehicleId,
    vehicleIndex: player.vehicleIndex,
    style: player.style,
    gender: player.gender,
    teamId: player.teamId,
    x: player.x,
    z: player.z,
    yaw: player.yaw,
    health: player.health,
    armor: player.armor,
    alive: player.alive,
    kills: player.kills,
    ammo: player.ammo,
    reserve: player.reserve,
  };
}

function publicVehicle(vehicle) {
  return {
    id: vehicle.id,
    skinId: vehicle.skinId,
    x: vehicle.x,
    z: vehicle.z,
    yaw: vehicle.yaw,
    driverId: vehicle.driverId,
  };
}

function isBlocked(x, z) {
  return SOLIDS.some((solid) =>
    x >= solid.x - solid.hx - 0.7 && x <= solid.x + solid.hx + 0.7 &&
    z >= solid.z - solid.hz - 0.7 && z <= solid.z + solid.hz + 0.7
  );
}

function shotBlocked(origin, direction, maxDistance) {
  for (const solid of SOLIDS) {
    let near = 0;
    let far = maxDistance;
    for (const [position, delta, minimum, maximum] of [
      [origin.x, direction.x, solid.x - solid.hx, solid.x + solid.hx],
      [origin.z, direction.z, solid.z - solid.hz, solid.z + solid.hz],
    ]) {
      if (Math.abs(delta) < 1e-6) {
        if (position < minimum || position > maximum) {
          near = Infinity;
          break;
        }
        continue;
      }
      let entry = (minimum - position) / delta;
      let exit = (maximum - position) / delta;
      if (entry > exit) [entry, exit] = [exit, entry];
      near = Math.max(near, entry);
      far = Math.min(far, exit);
    }
    if (near <= far && near <= maxDistance && near >= 0 &&
        origin.y + direction.y * near <= solid.height) return true;
  }
  return false;
}

function emitMatchState(match) {
  const players = [...match.players.values()].map(publicPlayer);
  io.to(match.room).emit("match:state", {
    players,
    vehicles: match.vehicles.map(publicVehicle),
    alive: players.filter((player) => player.alive).length,
  });
}

function startMatch(playerIds, mode) {
  const id = crypto.randomUUID();
  const room = `match:${id}`;
  const match = {
    id,
    room,
    mode,
    startedAt: Date.now(),
    players: new Map(),
    vehicles: [
      { id: 0, skinId: 0, x: -5, z: -40, yaw: 0, driverId: null },
      { id: 1, skinId: 5, x: -47, z: 5, yaw: Math.PI / 2, driverId: null },
      { id: 2, skinId: 10, x: 45, z: 12, yaw: -Math.PI / 2, driverId: null },
      { id: 3, skinId: 15, x: 5, z: 43, yaw: Math.PI, driverId: null },
    ],
    finished: false,
  };
  const spacing = (Math.PI * 2) / playerIds.length;
  const radius = playerIds.length > 6 ? 43 : 34;

  playerIds.forEach((playerId, index) => {
    const profile = profiles.get(playerId);
    const socket = socketFor(playerId);
    if (!profile || !socket) return;
    let angle = spacing * index;
    let x = Math.sin(angle) * radius;
    let z = Math.cos(angle) * radius;
    for (let attempt = 0; attempt < 36; attempt += 1) {
      const occupied = [...match.players.values()].some((other) => Math.hypot(other.x - x, other.z - z) < 8);
      if (!isBlocked(x, z) && !occupied) break;
      angle += spacing / 8;
      const adjustedRadius = radius + Math.floor(attempt / 8) * 3;
      x = Math.sin(angle) * adjustedRadius;
      z = Math.cos(angle) * adjustedRadius;
    }
    const player = {
      id: playerId,
      name: profile.name,
      weaponId: profile.weaponId,
      vehicleId: profile.vehicleId,
      vehicleIndex: null,
      style: profileView(profile).style,
      gender: profile.gender,
      teamId: playerParty.get(playerId) || playerId,
      x,
      z,
      yaw: angle + Math.PI,
      health: 100,
      armor: 100,
      alive: true,
      kills: 0,
      ammo: WEAPONS.find((weapon) => weapon.id === profile.weaponId).magazine,
      reserve: WEAPONS.find((weapon) => weapon.id === profile.weaponId).reserve,
      lastMove: Date.now(),
      lastShot: 0,
      socketId: socket.id,
    };
    match.players.set(playerId, player);
    socket.data.matchId = id;
    socket.join(room);
  });
  matches.set(id, match);

  const roster = [...match.players.values()].map(publicPlayer);
  for (const player of match.players.values()) {
    socketFor(player.id)?.emit("match:started", {
      matchId: id,
      mode,
      selfId: player.id,
      players: roster,
      teammates: roster.filter((other) => other.teamId === player.teamId).map((other) => other.id),
      vehicles: match.vehicles.map(publicVehicle),
    });
  }
}

function tryStartMatch(mode) {
  while (queue.filter((group) => group.mode === mode).length >= 2) {
    const groups = [];
    let count = 0;
    for (const group of queue.filter((entry) => entry.mode === mode)) {
      if (count + group.members.length > MAX_PLAYERS) continue;
      groups.push(group);
      count += group.members.length;
      if (count >= MAX_PLAYERS) break;
    }
    if (groups.length < 2) return;
    for (const group of groups) {
      removeQueueGroup(group.id);
      if (group.id.startsWith("party:")) {
        const party = parties.get(group.id.slice(6));
        if (party) party.queued = false;
      }
      group.members.forEach((member) => socketFor(member)?.emit("queue:state", { queued: false, message: "MATCH FOUND" }));
    }
    startMatch(groups.flatMap((group) => group.members), mode);
  }
}

function checkMatchEnd(match) {
  const teams = new Set([...match.players.values()].filter((player) => player.alive).map((player) => player.teamId));
  if (teams.size <= 1) finishMatch(match, teams.values().next().value || null);
}

function eliminatePlayer(match, player, killer = null) {
  if (!player.alive) return;
  player.alive = false;
  if (player.vehicleIndex !== null) {
    const vehicle = match.vehicles[player.vehicleIndex];
    if (vehicle?.driverId === player.id) vehicle.driverId = null;
    player.vehicleIndex = null;
  }
  if (killer) killer.kills += 1;
  io.to(match.room).emit("player:eliminated", {
    playerId: player.id,
    killerId: killer?.id || null,
  });
  emitMatchState(match);
  checkMatchEnd(match);
}

function finishMatch(match, winningTeam) {
  if (match.finished) return;
  match.finished = true;
  const duration = Math.max(1, Math.round((Date.now() - match.startedAt) / 1000));
  for (const player of match.players.values()) {
    const profile = profiles.get(player.id);
    if (!profile) continue;
    const won = player.teamId === winningTeam;
    profile.games += 1;
    profile.kills += player.kills;
    if (won) profile.wins += 1;
    const earnedPoints = (won ? 50 : 10) + player.kills * 15;
    profile.xp += earnedPoints;
    if (match.mode === "ranked") profile.rankPoints += earnedPoints;
    const earned = [];
    const complete = (missionId, condition) => {
      if (profile.missions[missionId] || !condition) return;
      const mission = MISSIONS.find((item) => item.id === missionId);
      if (!mission) return;
      profile.missions[missionId] = true;
      profile.xp += mission.reward;
      if (match.mode === "ranked") profile.rankPoints += mission.reward;
      earned.push(mission.title);
    };
    complete("first-drop", true);
    complete("headhunter", player.kills >= 3);
    complete("long-haul", duration >= 120);
    complete("squad-ops", player.teamId !== player.id);
    complete("zone-victor", won);

    const socket = socketFor(player.id);
    socket?.emit("match:ended", {
      won,
      kills: player.kills,
      duration,
      mode: match.mode,
      earnedMissions: earned,
      profile: profileView(profile),
    });
    if (socket) {
      socket.data.matchId = null;
      socket.leave(match.room);
    }
  }
  persistProfiles();
  setTimeout(() => matches.delete(match.id), 30_000);
}

function handleMove(socket, payload) {
  const match = matches.get(socket.data.matchId);
  const player = match?.players.get(socket.data.playerId);
  if (!match || match.finished || !player || !player.alive || !payload ||
      !Number.isFinite(payload.x) || !Number.isFinite(payload.z) || !Number.isFinite(payload.yaw)) return;
  const now = Date.now();
  const elapsed = Math.max(0.05, Math.min(0.35, (now - player.lastMove) / 1000));
  const distance = Math.hypot(payload.x - player.x, payload.z - player.z);
  const vehicle = player.vehicleIndex === null ? null : match.vehicles[player.vehicleIndex];
  if ((player.vehicleIndex !== null && vehicle?.driverId !== player.id) ||
      distance > (vehicle ? 18 : MOVE_SPEED) * elapsed + 0.75 ||
      Math.abs(payload.x) > ARENA_LIMIT || Math.abs(payload.z) > ARENA_LIMIT ||
      isBlocked(payload.x, payload.z)) {
    socket.emit("player:correction", {
      x: player.x,
      z: player.z,
      yaw: player.yaw,
      vehicleIndex: player.vehicleIndex,
    });
    return;
  }
  player.x = payload.x;
  player.z = payload.z;
  player.yaw = payload.yaw;
  player.lastMove = now;
  if (vehicle) {
    vehicle.x = player.x;
    vehicle.z = player.z;
    vehicle.yaw = player.yaw;
    socket.to(match.room).emit("vehicle:moved", publicVehicle(vehicle));
  }
  socket.to(match.room).emit("player:moved", {
    id: player.id,
    x: player.x,
    z: player.z,
    yaw: player.yaw,
    alive: player.alive,
    health: player.health,
    vehicleIndex: player.vehicleIndex,
  });
}

function handleShot(socket, payload) {
  const match = matches.get(socket.data.matchId);
  const shooter = match?.players.get(socket.data.playerId);
  const direction = payload?.direction;
  if (!match || match.finished || !shooter || !shooter.alive || !direction ||
      !Number.isFinite(direction.x) || !Number.isFinite(direction.y) || !Number.isFinite(direction.z)) return;
  const weapon = WEAPONS.find((entry) => entry.id === shooter.weaponId) || WEAPONS[11];
  const now = Date.now();
  if (now - shooter.lastShot < weapon.fireMs || shooter.ammo <= 0 || shooter.reloading) return;
  const length = Math.hypot(direction.x, direction.y, direction.z);
  if (length < 0.8 || length > 1.2) return;
  shooter.lastShot = now;
  shooter.ammo -= 1;
  const aim = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
  io.to(match.room).emit("player:fired", { playerId: shooter.id, direction: aim });
  const origin = { x: shooter.x, y: 1.48, z: shooter.z };
  let target = null;
  let closest = weapon.range;

  for (const other of match.players.values()) {
    if (!other.alive || other.id === shooter.id || other.teamId === shooter.teamId) continue;
    const relative = { x: other.x - origin.x, y: -0.28, z: other.z - origin.z };
    const along = relative.x * aim.x + relative.y * aim.y + relative.z * aim.z;
    if (along < 0 || along > closest) continue;
    const miss = Math.hypot(
      relative.x - aim.x * along,
      relative.y - aim.y * along,
      relative.z - aim.z * along,
    );
    if (miss <= 0.78) {
      closest = along;
      target = other;
    }
  }

  socket.emit("player:shot", { ammo: shooter.ammo, reserve: shooter.reserve, hit: Boolean(target) });
  if (!target || shotBlocked(origin, aim, closest)) return;
  const absorbed = Math.min(target.armor, weapon.damage * 0.72);
  target.armor -= absorbed;
  target.health = Math.max(0, target.health - (weapon.damage - absorbed));
  socketFor(target.id)?.emit("player:damaged", {
    health: target.health,
    armor: target.armor,
    attacker: shooter.name,
  });
  io.to(match.room).emit("player:hit", {
    playerId: target.id,
    health: target.health,
    armor: target.armor,
    shooterId: shooter.id,
  });
  if (target.health <= 0) eliminatePlayer(match, target, shooter);
}

function joinQueue(socket, request = {}) {
  const playerId = socket.data.playerId;
  const code = playerParty.get(playerId);
  if (request.mode !== "ranked") {
    socket.emit("queue:error", { message: "Normal mode is solo missions. Choose Ranked to join online matchmaking." });
    return;
  }
  const mode = "ranked";
  let members = [playerId];
  let groupId = `player:${playerId}`;

  if (code) {
    const party = parties.get(code);
    if (!party || party.owner !== playerId) {
      socket.emit("queue:error", { message: "Only the squad leader can start matchmaking." });
      return;
    }
    members = onlinePartyMembers(party);
    if (members.length !== party.members.size) {
      socket.emit("queue:error", { message: "All squad members must be online before deploying." });
      return;
    }
    groupId = `party:${code}`;
    party.queued = true;
  }
  if (queue.some((group) => group.members.includes(playerId))) return;
  queue.push({ id: groupId, members, mode });
  members.forEach((id) => socketFor(id)?.emit("queue:state", {
    queued: true,
    message: "SEARCHING FOR AN OPPOSING SQUAD...",
  }));
  tryStartMatch(mode);
}

function setupSocket(socket) {
  const profile = profiles.get(socket.data.playerId);
  if (!profile) {
    socket.disconnect(true);
    return;
  }
  connectedPlayers.set(profile.id, socket.id);
  socket.emit("profile:state", profileView(profile));

  const partyCode = playerParty.get(profile.id);
  if (partyCode && parties.has(partyCode)) emitParty(parties.get(partyCode));

  socket.on("profile:name", (payload) => {
    const nextName = cleanName(payload?.name);
    if (nextName.length < 2) {
      socket.emit("queue:error", { message: "Calls signs must be at least 2 characters." });
      return;
    }
    profile.name = nextName;
    persistProfiles();
    socket.emit("profile:state", profileView(profile));
    const code = playerParty.get(profile.id);
    if (code && parties.has(code)) emitParty(parties.get(code));
  });
  socket.on("profile:weapon", (payload) => {
    if (socket.data.matchId) return;
    const weapon = WEAPONS.find((entry) => entry.id === payload?.weaponId);
    if (!weapon) return;
    profile.weaponId = weapon.id;
    persistProfiles();
    socket.emit("profile:state", profileView(profile));
  });
  socket.on("profile:gender", (payload) => {
    if (socket.data.matchId) return;
    if (payload?.gender !== "male" && payload?.gender !== "female") return;
    profile.gender = payload.gender;
    persistProfiles();
    socket.emit("profile:state", profileView(profile));
    const code = playerParty.get(profile.id);
    if (code && parties.has(code)) emitParty(parties.get(code));
  });
  socket.on("solo:start", (payload) => {
    if (socket.data.matchId) return;
    const mission = SOLO_MISSIONS.find((entry) => entry.id === payload?.missionId);
    if (!mission) {
      socket.emit("solo:error", { message: "That solo mission does not exist." });
      return;
    }
    socket.data.soloRun = { missionId: mission.id, startedAt: Date.now() };
    socket.data.soloRunReported = false;
  });
  socket.on("solo:finish", (payload) => {
    const run = socket.data.soloRun;
    socket.data.soloRun = null;
    const mission = run && SOLO_MISSIONS.find((entry) => entry.id === run.missionId);
    if (!mission || payload?.missionId !== mission.id ||
        !Number.isInteger(payload.kills) || payload.kills < 0 || payload.kills > 8 ||
        !Number.isInteger(payload.duration) || payload.duration < 1) {
      socket.emit("solo:error", { message: "This mission run could not be verified." });
      return;
    }
    const elapsed = (Date.now() - run.startedAt) / 1000;
    const driveSeconds = Number.isInteger(payload.driveSeconds) ? payload.driveSeconds : 0;
    if (payload.duration > elapsed + 3 || driveSeconds > elapsed + 3) {
      socket.emit("solo:error", { message: "Mission timing could not be verified. Your reward was not saved." });
      return;
    }
    const condition = mission.id === "bot-clear" ? payload.kills >= 8
      : mission.id === "wheels-up" ? payload.kills >= 3 && driveSeconds >= 30
        : mission.id === "last-light" ? payload.kills >= 2 && payload.duration >= 90
          : mission.id === "crack-shot" ? payload.kills >= 5
            : false;
    const firstRun = !socket.data.soloRunReported;
    if (firstRun) {
      socket.data.soloRunReported = true;
      profile.soloGames = (profile.soloGames || 0) + 1;
      profile.soloKills = (profile.soloKills || 0) + payload.kills;
    }
    const earned = condition && !profile.soloMissions[mission.id];
    if (earned) {
      profile.soloMissions[mission.id] = true;
      profile.xp += mission.reward;
    }
    persistProfiles();
    socket.emit("solo:result", { success: condition, earned, profile: profileView(profile) });
  });
  socket.on("profile:vehicle", (payload) => {
    if (socket.data.matchId) return;
    if (!Number.isInteger(payload?.vehicleId) || !VEHICLES.some((vehicle) => vehicle.id === payload.vehicleId)) return;
    profile.vehicleId = payload.vehicleId;
    persistProfiles();
    socket.emit("profile:state", profileView(profile));
  });

  socket.on("squad:create", () => {
    if (socket.data.matchId) return;
    if (queue.some((group) => group.members.includes(profile.id))) {
      socket.emit("squad:error", { message: "Cancel matchmaking before changing squads." });
      return;
    }
    leaveParty(profile.id);
    const code = createPartyCode();
    const party = { code, owner: profile.id, members: new Set([profile.id]), queued: false };
    parties.set(code, party);
    playerParty.set(profile.id, code);
    emitParty(party);
  });

  socket.on("squad:join", (payload) => {
    if (socket.data.matchId) return;
    if (queue.some((group) => group.members.includes(profile.id))) {
      socket.emit("squad:error", { message: "Cancel matchmaking before changing squads." });
      return;
    }
    const code = typeof payload?.code === "string" ? payload.code.toUpperCase().trim() : "";
    const party = parties.get(code);
    if (!party) {
      socket.emit("squad:error", { message: "That squad code was not found." });
      return;
    }
    if (party.members.size >= PARTY_LIMIT) {
      socket.emit("squad:error", { message: "That squad is full." });
      return;
    }
    leaveParty(profile.id);
    party.members.add(profile.id);
    playerParty.set(profile.id, code);
    emitParty(party);
  });

  socket.on("squad:leave", () => {
    if (queue.some((group) => group.members.includes(profile.id))) {
      socket.emit("squad:error", { message: "Cancel matchmaking before leaving your squad." });
      return;
    }
    leaveParty(profile.id);
    socket.emit("squad:state", null);
  });
  socket.on("squad:chat", (payload) => {
    const code = playerParty.get(profile.id);
    const party = code ? parties.get(code) : null;
    const message = cleanName(payload?.message).slice(0, 120);
    if (!party || !message) return;
    for (const id of party.members) {
      socketFor(id)?.emit("squad:message", { name: profile.name, message });
    }
  });
  socket.on("voice:join", () => {
    const code = playerParty.get(profile.id);
    const party = code ? parties.get(code) : null;
    if (!party) {
      socket.emit("voice:error", { message: "Join or create a squad before enabling voice." });
      return;
    }
    const alreadyJoined = socket.data.voiceJoined === true;
    socket.data.voiceJoined = true;
    const peers = [...party.members]
      .filter((id) => id !== profile.id && socketFor(id)?.data.voiceJoined)
      .map((id) => ({ id, name: profiles.get(id)?.name || "Squad operator" }));
    socket.emit("voice:peers", peers);
    if (!alreadyJoined) {
      for (const peer of peers) socketFor(peer.id)?.emit("voice:peer-joined", {
        id: profile.id,
        name: profile.name,
      });
    }
  });
  socket.on("voice:leave", () => leaveVoice(socket));
  socket.on("voice:signal", (payload) => {
    if (!socket.data.voiceJoined || !validId(payload?.to) ||
        !payload.signal || typeof payload.signal !== "object" || Array.isArray(payload.signal)) return;
    const code = playerParty.get(profile.id);
    const party = code ? parties.get(code) : null;
    const recipient = socketFor(payload.to);
    if (!party?.members.has(payload.to) || !recipient?.data.voiceJoined) return;
    let encoded;
    try {
      encoded = JSON.stringify(payload.signal);
    } catch {
      return;
    }
    if (encoded.length > 16_000) return;
    recipient.emit("voice:signal", { from: profile.id, signal: payload.signal });
  });
  socket.on("queue:join", (payload) => {
    if (!socket.data.matchId) joinQueue(socket, payload);
  });
  socket.on("queue:leave", () => {
    const group = queue.find((entry) => entry.members.includes(profile.id));
    if (!group) return;
    removeQueueGroup(group.id);
    if (group.id.startsWith("party:")) {
      const party = parties.get(group.id.slice(6));
      if (party) {
        party.queued = false;
        party.members.forEach((id) => socketFor(id)?.emit("queue:state", {
          queued: false,
          message: "SQUAD QUEUE CANCELLED",
        }));
      }
    } else {
      socket.emit("queue:state", { queued: false, message: "QUEUE CANCELLED" });
    }
  });

  socket.on("player:move", (payload) => handleMove(socket, payload));
  socket.on("player:shoot", (payload) => handleShot(socket, payload));
  socket.on("vehicle:enter", () => {
    const match = matches.get(socket.data.matchId);
    const player = match?.players.get(profile.id);
    if (!match || !player?.alive || player.vehicleIndex !== null) return;
    const vehicle = match.vehicles
      .filter((entry) => entry.driverId === null)
      .sort((a, b) =>
        Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z)
      )[0];
    if (!vehicle || Math.hypot(vehicle.x - player.x, vehicle.z - player.z) > 5) {
      socket.emit("vehicle:error", { message: "Move closer to an unoccupied vehicle." });
      return;
    }
    vehicle.driverId = player.id;
    vehicle.skinId = profile.vehicleId;
    player.vehicleIndex = vehicle.id;
    player.x = vehicle.x;
    player.z = vehicle.z;
    player.yaw = vehicle.yaw;
    player.lastMove = Date.now();
    io.to(match.room).emit("vehicle:state", publicVehicle(vehicle));
    socket.emit("vehicle:entered", { vehicle: publicVehicle(vehicle) });
  });
  socket.on("vehicle:exit", () => {
    const match = matches.get(socket.data.matchId);
    const player = match?.players.get(profile.id);
    const vehicle = player?.vehicleIndex === null ? null : match?.vehicles[player.vehicleIndex];
    if (!match || !player || !vehicle || vehicle.driverId !== player.id) return;
    const exitX = vehicle.x - Math.sin(vehicle.yaw) * 3;
    const exitZ = vehicle.z - Math.cos(vehicle.yaw) * 3;
    if (isBlocked(exitX, exitZ)) {
      socket.emit("vehicle:error", { message: "There is no safe space to exit here." });
      return;
    }
    vehicle.driverId = null;
    player.vehicleIndex = null;
    player.x = exitX;
    player.z = exitZ;
    player.lastMove = Date.now();
    io.to(match.room).emit("vehicle:state", publicVehicle(vehicle));
    socket.emit("vehicle:exited", { x: exitX, z: exitZ, yaw: player.yaw });
  });
  socket.on("match:leave", () => {
    const match = matches.get(socket.data.matchId);
    const player = match?.players.get(profile.id);
    if (match && player) eliminatePlayer(match, player);
    socket.data.matchId = null;
    if (match) socket.leave(match.room);
    socket.emit("match:left");
  });
  socket.on("player:reload", () => {
    const match = matches.get(socket.data.matchId);
    const player = match?.players.get(profile.id);
    const weapon = player && WEAPONS.find((entry) => entry.id === player.weaponId);
    if (!player || !player.alive || !weapon || player.reloading ||
        player.ammo >= weapon.magazine || player.reserve <= 0) return;
    player.reloading = true;
    setTimeout(() => {
      if (!player.alive || match.finished) {
        player.reloading = false;
        return;
      }
      const loaded = Math.min(weapon.magazine - player.ammo, player.reserve);
      player.ammo += loaded;
      player.reserve -= loaded;
      player.reloading = false;
      socket.emit("player:ammo", { ammo: player.ammo, reserve: player.reserve });
    }, weapon.reloadMs);
  });

  socket.on("disconnect", () => {
    leaveVoice(socket);
    if (connectedPlayers.get(profile.id) === socket.id) connectedPlayers.delete(profile.id);
    const group = queue.find((entry) => entry.members.includes(profile.id));
    if (group) {
      removeQueueGroup(group.id);
      if (group.id.startsWith("party:")) {
        const party = parties.get(group.id.slice(6));
        if (party) party.queued = false;
      }
    }
    const code = playerParty.get(profile.id);
    if (code && parties.has(code)) emitParty(parties.get(code));
    const match = matches.get(socket.data.matchId);
    const player = match?.players.get(profile.id);
    if (player) eliminatePlayer(match, player);
  });
}

loadProfiles();
const allowedClientOrigins = new Set(
  (process.env.WARFRONT_ALLOWED_ORIGINS || "https://localhost,capacitor://localhost")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedClientOrigins.has(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Profile-Id");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  if (req.method === "OPTIONS") {
    res.sendStatus(origin && allowedClientOrigins.has(origin) ? 204 : 403);
    return;
  }
  next();
});
app.use(express.json({ limit: "8kb" }));
app.post("/api/signup", authRateLimit, async (req, res) => {
  const username = cleanUsername(req.body?.username);
  const callsign = cleanName(req.body?.callsign);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!username || callsign.length < 2 || password.length < 8 || password.length > 128) {
    res.status(400).json({
      error: "Use a 3–18 character username, a 2–18 character callsign, and a password of at least 8 characters.",
    });
    return;
  }
  const usernameKey = username.toLowerCase();
  if ([...profiles.values()].some((profile) => profile.usernameKey === usernameKey)) {
    res.status(409).json({ error: "That username is already registered." });
    return;
  }
  try {
    const passwordSalt = crypto.randomBytes(16).toString("hex");
    const passwordHash = (await scrypt(password, passwordSalt, 64)).toString("hex");
    if ([...profiles.values()].some((profile) => profile.usernameKey === usernameKey)) {
      res.status(409).json({ error: "That username is already registered." });
      return;
    }
    const profile = createAccountProfile(username, callsign, passwordSalt, passwordHash);
    profiles.set(profile.id, profile);
    const token = issueSession(profile);
    persistProfiles();
    res.status(201).json({ id: profile.id, token, profile: profileView(profile) });
  } catch (error) {
    console.error("WARFRONT account creation failed.", error);
    res.status(500).json({ error: "Account creation failed. Please try again." });
  }
});
app.post("/api/login", authRateLimit, async (req, res) => {
  const username = cleanUsername(req.body?.username);
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!username || password.length < 1 || password.length > 128) {
    res.status(401).json({ error: "Invalid username or password." });
    return;
  }
  try {
    const profile = [...profiles.values()].find((entry) => entry.usernameKey === username.toLowerCase());
    const salt = profile?.passwordSalt || "warfront-no-account";
    const actual = await scrypt(password, salt, 64);
    const expected = profile?.passwordHash ? Buffer.from(profile.passwordHash, "hex") : Buffer.alloc(64);
    const matches = expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    if (!profile || !matches) {
      res.status(401).json({ error: "Invalid username or password." });
      return;
    }
    const token = issueSession(profile);
    persistProfiles();
    res.json({ id: profile.id, token, profile: profileView(profile) });
  } catch (error) {
    console.error("WARFRONT account sign-in failed.", error);
    res.status(500).json({ error: "Sign-in failed. Please try again." });
  }
});
app.post("/api/logout", (req, res) => {
  const id = req.body?.id;
  const profile = validId(id) ? profiles.get(id) : null;
  if (!profile || !verifyToken(profile.tokenHash, req.body?.token)) {
    res.status(401).json({ error: "This session has expired. Please sign in again." });
    return;
  }
  profile.tokenHash = null;
  persistProfiles();
  const activeSocket = socketFor(profile.id);
  if (activeSocket) {
    activeSocket.emit("auth:revoked", { message: "Signed out." });
    activeSocket.disconnect(true);
  }
  res.json({ ok: true });
});
app.get("/api/status", (_req, res) => {
  res.json({
    online: connectedPlayers.size,
    queued: queue.reduce((count, group) => count + group.members.length, 0),
    imageGenerationAvailable: Boolean(OPENAI_API_KEY),
  });
});
app.post("/api/generate-art", async (req, res) => {
  const profile = authenticateHttpRequest(req, res);
  if (!profile) return;
  const type = req.body?.assetType;
  if (!GENERATED_ART_TYPES.includes(type)) {
    res.status(400).json({ error: "Choose operator, vehicle, or weapon artwork." });
    return;
  }
  if (!OPENAI_API_KEY) {
    res.status(503).json({ error: "Set OPENAI_API_KEY on the server to enable generation." });
    return;
  }

  const weapon = WEAPONS.find((entry) => entry.id === profile.weaponId);
  const prompt = type === "operator"
    ? OPERATOR_ART_PROMPTS[profile.gender]
    : type === "vehicle"
      ? VEHICLE_ART_PROMPT
      : `First-person view of a tactical operator holding a hyper-realistic ${weapon?.name || "custom tactical firearm"}, weathered matte black polymer and brushed gunmetal steel, intricate mechanical details, realistic scratches and edge wear, tactical holographic sight and flashlight attachment, natural Florida sunlight casting sharp shadows, ray-traced reflections, photorealistic, 8k resolution, cinematic depth of field --ar 16:9${weapon?.category === "shotgun" ? " Game-ready hard-surface 3D model reference of a modern tactical shotgun with separate magazine, bolt, trigger, and sights. Clean PBR UV layout, realistic metallic roughness and edge wear, no floating parts, no baked-in muzzle flash." : ""}`;
  const size = type === "operator" && profile.gender === "female" ? "1008x1792" : "1792x1008";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);

  try {
    const upstream = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OPENAI_IMAGE_MODEL,
        prompt,
        size,
        quality: "high",
        output_format: "png",
        n: 1,
        safety_identifier: crypto.createHash("sha256").update(profile.id).digest("hex"),
      }),
      signal: controller.signal,
    });
    if (!upstream.ok) {
      const status = upstream.status;
      res.status(status === 401 ? 503 : status === 429 ? 429 : 502).json({
        error: status === 401
          ? "The image service key is invalid."
          : status === 429
            ? "The image provider rate limit or account quota was reached."
            : "The image provider could not generate that artwork.",
      });
      return;
    }
    const result = await upstream.json();
    const encodedImage = result.data?.[0]?.b64_json;
    if (typeof encodedImage !== "string") {
      res.status(502).json({ error: "The image provider returned an invalid image." });
      return;
    }
    const image = Buffer.from(encodedImage, "base64");
    if (!image.length || image.length > 20 * 1024 * 1024) {
      res.status(502).json({ error: "The generated image exceeded the supported size." });
      return;
    }
    const previousPath = generatedArtworkPath(profile, type);
    const previousFilename = profile.artwork?.[type] || null;
    const filename = `${type}-${crypto.randomUUID()}.png`;
    const outputPath = path.join(GENERATED_ART_DIR, profile.id, filename);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.writeFileSync(outputPath, image, { flag: "wx", mode: 0o600 });
    profile.artwork[type] = filename;
    try {
      persistProfiles();
    } catch (error) {
      profile.artwork[type] = previousFilename;
      fs.unlinkSync(outputPath);
      throw error;
    }
    if (previousPath && fs.existsSync(previousPath)) fs.unlinkSync(previousPath);
    res.json({ profile: profileView(profile) });
  } catch (error) {
    res.status(error.name === "AbortError" ? 504 : 502).json({
      error: error.name === "AbortError" ? "Image generation timed out." : "Image generation failed.",
    });
  } finally {
    clearTimeout(timeout);
  }
});
app.get("/api/generated-art/:assetType", (req, res) => {
  const profile = authenticateHttpRequest(req, res);
  if (!profile) return;
  const type = req.params.assetType;
  if (!GENERATED_ART_TYPES.includes(type)) return res.sendStatus(404);
  const filePath = generatedArtworkPath(profile, type);
  if (!filePath || !fs.existsSync(filePath)) return res.sendStatus(404);
  res.setHeader("Cache-Control", "private, no-store");
  res.type("png").sendFile(filePath);
});
app.get("/api/leaderboard", (_req, res) => {
  res.json(
    [...profiles.values()]
      .filter((profile) => profile.passwordHash)
      .sort((a, b) => b.rankPoints - a.rankPoints || b.wins - a.wins || a.name.localeCompare(b.name))
      .slice(0, 10)
      .map(profileView),
  );
});
app.get("/", (_req, res) => res.sendFile(path.join(ROOT, "index.html")));
app.get("/style.css", (_req, res) => res.sendFile(path.join(ROOT, "style.css")));
app.get("/game.js", (_req, res) => res.sendFile(path.join(ROOT, "game.js")));
app.get("/app-config.js", (_req, res) => res.sendFile(path.join(ROOT, "app-config.js")));
app.get("/manifest.webmanifest", (_req, res) => res.sendFile(path.join(ROOT, "manifest.webmanifest")));
app.get("/app-icon.svg", (_req, res) => res.sendFile(path.join(ROOT, "app-icon.svg")));
app.get("/service-worker.js", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(ROOT, "service-worker.js"));
});
app.use("/img", express.static(path.join(ROOT, "img"), { fallthrough: false }));
app.use("/iut", express.static(path.join(ROOT, "iut"), { fallthrough: false }));
app.use((_req, res) => res.sendStatus(404));

io.use((socket, next) => {
  const auth = socket.handshake.auth || {};
  const profile = validId(auth.id) ? profiles.get(auth.id) : null;
  if (!profile?.passwordHash || !verifyToken(profile.tokenHash, auth.token)) {
    next(new Error("AUTH_REQUIRED"));
    return;
  }
  socket.data.playerId = profile.id;
  next();
});
io.on("connection", setupSocket);
setInterval(() => {
  for (const match of matches.values()) {
    if (!match.finished) emitMatchState(match);
  }
}, 100);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`WARFRONT server listening on http://localhost:${PORT}`);
});
