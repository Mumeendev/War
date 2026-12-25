import * as THREE from "three";

const canvas = document.querySelector("#world");
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9b9b79);
scene.fog = new THREE.FogExp2(0x9b9b79, 0.0085);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 260);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const clock = new THREE.Clock();
const up = new THREE.Vector3(0, 1, 0);
const ARENA = 92;
const MAGAZINE = 30;

class VideoGameCharacter {
  constructor() {
    this.name = "Cipher";
    this.role = "Code Warrior";
    this.level = 1;
    this.hp = 100;
    this.maxHp = 100;
    this.mp = 50;
    this.maxMp = 50;
    this.attack = 18;
    this.defense = 12;
    this.speed = 15;
    this.skills = ["Binary Slash", "Matrix Shield", "Code Overload"];
    this.sprite = "img/Screenshot%202026-12-24%20143649.png";
    this.color = "#00ffaa";
  }

  takeDamage(amount) {
    const damage = Math.max(0, amount - this.defense);
    this.hp = Math.max(0, this.hp - damage);
    return damage;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  isAlive() {
    return this.hp > 0;
  }

  levelUp() {
    this.level += 1;
    this.maxHp += 20;
    this.hp = this.maxHp;
    this.maxMp += 10;
    this.mp = this.maxMp;
    this.attack += 5;
    this.defense += 3;
    this.speed += 2;
  }
}

const cipher = new VideoGameCharacter();
const keys = new Set();
const colliders = [];
const remotePlayers = new Map();
const vehicleModels = new Map();
const vehiclePhotos = new Map();
const bullets = [];
const effects = [];
const profileStorageKey = "warfront.operator";
const GENERATED_ART_TYPES = ["operator", "vehicle", "weapon"];
const generatedArtworkUrls = new Map();
const serverBase = window.WARFRONT_SERVER_URL || window.location.origin;
const apiUrl = (path) => new URL(path, serverBase).href;
const savedProfile = readSavedProfile();
const socket = window.io(serverBase, {
  auth: savedProfile,
  autoConnect: false,
  reconnection: true,
  reconnectionAttempts: 12,
});

let player;
let started = false;
let paused = false;
let gameEnded = false;
let mouseLocked = false;
let triggerHeld = false;
let soundOn = true;
let ammo = MAGAZINE;
let reserve = 120;
let health = cipher.hp;
let armor = 100;
let kills = 0;
let matchSeconds = 0;
let shootCooldown = 0;
let reloadTimer = 0;
let toastTimer = 0;
let movementTimer = 0;
let onlineTimer = 0;
let audioContext;
let cameraYaw = 0;
let cameraPitch = 0.18;
let profile = null;
let weaponInfo = null;
let imageGenerationAvailable = false;
let authMode = "login";
let accountPending = false;
let activeVehicle = null;
let vehicleSpeed = 0;
let touchMoveX = 0;
let touchMoveY = 0;
let soloMode = false;
let soloMission = null;
let soloBots = [];
let soloRunTime = 0;
let soloDriveTime = 0;
let soloBotFireTime = 0;
let soloHudText = "";
let transportPlane = null;
let dropParachute = null;
let dropSequence = null;
let voiceStream = null;
let voiceEnabled = false;
const voiceConnections = new Map();
const voiceAudio = new Map();
let squad = null;
let selfId = null;
let selectedMode = "normal";
let teammateIds = new Set();
let matchReady = false;

const ui = {
  start: document.querySelector("#start-screen"),
  pause: document.querySelector("#pause-screen"),
  result: document.querySelector("#result-screen"),
  crosshair: document.querySelector("#crosshair"),
  hit: document.querySelector("#hit-marker"),
  alive: document.querySelector("#alive"),
  kills: document.querySelector("#kills"),
  ammo: document.querySelector("#ammo"),
  reserve: document.querySelector("#reserve-ammo"),
  healthBar: document.querySelector("#health-bar"),
  healthValue: document.querySelector("#health-value"),
  armorBar: document.querySelector("#armor-bar"),
  armorValue: document.querySelector("#armor-value"),
  time: document.querySelector("#match-time"),
  heading: document.querySelector("#heading"),
  toast: document.querySelector("#toast"),
  damage: document.querySelector("#damage-flash"),
  callsign: document.querySelector("#callsign"),
  saveName: document.querySelector("#save-name"),
  online: document.querySelector("#online-count"),
  squadMembers: document.querySelector("#squad-members"),
  squadMessages: document.querySelector("#squad-messages"),
  missionList: document.querySelector("#mission-list"),
  leaderboard: document.querySelector("#leaderboard-list"),
  rankName: document.querySelector("#rank-name"),
  accountScreen: document.querySelector("#account-screen"),
  authMessage: document.querySelector("#auth-message"),
  mobileControls: document.querySelector("#mobile-controls"),
  dropBanner: document.querySelector("#drop-banner"),
  dropTitle: document.querySelector("#drop-title"),
  dropCopy: document.querySelector("#drop-copy"),
  voiceStatus: document.querySelector("#squad-voice-status"),
};

const mat = (color, roughness = 0.88, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

const materials = {
  sand: mat(0x777655),
  ground: mat(0x656a4d),
  concrete: mat(0x74776a),
  concreteDark: mat(0x424b43),
  rust: mat(0x805a3c),
  rustLight: mat(0xa07148),
  wood: mat(0x554b39),
  foliage: [mat(0x465b3f), mat(0x536447), mat(0x68734d)],
  trunk: mat(0x594c37),
  rock: mat(0x686b5e),
  playerCloth: mat(0x364638),
  playerDark: mat(0x252d27),
  skin: mat(0xb38d69),
};

function box(parent, size, position, material, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function cylinder(parent, radiusTop, radiusBottom, height, position, material, segments = 8) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createDirtTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = Math.random() * 34 - 17;
    pixels.data[i] = 128 + grain;
    pixels.data[i + 1] = 119 + grain;
    pixels.data[i + 2] = 91 + grain * 0.7;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(24, 24);
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return texture;
}

function addFuelDrum(x, z, color = 0x765842) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const drumMaterial = mat(color, 0.68, 0.17);
  cylinder(group, 0.55, 0.55, 1.25, [0, 0.63, 0], drumMaterial, 12);
  for (const y of [0.27, 0.93]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 5, 12), materials.concreteDark);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    group.add(hoop);
  }
  cylinder(group, 0.52, 0.52, 0.08, [0, 1.27, 0], materials.rustLight, 12);
  scene.add(group);
  colliders.push({ x, z, halfX: 0.7, halfZ: 0.7 });
}

function addSandbagLine(x, z, count = 5, rotation = 0) {
  const wall = new THREE.Group();
  wall.position.set(x, 0, z);
  wall.rotation.y = rotation;
  const bagMaterial = mat(0x77765c);
  for (let i = 0; i < count; i += 1) {
    const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 0.54, 3, 6), bagMaterial);
    bag.rotation.z = Math.PI / 2;
    bag.position.set((i - (count - 1) / 2) * 0.58, 0.27, 0);
    bag.castShadow = true;
    bag.receiveShadow = true;
    wall.add(bag);
  }
  for (let i = 0; i < count - 1; i += 1) {
    const bag = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.52, 3, 6), mat(0x6c7055));
    bag.rotation.z = Math.PI / 2;
    bag.position.set((i - (count - 2) / 2) * 0.58, 0.69, 0.03);
    bag.castShadow = true;
    wall.add(bag);
  }
  scene.add(wall);
  colliders.push({ x, z, halfX: rotation === 0 ? count * 0.31 : 0.85, halfZ: rotation === 0 ? 0.6 : count * 0.31 });
}

function addWreckedTruck(x, z) {
  const truck = new THREE.Group();
  truck.position.set(x, 0, z);
  const body = mat(0x4b5144, 0.82, 0.15);
  const rust = mat(0x694c38, 0.8, 0.12);
  box(truck, [5.3, 0.8, 2.5], [0, 1.18, 0], body);
  box(truck, [2.2, 1.45, 2.25], [-1.25, 2.15, -0.05], rust);
  const glass = new THREE.MeshStandardMaterial({ color: 0x293735, roughness: 0.28, metalness: 0.32 });
  const windshield = box(truck, [1.5, 0.64, 0.11], [-1.25, 2.42, 1.09], glass, false);
  windshield.rotation.x = -0.22;
  box(truck, [1.5, 0.64, 0.11], [-1.25, 2.42, -1.09], glass, false).rotation.x = 0.22;
  box(truck, [2.5, 0.28, 2.45], [2, 1.7, 0], rust);
  for (const wheelX of [-1.7, 1.75]) {
    for (const wheelZ of [-1.2, 1.2]) {
      const wheel = cylinder(truck, 0.48, 0.48, 0.3, [wheelX, 0.55, wheelZ], materials.concreteDark, 12);
      wheel.rotation.z = Math.PI / 2;
      cylinder(truck, 0.22, 0.22, 0.32, [wheelX, 0.55, wheelZ * 1.03], materials.rustLight, 10).rotation.z = Math.PI / 2;
    }
  }
  box(truck, [0.32, 0.16, 0.34], [-2.76, 1.48, 0.78], materials.rustLight, false);
  box(truck, [0.32, 0.16, 0.34], [-2.76, 1.48, -0.78], materials.rustLight, false);
  truck.rotation.y = -0.17;
  scene.add(truck);
  colliders.push({ x, z, halfX: 3.2, halfZ: 1.7 });
}

function addTerrain() {
  const segments = 90;
  const geometry = new THREE.PlaneGeometry(ARENA * 2.4, ARENA * 2.4, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];
  const colorA = new THREE.Color(0x797558);
  const colorB = new THREE.Color(0x596349);
  const colorC = new THREE.Color(0x807757);
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const broad = Math.sin(x * 0.037 + z * 0.014) * 1.1 + Math.cos(z * 0.045 - x * 0.02) * 0.8;
    const fine = Math.sin(x * 0.19) * Math.cos(z * 0.17) * 0.19;
    positions.setY(i, broad + fine);
    const blend = THREE.MathUtils.clamp((Math.sin(x * 0.08 + z * 0.03) + 1) * 0.5, 0, 1);
    const color = colorA.clone().lerp(colorB, blend * 0.7).lerp(colorC, Math.max(0, Math.sin(z * 0.04) * 0.13));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: createDirtTexture(), roughness: 1 });
  const terrain = new THREE.Mesh(geometry, terrainMat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  const groundGrid = new THREE.GridHelper(ARENA * 2, 42, 0x676e51, 0x676e51);
  groundGrid.position.y = -0.5;
  groundGrid.material.transparent = true;
  groundGrid.material.opacity = 0.035;
  scene.add(groundGrid);
}

function addBuilding(x, z, width, depth, height, color = materials.concrete) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  const body = box(group, [width, height, depth], [0, height / 2, 0], color);
  body.userData.solid = true;
  box(group, [width + 0.6, 0.38, depth + 0.6], [0, height + 0.12, 0], materials.concreteDark);
  box(group, [width * 0.64, height * 0.44, 0.18], [0, height * 0.48, depth / 2 + 0.1], materials.concreteDark, false);
  box(group, [width * 0.38, height * 0.36, 0.22], [0, height * 0.47, depth / 2 + 0.22], materials.wood, false);
  for (let i = 0; i < 3; i += 1) {
    box(group, [0.12, 0.12, 0.2], [-width * 0.35 + i * width * 0.35, height * 0.78, depth / 2 + 0.12], materials.rustLight, false);
  }
  scene.add(group);
  colliders.push({ x, z, halfX: width * 0.53, halfZ: depth * 0.53 });
  return group;
}

function addContainer(x, z, color = materials.rust) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  box(group, [10, 3, 3.1], [0, 1.5, 0], color);
  for (let i = -4; i <= 4; i += 1) {
    box(group, [0.09, 2.7, 0.08], [i, 1.5, 1.58], materials.rustLight, false);
    box(group, [0.09, 2.7, 0.08], [i, 1.5, -1.58], materials.rustLight, false);
  }
  box(group, [10.15, 0.12, 3.2], [0, 3.03, 0], materials.concreteDark, false);
  scene.add(group);
  colliders.push({ x, z, halfX: 5.15, halfZ: 1.8 });
}

function addTree(x, z, scale = 1) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  cylinder(tree, 0.18, 0.34, 2.4, [0, 1.2, 0], materials.trunk);
  const leaves = materials.foliage[Math.floor(Math.random() * materials.foliage.length)];
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 1), leaves);
  crown.position.set(0, 3, 0);
  crown.scale.set(1, 1.15, 0.92);
  crown.castShadow = true;
  tree.add(crown);
  const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 0), leaves);
  crown2.position.set(0.65, 3.65, 0.15);
  crown2.castShadow = true;
  tree.add(crown2);
  scene.add(tree);
  colliders.push({ x, z, halfX: 0.75 * scale, halfZ: 0.75 * scale });
}

function addRock(x, z, scale = 1) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), materials.rock);
  rock.position.set(x, 0.45 * scale, z);
  rock.scale.set(1.3 * scale, 0.65 * scale, 0.9 * scale);
  rock.rotation.y = Math.random() * 3;
  rock.castShadow = true;
  rock.receiveShadow = true;
  scene.add(rock);
  colliders.push({ x, z, halfX: 1.1 * scale, halfZ: 0.8 * scale });
}

function addLightPole(x, z) {
  cylinder(scene, 0.09, 0.15, 8, [x, 4, z], materials.concreteDark, 7);
  const lamp = box(scene, [1.5, 0.18, 0.35], [x, 8, z], materials.concreteDark);
  lamp.rotation.z = -0.08;
  const light = new THREE.PointLight(0xd3bc83, 0.55, 13, 2);
  light.position.set(x, 7.6, z);
  scene.add(light);
}

function addEnvironment() {
  addTerrain();
  const hemi = new THREE.HemisphereLight(0xe6d8b6, 0x394233, 2.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd39a, 3.1);
  sun.position.set(-45, 62, 33);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -105;
  sun.shadow.camera.right = 105;
  sun.shadow.camera.top = 105;
  sun.shadow.camera.bottom = -105;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const horizon = new THREE.Mesh(
    new THREE.CylinderGeometry(ARENA * 1.75, ARENA * 1.75, 20, 64, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x77765c, side: THREE.BackSide, roughness: 1 })
  );
  horizon.position.y = 8;
  scene.add(horizon);

  addBuilding(-26, -18, 15, 12, 6);
  addBuilding(27, 17, 18, 13, 7, mat(0x6b6c5e));
  addBuilding(-37, 32, 10, 10, 4.5, mat(0x666a5b));
  addBuilding(40, -30, 13, 10, 5, mat(0x6b6857));
  addContainer(-12, 14, mat(0x74573d));
  addContainer(12, -16, mat(0x53645a));
  addContainer(37, 1, mat(0x786046));
  addContainer(-42, -4, mat(0x5a6452));
  addWreckedTruck(5, -35);
  addFuelDrum(-7, 27, 0x765842);
  addFuelDrum(8, -31, 0x62654d);
  addFuelDrum(44, -5, 0x775b42);
  addSandbagLine(0, 23, 6, 0);
  addSandbagLine(-8, -24, 5, Math.PI / 2);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(18, 170), mat(0x55584a));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.015, 0);
  road.receiveShadow = true;
  scene.add(road);
  for (let z = -80; z <= 80; z += 12) {
    box(scene, [0.18, 0.025, 5], [0, 0.04, z], mat(0xb59b69), false);
  }

  const treeSpots = [
    [-53,-52],[-62,-31],[-55,8],[-60,47],[-48,58],[-20,49],[2,50],[20,53],[55,48],[61,25],
    [57,-11],[58,-51],[25,-54],[1,-53],[-22,-53],[-60,0],[51,1],[-48,25],[47,-42],[-1,66],
  ];
  treeSpots.forEach(([x,z], i) => addTree(x, z, 0.8 + (i % 4) * 0.11));
  const rockSpots = [[-14,-38],[20,38],[47,35],[-48,-40],[4,35],[-53,18],[48,-17],[4,-42]];
  rockSpots.forEach(([x,z], i) => addRock(x, z, 0.8 + (i % 3) * 0.25));
  [[-19,3],[18,29],[34,-45],[-45,-22]].forEach(([x,z]) => addLightPole(x,z));

  const boundary = new THREE.Mesh(
    new THREE.RingGeometry(ARENA - 2, ARENA, 96),
    new THREE.MeshBasicMaterial({ color: 0xe4a342, transparent: true, opacity: 0.13, side: THREE.DoubleSide })
  );
  boundary.rotation.x = -Math.PI / 2;
  boundary.position.y = 0.18;
  scene.add(boundary);
}

const operatorLooks = [
  { cloth: 0x263a40, armor: 0x202b33, skin: 0xc29270, accent: 0x35b9c6 },
  { cloth: 0x53634c, armor: 0x343e32, skin: 0xa9785d, accent: 0xd09447 },
  { cloth: 0x665c50, armor: 0x35332f, skin: 0xd1a681, accent: 0x9f633d },
  { cloth: 0x41485e, armor: 0x292f3d, skin: 0x805a45, accent: 0x6a9bd2 },
  { cloth: 0x56443f, armor: 0x302a28, skin: 0xb7876c, accent: 0xc66a4d },
  { cloth: 0x455a59, armor: 0x293536, skin: 0x98715b, accent: 0x65b69f },
  { cloth: 0x6b694d, armor: 0x3b3c31, skin: 0xc2956f, accent: 0xc2ae69 },
  { cloth: 0x4b414f, armor: 0x302b35, skin: 0x9b6a50, accent: 0xa879c2 },
  { cloth: 0x3d4e66, armor: 0x283547, skin: 0xd2a27d, accent: 0x73a8df },
  { cloth: 0x5a4f3d, armor: 0x37332c, skin: 0x885c47, accent: 0xb7a161 },
  { cloth: 0x3d5748, armor: 0x29392f, skin: 0xb57f62, accent: 0x81b984 },
  { cloth: 0x5b4354, armor: 0x392c38, skin: 0xcf9a7b, accent: 0xda83aa },
];

function createRifle(parent, style, weaponId = "kalashnikov") {
  const weapon = new THREE.Group();
  const spec = profile?.weapons?.find((entry) => entry.id === weaponId);
  const accentColor = spec ? Number.parseInt(spec.color.slice(1), 16) : 0xf6c978;
  const metal = mat(0x292d2c, 0.68, 0.72);
  const polymer = mat(style % 2 === 0 ? 0x202321 : 0x292b28, 0.84, 0.08);
  const detail = mat(0x777c76, 0.42, 0.58);
  const opticGlass = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.22,
    metalness: 0.48,
    roughness: 0.22,
  });
  const barrelLength = spec?.category === "sniper" || spec?.category === "harpoon" ? 0.94
    : spec?.category === "pistol" ? 0.42
      : spec?.category === "shotgun" || spec?.category === "heavy" ? 0.58
        : 0.68;
  box(weapon, [0.14, 0.16, 0.42], [0, 0, 0.48], metal);
  box(weapon, [0.115, 0.12, 0.38], [0, 0.01, 0.82], polymer);
  box(weapon, [0.12, 0.1, 0.32], [0, -0.025, 0.15], polymer);
  const magazine = box(weapon, [0.1, 0.26, 0.16], [0, -0.17, 0.49], metal);
  magazine.name = "weapon-magazine";
  magazine.rotation.x = -0.12;
  box(weapon, [0.12, 0.22, 0.11], [0, -0.17, 0.87], metal);
  box(weapon, [0.07, 0.3, 0.09], [0, -0.16, 0.15], detail);
  cylinder(weapon, 0.035, 0.035, barrelLength, [0, 0.01, 0.91 + barrelLength / 2], metal, 9).rotation.x = Math.PI / 2;
  cylinder(weapon, 0.055, 0.055, 0.1, [0, 0.01, 0.91 + barrelLength], detail, 9).rotation.x = Math.PI / 2;
  box(weapon, [0.22, 0.055, 0.45], [0, 0.1, 0.88], detail);
  box(weapon, [0.11, 0.13, 0.14], [0, 0.18, 0.53], metal);
  box(weapon, [0.17, 0.075, 0.12], [0, 0.25, 0.53], polymer);
  box(weapon, [0.045, 0.15, 0.045], [0, 0.2, 0.21], detail);
  box(weapon, [0.12, 0.1, 0.17], [0, 0.17, 0.21], metal);
  box(weapon, [0.14, 0.025, 0.25], [0, 0.13, 0.72], metal);
  box(weapon, [0.11, 0.12, 0.1], [0, 0.23, 0.63], metal);
  box(weapon, [0.065, 0.07, 0.018], [0, 0.235, 0.684], opticGlass, false);
  cylinder(weapon, 0.045, 0.045, 0.2, [0.15, 0.04, 0.72], polymer, 10).rotation.x = Math.PI / 2;
  cylinder(weapon, 0.052, 0.052, 0.025, [0.15, 0.04, 0.82], detail, 10).rotation.x = Math.PI / 2;
  for (const [x, y, z, length] of [[-0.055, 0.11, 0.75, 0.1], [0.06, -0.07, 0.5, 0.08], [-0.04, 0.02, 0.3, 0.06]]) {
    box(weapon, [0.008, 0.008, length], [x, y, z], detail, false);
  }
  if (spec?.category === "sniper") {
    cylinder(weapon, 0.09, 0.09, 0.34, [0, 0.21, 0.82], metal, 8);
  } else if (spec?.category === "shotgun") {
    cylinder(weapon, 0.026, 0.026, barrelLength, [0.09, 0.035, 0.91 + barrelLength / 2], detail, 8).rotation.x = Math.PI / 2;
    const bolt = box(weapon, [0.16, 0.045, 0.12], [0, 0.085, 0.48], detail);
    bolt.name = "shotgun-bolt";
    const boltHandle = cylinder(weapon, 0.022, 0.022, 0.12, [0.082, 0.065, 0.48], metal, 8);
    boltHandle.name = "shotgun-bolt-handle";
    boltHandle.rotation.z = Math.PI / 2;
    const trigger = box(weapon, [0.018, 0.105, 0.025], [0, -0.13, 0.57], detail);
    trigger.name = "shotgun-trigger";
    const triggerGuard = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.009, 5, 12), metal);
    triggerGuard.position.set(0, -0.13, 0.57);
    triggerGuard.name = "shotgun-trigger-guard";
    weapon.add(triggerGuard);
    const pump = box(weapon, [0.2, 0.13, 0.26], [0, -0.02, 0.9], polymer);
    pump.name = "shotgun-pump";
  } else if (spec?.category === "crossbow") {
    box(weapon, [0.78, 0.08, 0.09], [0, 0.13, 0.56], detail);
  }
  weapon.position.set(0, 1.3, 0.36);
  parent.add(weapon);
  return weapon;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load image asset: ${url}`));
    image.src = url;
  });
}

function cropGalleryCell(image, column, row, columns, rows) {
  const left = Math.floor((column * image.naturalWidth) / columns);
  const top = Math.floor((row * image.naturalHeight) / rows);
  const right = Math.floor(((column + 1) * image.naturalWidth) / columns);
  const bottom = Math.floor(((row + 1) * image.naturalHeight) / rows);
  const width = right - left;
  const height = bottom - top;
  const output = document.createElement("canvas");
  output.width = width;
  output.height = height;
  const context = output.getContext("2d");
  context.drawImage(image, left, top, width, height, 0, 0, width, height);
  const texture = new THREE.CanvasTexture(output);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, aspect: output.width / output.height };
}

async function loadVehiclePhotos() {
  const errors = [];
  try {
    const image = await loadImage("/iut/Screenshot%202026-12-24%20145606.png");
    for (let index = 0; index < 20; index += 1) {
      vehiclePhotos.set(index, cropGalleryCell(image, index % 5, Math.floor(index / 5), 5, 4));
    }
    for (const vehicle of vehicleModels.values()) applyVehiclePhoto(vehicle);
  } catch (error) {
    errors.push(error);
  }
  return errors;
}

function segmentBetween(parent, start, end, radius, material) {
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const direction = to.clone().sub(from);
  const length = direction.length();
  const segment = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, Math.max(0.01, length - radius * 2), 4, 10),
    material,
  );
  segment.position.copy(from).add(to).multiplyScalar(0.5);
  segment.quaternion.setFromUnitVectors(up, direction.normalize());
  segment.castShadow = true;
  segment.receiveShadow = true;
  parent.add(segment);
  return segment;
}

function createCharacter(style = 0, weaponId = "kalashnikov", gender = "male") {
  const group = new THREE.Group();
  const look = operatorLooks[style % operatorLooks.length];
  const isFemale = gender === "female";
  const femaleJackets = [0x17191e, 0x24202a, 0x202629, 0x2c1d20, 0x24262c, 0x1d2928];
  const femaleHair = [0x211b1a, 0x30231f, 0x1b1919, 0x382820, 0x241c1c, 0x302a26];
  const cloth = mat(isFemale ? 0x202126 : look.cloth, isFemale ? 0.62 : 0.86, isFemale ? 0.16 : 0.04);
  const armor = mat(isFemale ? femaleJackets[style % femaleJackets.length] : look.armor, isFemale ? 0.52 : 0.74, isFemale ? 0.22 : 0.08);
  const skin = mat(look.skin, 0.82);
  const trim = mat(isFemale ? 0x8f253d : 0xd4b15f, 0.42, 0.38);
  const hair = mat(isFemale ? femaleHair[style % femaleHair.length] : 0x493429, 0.72, 0.03);
  const boots = mat(isFemale ? 0x343034 : 0x283342, 0.78, 0.04);
  const pants = mat(isFemale ? 0x333039 : 0x43516a, 0.84, 0.03);
  const undershirt = mat(isFemale ? 0x3a282d : 0xe4e0d4, 0.82, 0.02);
  const makeEllipsoid = (position, scale, material, segments = 12) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, segments, 10), material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  cylinder(group, 0.28, 0.39, 0.76, [0, 1.36, 0], cloth, 10);
  cylinder(group, 0.38, 0.48, 0.74, [0, 0.79, -0.12], boots, 10);
  box(group, [0.66, 0.58, 0.34], [0, 1.39, 0.08], armor);
  if (isFemale) {
    box(group, [0.2, 0.34, 0.08], [0, 1.46, 0.275], undershirt, false);
    box(group, [0.2, 0.3, 0.09], [-0.15, 1.47, 0.28], armor, false);
    box(group, [0.2, 0.3, 0.09], [0.15, 1.47, 0.28], armor, false);
    cylinder(group, 0.15, 0.17, 0.09, [0, 1.82, 0.08], trim, 12);
  } else {
    box(group, [0.23, 0.42, 0.06], [0, 1.43, 0.285], undershirt, false);
    box(group, [0.17, 0.43, 0.07], [-0.17, 1.43, 0.28], cloth, false);
    box(group, [0.17, 0.43, 0.07], [0.17, 1.43, 0.28], cloth, false);
  }
  box(group, [0.48, 0.35, 0.08], [0, 1.48, 0.27], trim, false);
  box(group, [0.58, 0.13, 0.38], [0, 1.01, 0.04], boots);
  box(group, [0.12, 0.15, 0.06], [0, 1.01, 0.25], trim, false);
  box(group, [0.17, 0.2, 0.08], [-0.22, 1.2, 0.28], armor);
  box(group, [0.17, 0.2, 0.08], [0.22, 1.2, 0.28], armor);
  box(group, [0.12, 0.28, 0.12], [-0.39, 1.34, 0.08], armor);
  box(group, [0.12, 0.28, 0.12], [0.39, 1.34, 0.08], armor);

  const cape = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.98, 8), cloth);
  cape.position.set(0, 0.79, -0.29);
  cape.rotation.x = -0.08;
  cape.castShadow = true;
  group.add(cape);
  box(group, [0.4, 0.52, 0.24], [0, 1.37, -0.28], armor);

  cylinder(group, 0.12, 0.13, 0.19, [0, 1.82, 0.03], skin, 10);
  makeEllipsoid([0, 2.1, 0.03], [0.235, 0.31, 0.22], skin, 16);
  makeEllipsoid([-0.228, 2.1, 0.02], [0.055, 0.085, 0.07], skin);
  makeEllipsoid([0.228, 2.1, 0.02], [0.055, 0.085, 0.07], skin);
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hair,
  );
  hairCap.position.set(0, 2.19, -0.005);
  hairCap.castShadow = true;
  group.add(hairCap);
  if (isFemale) {
    for (const side of [-1, 1]) {
      makeEllipsoid([side * 0.2, 2.02, 0], [0.075, 0.28, 0.12], hair);
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 14), trim);
      hoop.position.set(side * 0.255, 2.01, 0.035);
      hoop.rotation.y = Math.PI / 2;
      group.add(hoop);
    }
    for (const [x, y] of [[-0.065, 2.075], [0.045, 2.02]]) {
      makeEllipsoid([x, y, 0.244], [0.012, 0.012, 0.008], boots, 6);
    }
  } else {
    makeEllipsoid([0, 2.005, 0.235], [0.13, 0.055, 0.02], boots, 8);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.009, 5, 18), trim);
    chain.position.set(0, 1.76, 0.09);
    chain.rotation.x = Math.PI / 2;
    group.add(chain);
  }
  for (const [x, y, z, angle] of [
    [-0.16, 2.31, 0.01, -0.32],
    [-0.06, 2.37, 0.01, -0.12],
    [0.05, 2.38, 0, 0.1],
    [0.16, 2.32, -0.01, 0.3],
  ]) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.19, 5), hair);
    lock.position.set(x, y, z);
    lock.rotation.z = angle;
    group.add(lock);
  }
  for (const side of [-1, 1]) {
    makeEllipsoid([side * 0.09, 2.15, 0.225], [0.035, 0.026, 0.02], boots, 8);
    makeEllipsoid([side * 0.09, 2.155, 0.242], [0.012, 0.016, 0.01], trim, 8);
    box(group, [0.09, 0.025, 0.025], [side * 0.09, 2.2, 0.224], hair, false);
  }
  makeEllipsoid([0, 2.045, 0.241], [0.035, 0.055, 0.035], skin, 8);
  box(group, [0.08, 0.018, 0.018], [0, 1.99, 0.238], boots, false);

  for (const side of [-1, 1]) {
    const shoulder = makeEllipsoid([side * 0.39, 1.58, 0.04], [0.24, 0.2, 0.25], armor);
    shoulder.rotation.z = side * -0.15;
    segmentBetween(group, [side * 0.43, 1.54, 0.1], [side * 0.48, 1.3, 0.35], 0.12, cloth);
    segmentBetween(group, [side * 0.48, 1.3, 0.35], [side * 0.24, 1.2, 0.62], 0.105, armor);
    makeEllipsoid([side * 0.24, 1.18, 0.62], [0.09, 0.1, 0.09], skin);
    makeEllipsoid([side * 0.2, 0.55, 0.03], [0.17, 0.31, 0.18], pants);
    segmentBetween(group, [side * 0.2, 0.55, 0.03], [side * 0.21, 0.16, 0.05], 0.105, pants);
    box(group, [0.27, 0.16, 0.4], [side * 0.21, 0.09, 0.12], boots);
    box(group, [0.32, 0.12, 0.25], [side * 0.2, 0.58, 0.16], armor);
  }

  const rifle = createRifle(group, style, weaponId);
  rifle.position.set(0, 1.34, 0.47);
  rifle.scale.setScalar(0.92);
  return group;
}

function makePlayer(style = 0, weaponId = profile?.weaponId, gender = profile?.gender || "male") {
  const mesh = createCharacter(style, weaponId, gender);
  mesh.position.set(0, 0, 6);
  scene.add(mesh);
  return { mesh, position: mesh.position, character: cipher, speed: 8.2, radius: 0.7 };
}

function namePlate(name, teammate) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const context = canvas.getContext("2d");
  context.fillStyle = "rgba(12,18,14,0.78)";
  context.fillRect(0, 18, canvas.width, 62);
  context.fillStyle = teammate ? "#a9c98c" : "#e8a257";
  context.fillRect(0, 18, 5, 62);
  context.font = "600 36px monospace";
  context.fillStyle = "#efeee4";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(name.slice(0, 18), canvas.width / 2, 49);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.position.y = 3.08;
  sprite.scale.set(2.6, 0.5, 1);
  return sprite;
}

function makeRemotePlayer(data) {
  const mesh = createCharacter(data.style, data.weaponId, data.gender);
  mesh.position.set(data.x, 0, data.z);
  mesh.rotation.y = data.yaw;
  mesh.add(namePlate(data.name, teammateIds.has(data.id)));
  scene.add(mesh);
  return {
    mesh,
    name: data.name,
    targetX: data.x,
    targetZ: data.z,
    targetYaw: data.yaw,
    alive: data.alive,
    vehicleIndex: data.vehicleIndex ?? null,
  };
}

const VEHICLE_PALETTE = [
  0x68736d, 0x414b42, 0x7b4d39, 0x39485c, 0x687146, 0x7e342d, 0x3e7774, 0x8a7958,
  0x4b4b51, 0x68777c, 0x6a4a3b, 0x434e59, 0x646453, 0x4d6150, 0x777c79, 0x65513e,
  0x526352, 0x72513e, 0x51616b, 0x716e61,
];
const VEHICLE_STARTS = [
  { id: 0, skinId: 0, x: -5, z: -40, yaw: 0, driverId: null },
  { id: 1, skinId: 5, x: -47, z: 5, yaw: Math.PI / 2, driverId: null },
  { id: 2, skinId: 10, x: 45, z: 12, yaw: -Math.PI / 2, driverId: null },
  { id: 3, skinId: 15, x: 5, z: 43, yaw: Math.PI, driverId: null },
];

function clearVehicleVisual(mesh) {
  for (const child of [...mesh.children]) {
    child.traverse((part) => {
      part.geometry?.dispose();
      if (Array.isArray(part.material)) part.material.forEach((material) => material.dispose());
      else part.material?.dispose();
    });
    mesh.remove(child);
  }
}

function applyVehiclePhoto(model) {
  const photo = vehiclePhotos.get(model.skinId % 20);
  if (!photo) return;
  clearVehicleVisual(model.mesh);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x111610, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  shadow.scale.set(1.05, 1.9, 1);
  model.mesh.add(shadow);

  const card = new THREE.Group();
  const vehicleImage = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4 * photo.aspect, 2.4),
    new THREE.MeshBasicMaterial({
      map: photo.texture,
      transparent: false,
      side: THREE.DoubleSide,
      depthWrite: true,
    }),
  );
  vehicleImage.position.set(0, 0.72, 0.02);
  vehicleImage.renderOrder = 2;
  card.add(vehicleImage);
  model.mesh.add(card);
  model.photoBillboard = card;
}

function createVehicleModel(state) {
  const mesh = new THREE.Group();
  const color = VEHICLE_PALETTE[state.skinId % VEHICLE_PALETTE.length];
  const bodyMaterial = mat(color, 0.42, 0.48);
  const darkMaterial = mat(0x202623, 0.73, 0.1);
  const glassMaterial = new THREE.MeshStandardMaterial({
    color: 0x52666a,
    roughness: 0.22,
    metalness: 0.24,
    transparent: true,
    opacity: 0.77,
  });
  box(mesh, [2.2, 0.45, 4.1], [0, 0.75, 0], bodyMaterial);
  box(mesh, [2.02, 0.32, 1.08], [0, 1.08, 1.13], bodyMaterial);
  box(mesh, [1.82, 0.72, 1.78], [0, 1.35, -0.48], bodyMaterial);
  box(mesh, [1.66, 0.52, 1.48], [0, 1.39, -0.48], glassMaterial, false);
  box(mesh, [1.68, 0.18, 0.14], [0, 1.79, -0.48], darkMaterial);
  box(mesh, [2.24, 0.24, 0.26], [0, 0.56, 2.05], darkMaterial);
  box(mesh, [2.24, 0.24, 0.26], [0, 0.56, -2.05], darkMaterial);
  for (const side of [-1, 1]) {
    for (const z of [-1.36, 1.34]) {
      const wheel = cylinder(mesh, 0.43, 0.43, 0.28, [side * 1.1, 0.48, z], darkMaterial, 12);
      wheel.rotation.z = Math.PI / 2;
      const hub = cylinder(mesh, 0.2, 0.2, 0.29, [side * 1.1, 0.48, z], bodyMaterial, 10);
      hub.rotation.z = Math.PI / 2;
    }
    box(mesh, [0.12, 0.28, 0.78], [side * 1.12, 1.06, -0.08], bodyMaterial);
    box(mesh, [0.12, 0.45, 0.12], [side * 1.02, 1.37, 1.58], glassMaterial, false);
  }
  const lights = mat(0xffd18a, 0.28, 0.1);
  box(mesh, [0.38, 0.19, 0.08], [-0.66, 0.93, 2.12], lights, false);
  box(mesh, [0.38, 0.19, 0.08], [0.66, 0.93, 2.12], lights, false);
  mesh.position.set(state.x, 0, state.z);
  mesh.rotation.y = state.yaw;
  scene.add(mesh);
  const model = { id: state.id, mesh, bodyMaterial, skinId: state.skinId, driverId: state.driverId, speed: 0 };
  applyVehiclePhoto(model);
  return model;
}

function setVehicleState(state) {
  let model = vehicleModels.get(state.id);
  if (!model) {
    model = createVehicleModel(state);
    vehicleModels.set(state.id, model);
  }
  if (model.skinId !== state.skinId) {
    model.skinId = state.skinId;
    model.bodyMaterial.color.setHex(VEHICLE_PALETTE[state.skinId % VEHICLE_PALETTE.length]);
    applyVehiclePhoto(model);
  }
  model.mesh.position.set(state.x, 0, state.z);
  model.mesh.rotation.y = state.yaw;
  model.driverId = state.driverId;
  if (activeVehicle?.id === state.id) {
    activeVehicle = model;
    player.position.set(state.x, 0, state.z);
  }
}

function setupVehicles(states = VEHICLE_STARTS) {
  for (const model of vehicleModels.values()) scene.remove(model.mesh);
  vehicleModels.clear();
  activeVehicle = null;
  for (const state of states) setVehicleState(state);
  updateVehicleButton();
}

function createTransportPlane() {
  const plane = new THREE.Group();
  const fuselage = mat(0x747b75, 0.62, 0.34);
  const panel = mat(0x343c37, 0.58, 0.28);
  const glass = mat(0x344b50, 0.24, 0.38);
  box(plane, [1.7, 1.55, 11], [0, 0, 0], fuselage, false);
  box(plane, [14, 0.32, 2.5], [0, -0.05, 0.1], fuselage, false);
  box(plane, [4.7, 0.22, 1.65], [0, 0.08, -4.65], fuselage, false);
  box(plane, [0.26, 1.7, 1.65], [0, 0.74, -4.5], fuselage, false);
  box(plane, [1.25, 0.72, 0.85], [0, 0.62, 2.8], glass, false);
  box(plane, [1.72, 0.1, 0.5], [0, -0.82, -1.3], panel, false);
  const props = [];
  for (const side of [-1, 1]) {
    for (const wing of [-1, 1]) {
      const x = side * (wing === -1 ? 2.55 : 4.75);
      const engine = cylinder(plane, 0.34, 0.4, 1.35, [x, -0.27, 0.35], panel, 10);
      engine.rotation.x = Math.PI / 2;
      const propeller = new THREE.Group();
      box(propeller, [0.12, 1.55, 0.1], [0, 0, 0], panel, false);
      box(propeller, [1.55, 0.12, 0.1], [0, 0, 0], panel, false);
      propeller.position.set(x, -0.27, 1.1);
      plane.add(propeller);
      props.push(propeller);
    }
  }
  plane.position.set(-90, 27, 0);
  plane.rotation.y = Math.PI / 2;
  plane.userData.propellers = props;
  scene.add(plane);
  return plane;
}

function createDropParachute() {
  const canopy = new THREE.Group();
  const fabric = mat(0xc78a43, 0.72);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    fabric,
  );
  dome.scale.y = 0.62;
  dome.position.y = 3.25;
  canopy.add(dome);
  const seam = mat(0x343c32, 0.82);
  const lines = [];
  for (const side of [-1, 1]) {
    for (const forward of [-1, 1]) {
      lines.push(new THREE.Vector3(side * 1.25, 3.15, forward * 0.7));
      lines.push(new THREE.Vector3(side * 0.4, 1.75, forward * 0.12));
    }
  }
  const lineGeometry = new THREE.BufferGeometry().setFromPoints(lines);
  canopy.add(new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial({ color: seam.color })));
  canopy.visible = false;
  return canopy;
}

function updateDropSequence(delta) {
  if (!dropSequence) return;
  dropSequence.elapsed += delta;
  if (!dropSequence.released && dropSequence.elapsed >= dropSequence.releaseAt) {
    dropSequence.released = true;
    dropSequence.airTime = 0;
    player.position.set(transportPlane?.position.x ?? -68, 22, 0);
    player.mesh.rotation.y = Math.PI / 2;
    dropParachute.visible = true;
    ui.dropTitle.textContent = "OPERATOR AWAY";
  }
  if (!dropSequence.released) {
    if (transportPlane) {
      player.position.x = transportPlane.position.x;
      player.position.y = transportPlane.position.y - 4.6;
    }
    ui.dropCopy.textContent = `DROP WINDOW IN ${Math.max(0, Math.ceil(dropSequence.releaseAt - dropSequence.elapsed))}`;
    return;
  }
  dropSequence.airTime += delta;
  player.position.x += 9.5 * delta;
  player.position.y = Math.max(0, player.position.y - 6.5 * delta);
  ui.dropCopy.textContent = `PARACHUTE OPEN // ${Math.max(0, Math.ceil(player.position.y / 6.5))}M TO LANDING`;
  if (player.position.y <= 0) {
    player.position.y = 0;
    player.mesh.rotation.y = Math.PI;
    cameraYaw = 0;
    if (dropParachute) dropParachute.visible = false;
    dropSequence = null;
    ui.dropBanner.classList.add("hidden");
    document.body.classList.remove("drop-active");
    toast("TOUCHDOWN — MISSION ACTIVE");
  }
}

function updateTransportPlane(delta) {
  if (!transportPlane) return;
  transportPlane.position.x += 20 * delta;
  for (const propeller of transportPlane.userData.propellers) propeller.rotation.z += delta * 26;
  if (transportPlane.position.x > 108) {
    scene.remove(transportPlane);
    transportPlane = null;
  }
}

function skipDrop() {
  if (!dropSequence) return;
  if (transportPlane) scene.remove(transportPlane);
  transportPlane = null;
  if (dropParachute) dropParachute.visible = false;
  player.position.set(-36, 0, 0);
  player.mesh.rotation.y = Math.PI;
  cameraYaw = 0;
  dropSequence = null;
  ui.dropBanner.classList.add("hidden");
  document.body.classList.remove("drop-active");
  toast("FAST DROP — DEPLOYED");
}

function nearestVehicle() {
  return [...vehicleModels.values()]
    .filter((vehicle) => vehicle.driverId === null)
    .sort((a, b) =>
      a.mesh.position.distanceTo(player.position) - b.mesh.position.distanceTo(player.position)
    )[0];
}

function updateVehicleButton() {
  const button = document.querySelector("#vehicle-button");
  const vehicle = nearestVehicle();
  const state = activeVehicle ? "exit" : "enter";
  if (button.dataset.state !== state) {
    button.dataset.state = state;
    button.replaceChildren(
      document.createTextNode(state === "exit" ? "EXIT" : "ENTER"),
      document.createElement("br"),
      document.createTextNode("VEHICLE"),
    );
  }
  button.disabled = !activeVehicle && (!vehicle || vehicle.mesh.position.distanceTo(player.position) > 5);
}

function enterVehicle() {
  if (!started || paused || !player) return;
  if (activeVehicle) {
    if (soloMode) {
      const x = activeVehicle.mesh.position.x - Math.sin(activeVehicle.mesh.rotation.y) * 3;
      const z = activeVehicle.mesh.position.z - Math.cos(activeVehicle.mesh.rotation.y) * 3;
      activeVehicle.driverId = null;
      player.position.set(x, 0, z);
      player.mesh.visible = true;
      activeVehicle = null;
      vehicleSpeed = 0;
      updateVehicleButton();
      return;
    }
    socket.emit("vehicle:exit");
    return;
  }
  const vehicle = nearestVehicle();
  if (!vehicle || vehicle.mesh.position.distanceTo(player.position) > 5) {
    toast("MOVE CLOSER TO AN UNOCCUPIED VEHICLE");
    return;
  }
  if (soloMode) {
    vehicle.skinId = profile?.vehicleId || 0;
    vehicle.bodyMaterial.color.setHex(VEHICLE_PALETTE[vehicle.skinId % VEHICLE_PALETTE.length]);
    vehicle.driverId = "solo";
    activeVehicle = vehicle;
    vehicle.mesh.rotation.y = player.mesh.rotation.y;
    player.position.copy(vehicle.mesh.position);
    player.mesh.visible = false;
    cameraYaw = vehicle.mesh.rotation.y - Math.PI;
    updateVehicleButton();
  } else {
    socket.emit("vehicle:enter");
  }
}

function overlapsSolid(x, z, radius = 0.65) {
  if (Math.abs(x) > ARENA - 3 || Math.abs(z) > ARENA - 3) return true;
  return colliders.some((item) =>
    x + radius > item.x - item.halfX && x - radius < item.x + item.halfX &&
    z + radius > item.z - item.halfZ && z - radius < item.z + item.halfZ
  );
}

function moveWithCollision(entity, dx, dz, radius = 0.65) {
  const oldX = entity.position.x;
  const oldZ = entity.position.z;
  if (!overlapsSolid(oldX + dx, oldZ, radius)) entity.position.x += dx;
  if (!overlapsSolid(entity.position.x, oldZ + dz, radius)) entity.position.z += dz;
}

function createBullet(origin, direction, owner, damage, color) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(owner === "player" ? 0.055 : 0.07, 7, 6),
    new THREE.MeshBasicMaterial({ color })
  );
  mesh.position.copy(origin);
  scene.add(mesh);
  bullets.push({
    mesh,
    direction: direction.clone().normalize(),
    owner,
    damage,
    life: 0.8,
    speed: owner === "player" ? weaponInfo?.speed || 132 : 120,
  });
  const tracer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 1.1, 5),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 })
  );
  tracer.position.copy(origin).addScaledVector(direction, 0.55);
  tracer.quaternion.setFromUnitVectors(up, direction.clone().normalize());
  scene.add(tracer);
  effects.push({ mesh: tracer, life: 0.045, type: "tracer" });
}

function muzzleFlash(position, color = 0xffc06a) {
  const light = new THREE.PointLight(color, 4, 5, 2);
  light.position.copy(position);
  scene.add(light);
  effects.push({ mesh: light, life: 0.055, type: "light" });
}

function firePlayer() {
  const canAim = mouseLocked || !ui.mobileControls.classList.contains("hidden");
  if (!started || paused || gameEnded || (!matchReady && !soloMode) || health <= 0 ||
      dropSequence || !canAim || shootCooldown > 0 || reloadTimer > 0) return;
  if (ammo <= 0) {
    reload();
    return;
  }
  shootCooldown = (weaponInfo?.fireMs || 110) / 1000;
  ui.crosshair.classList.add("firing");
  setTimeout(() => ui.crosshair.classList.remove("firing"), 65);
  const pitch = weaponInfo?.category === "heavy" || weaponInfo?.category === "shotgun" ? 0.68
    : weaponInfo?.category === "sniper" || weaponInfo?.category === "harpoon" ? 1.24
      : 1;
  playShot(0.18, pitch);

  const origin = player.position.clone().add(new THREE.Vector3(0, 1.48, 0));
  const direction = getAimDirection();
  direction.normalize();
  const shotColor = weaponInfo ? Number.parseInt(weaponInfo.color.slice(1), 16) : 0xffdc87;
  if (soloMode) {
    setAmmo(ammo - 1, reserve);
    fireAtSoloBots(origin, direction);
  } else {
    socket.emit("player:shoot", { direction: { x: direction.x, y: direction.y, z: direction.z } });
  }
  createBullet(origin, direction, "player", weaponInfo?.damage || 34, shotColor);
  muzzleFlash(origin.clone().add(new THREE.Vector3(0, 0.12, 0.9)), shotColor);
}

function fireAtSoloBots(origin, direction) {
  let target = null;
  let closest = weaponInfo?.range || 90;
  for (const bot of soloBots) {
    if (!bot.alive) continue;
    const targetPosition = bot.remote.mesh.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    const relative = targetPosition.sub(origin);
    const along = relative.dot(direction);
    if (along < 0 || along > closest) continue;
    const miss = relative.distanceTo(direction.clone().multiplyScalar(along));
    if (miss < 1.15) {
      target = bot;
      closest = along;
    }
  }
  if (!target) return;
  target.health -= weaponInfo?.damage || 34;
  showHit();
  if (target.health <= 0) {
    target.alive = false;
    target.remote.alive = false;
    target.remote.mesh.visible = false;
    kills += 1;
    ui.kills.textContent = String(kills);
    ui.alive.textContent = String(soloBots.filter((bot) => bot.alive).length + 1);
    updateSoloMissionHud();
    addFeed(profile?.name || "YOU", target.remote.name);
    checkSoloMission();
  }
}

function updateSoloMissionHud() {
  if (!soloMission) return;
  const needed = soloMission.kills || 8;
  const progress = `HOSTILES ${Math.min(kills, needed)}/${needed}`;
  const vehicleProgress = soloMission.driveSeconds
    ? ` · DRIVE ${Math.min(Math.floor(soloDriveTime), soloMission.driveSeconds)}/${soloMission.driveSeconds}S`
    : "";
  const surviveProgress = soloMission.surviveSeconds
    ? ` · SURVIVE ${Math.min(Math.floor(soloRunTime), soloMission.surviveSeconds)}/${soloMission.surviveSeconds}S`
    : "";
  const text = `${progress}${vehicleProgress}${surviveProgress}`;
  if (text !== soloHudText) {
    soloHudText = text;
    document.querySelector(".objective small").textContent = text;
  }
}

function checkSoloMission() {
  if (!soloMission || !soloMode) return;
  const complete = soloMission.id === "bot-clear" ? kills >= 8
    : soloMission.id === "wheels-up" ? kills >= 3 && soloDriveTime >= 30
      : soloMission.id === "last-light" ? kills >= 2 && soloRunTime >= 90
        : soloMission.id === "crack-shot" ? kills >= 5
          : false;
  if (complete) finishSoloMission(true);
}

function getAimDirection() {
  const direction = new THREE.Vector3();
  camera.getWorldDirection(direction);
  return direction;
}

function showHit() {
  ui.hit.classList.remove("show");
  ui.crosshair.classList.add("hit");
  void ui.hit.offsetWidth;
  ui.hit.classList.add("show");
  setTimeout(() => ui.crosshair.classList.remove("hit"), 110);
}

function reload() {
  const magazine = weaponInfo?.magazine || MAGAZINE;
  if (!started || paused || gameEnded || (!matchReady && !soloMode) ||
      reloadTimer > 0 || ammo === magazine || reserve <= 0) return;
  reloadTimer = (weaponInfo?.reloadMs || 1350) / 1000;
  if (!soloMode) socket.emit("player:reload");
  toast("RELOADING...");
  playShot(0.05, 0.5);
}

function addFeed(first, second) {
  const feed = document.querySelector("#kill-feed");
  const item = document.createElement("div");
  item.className = "feed-item";
  const attacker = document.createElement("strong");
  attacker.textContent = first;
  item.append(attacker, document.createTextNode(`  ▸  ${second}`));
  feed.prepend(item);
  while (feed.children.length > 3) feed.lastElementChild.remove();
  setTimeout(() => item.remove(), 4200);
}

function updateVitals() {
  ui.armorBar.style.width = `${armor}%`;
  ui.armorValue.textContent = Math.round(armor);
  ui.healthBar.style.width = `${health}%`;
  ui.healthValue.textContent = Math.round(health);
}

function showDamage() {
  ui.damage.classList.remove("show");
  void ui.damage.offsetWidth;
  ui.damage.classList.add("show");
  playShot(0.08, 0.25);
}

function updateBullets(delta) {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];
    const step = bullet.direction.clone().multiplyScalar(bullet.speed * delta);
    bullet.mesh.position.add(step);
    bullet.life -= delta;
    const remove = bullet.life <= 0 || Math.abs(bullet.mesh.position.x) > ARENA || Math.abs(bullet.mesh.position.z) > ARENA;
    if (remove) {
      scene.remove(bullet.mesh);
      bullets.splice(i, 1);
    }
  }
}

function updateEffects(delta) {
  for (let i = effects.length - 1; i >= 0; i -= 1) {
    const effect = effects[i];
    effect.life -= delta;
    if (effect.type === "light") effect.mesh.intensity = Math.max(0, effect.life * 70);
    if (effect.life <= 0) {
      scene.remove(effect.mesh);
      effects.splice(i, 1);
    }
  }
}

function updatePlayer(delta) {
  if (!player || !started || paused || gameEnded || health <= 0) return;
  if (dropSequence) {
    updateDropSequence(delta);
    updateCamera(delta);
    return;
  }
  if (activeVehicle) {
    if (soloMode && Math.abs(vehicleSpeed) > 1) soloDriveTime += delta;
    const turn = (keys.has("KeyA") ? 1 : 0) - (keys.has("KeyD") ? 1 : 0);
    const throttle = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
    vehicleSpeed = THREE.MathUtils.damp(vehicleSpeed, throttle * 15, throttle ? 2.6 : 1.4, delta);
    activeVehicle.mesh.rotation.y += turn * delta * Math.min(1.5, Math.abs(vehicleSpeed) / 5);
    const yaw = activeVehicle.mesh.rotation.y;
    const dx = Math.sin(yaw) * vehicleSpeed * delta;
    const dz = Math.cos(yaw) * vehicleSpeed * delta;
    moveWithCollision(activeVehicle.mesh, dx, dz, 1.25);
    player.position.copy(activeVehicle.mesh.position);
    cameraYaw = yaw - Math.PI;
    movementTimer += delta;
    if (movementTimer >= 0.075) {
      movementTimer = 0;
      if (soloMode) {
        activeVehicle.mesh.position.set(player.position.x, 0, player.position.z);
      } else {
        socket.emit("player:move", {
          x: player.position.x,
          z: player.position.z,
          yaw,
        });
      }
    }
    if (shootCooldown > 0) shootCooldown -= delta;
    if (reloadTimer > 0) {
      reloadTimer -= delta;
      if (reloadTimer <= 0 && soloMode) {
        const loaded = Math.min((weaponInfo?.magazine || MAGAZINE) - ammo, reserve);
        setAmmo(ammo + loaded, reserve - loaded);
      }
    }
    if (triggerHeld) firePlayer();
    updateCamera(delta);
    updateVehicleButton();
    return;
  }
  const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
  const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
  const direction = new THREE.Vector3();
  if (keys.has("KeyW")) direction.add(forward);
  if (keys.has("KeyS")) direction.sub(forward);
  if (keys.has("KeyD")) direction.add(right);
  if (keys.has("KeyA")) direction.sub(right);
  direction.addScaledVector(right, touchMoveX);
  direction.addScaledVector(forward, -touchMoveY);
  if (direction.lengthSq() > 0) {
    direction.normalize().multiplyScalar(player.speed * delta);
    moveWithCollision(player, direction.x, direction.z, player.radius);
    player.mesh.rotation.y = Math.atan2(direction.x, direction.z);
  } else {
    player.mesh.rotation.y = THREE.MathUtils.damp(player.mesh.rotation.y, cameraYaw + Math.PI, 4, delta);
  }
  movementTimer += delta;
  if (movementTimer >= 0.075) {
    movementTimer = 0;
    socket.emit("player:move", {
      x: player.position.x,
      z: player.position.z,
      yaw: player.mesh.rotation.y,
    });
  }
  if (shootCooldown > 0) shootCooldown -= delta;
  if (reloadTimer > 0) {
    reloadTimer -= delta;
    if (reloadTimer <= 0) {
      if (soloMode) {
        const loaded = Math.min((weaponInfo?.magazine || MAGAZINE) - ammo, reserve);
        setAmmo(ammo + loaded, reserve - loaded);
        toast("MAGAZINE READY");
      }
    }
  }
  if (triggerHeld) firePlayer();
  updateCamera(delta);
  updateVehicleButton();
}

function updateRemotePlayers(delta) {
  for (const remote of remotePlayers.values()) {
    remote.mesh.position.x = THREE.MathUtils.damp(remote.mesh.position.x, remote.targetX, 15, delta);
    remote.mesh.position.z = THREE.MathUtils.damp(remote.mesh.position.z, remote.targetZ, 15, delta);
    remote.mesh.rotation.y = THREE.MathUtils.damp(remote.mesh.rotation.y, remote.targetYaw, 12, delta);
    remote.mesh.visible = remote.alive && remote.vehicleIndex === null;
  }
}

function updateVehicleBillboards() {
  for (const vehicle of vehicleModels.values()) {
    if (vehicle.photoBillboard) {
      vehicle.photoBillboard.rotation.y = cameraYaw - vehicle.mesh.rotation.y;
    }
  }
}

function updateSoloBots(delta) {
  if (!soloMode || !started || paused || gameEnded || dropSequence) return;
  soloRunTime += delta;
  soloBotFireTime += delta;
  updateSoloMissionHud();
  let fired = false;
  for (const bot of soloBots) {
    if (!bot.alive) continue;
    const position = bot.remote.mesh.position;
    const dx = player.position.x - position.x;
    const dz = player.position.z - position.z;
    const distance = Math.hypot(dx, dz);
    bot.remote.mesh.rotation.y = Math.atan2(dx, dz);
    if (distance > 11) {
      moveWithCollision(bot.remote.mesh, (dx / distance) * 2.5 * delta, (dz / distance) * 2.5 * delta, 0.7);
    }
    if (!fired && distance < 28 && soloBotFireTime > 1.7) {
      health = Math.max(0, health - (distance < 13 ? 7 : 4));
      const origin = position.clone().add(new THREE.Vector3(0, 1.45, 0));
      const direction = player.position.clone().add(new THREE.Vector3(0, 1.2, 0)).sub(origin).normalize();
      createBullet(origin, direction, "remote", 0, 0xff765a);
      muzzleFlash(origin.clone().addScaledVector(direction, 0.8), 0xff765a);
      playShot(0.07, 0.72);
      updateVitals();
      showDamage();
      fired = true;
      if (health <= 0) {
        finishSoloMission(false);
        return;
      }
    }
  }
  if (fired) soloBotFireTime = 0;
  checkSoloMission();
}

function setAmmo(nextAmmo, nextReserve) {
  ammo = nextAmmo;
  reserve = nextReserve;
  ui.ammo.textContent = ammo;
  ui.reserve.textContent = reserve;
}

function updateCamera(delta) {
  const target = player.position.clone().add(new THREE.Vector3(0, 1.75, 0));
  const lookOffset = new THREE.Vector3(
    Math.sin(cameraYaw) * Math.cos(cameraPitch),
    Math.sin(cameraPitch),
    Math.cos(cameraYaw) * Math.cos(cameraPitch)
  );
  const desired = target.clone()
    .add(new THREE.Vector3(0, 1.5, 0))
    .addScaledVector(lookOffset, 7.2);
  desired.x += Math.cos(cameraYaw) * 1.05;
  desired.z -= Math.sin(cameraYaw) * 1.05;
  camera.position.lerp(desired, 1 - Math.exp(-8 * delta));
  camera.lookAt(target.clone().addScaledVector(lookOffset, -3.5));
}

function updateHeading() {
  const degrees = ((Math.round(THREE.MathUtils.radToDeg(cameraYaw)) % 360) + 360) % 360;
  const labels = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  ui.heading.textContent = labels[Math.round(degrees / 45) % 8];
}

function updateUI() {
  const seconds = Math.floor(matchSeconds);
  ui.time.textContent = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function showAccountScreen(message = "") {
  ui.accountScreen.classList.remove("hidden");
  ui.authMessage.textContent = message;
  document.querySelector("#account-password").value = "";
}

function clearSavedCredentials(token = socket.auth?.token) {
  const current = readSavedProfile();
  if (current.token === token) {
    try {
      localStorage.removeItem(profileStorageKey);
    } catch (error) {
      console.error("Could not remove saved sign-in credentials.", error);
    }
  }
}

function setAccountMode(mode) {
  authMode = mode;
  const signup = mode === "signup";
  document.querySelector("#account-heading").textContent = signup ? "SIGN UP" : "SIGN IN";
  document.querySelector("#account-description").textContent = signup
    ? "Create an account to save your operator and mission progress."
    : "Sign in to deploy and save your operator progress.";
  document.querySelector("#account-submit span").textContent = signup ? "CREATE ACCOUNT" : "SIGN IN";
  document.querySelector("#account-switch").textContent = signup
    ? "ALREADY REGISTERED? SIGN IN"
    : "NEED AN ACCOUNT? SIGN UP";
  document.querySelector("#signup-callsign-field").classList.toggle("hidden", !signup);
  document.querySelector("#account-callsign").required = signup;
  document.querySelector("#account-password").autocomplete = signup ? "new-password" : "current-password";
  ui.authMessage.textContent = "";
}

async function submitAccount(event) {
  event.preventDefault();
  if (accountPending) return;
  accountPending = true;
  const username = document.querySelector("#account-username").value.trim();
  const password = document.querySelector("#account-password").value;
  const callsign = document.querySelector("#account-callsign").value.trim();
  const submit = document.querySelector("#account-submit");
  submit.disabled = true;
  ui.authMessage.textContent = "CONTACTING WARFRONT...";
  try {
    const response = await fetch(apiUrl(`/api/${authMode}`), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password, callsign }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Account request failed.");
    const credentials = { id: result.id, token: result.token };
    try {
      localStorage.setItem(profileStorageKey, JSON.stringify(credentials));
    } catch (error) {
      console.error("Could not persist sign-in on this browser.", error);
    }
    profile = result.profile;
    socket.auth = credentials;
    ui.authMessage.textContent = "ACCOUNT READY — CONNECTING...";
    if (socket.connected) socket.disconnect();
    socket.connect();
  } catch (error) {
    ui.authMessage.textContent = error.message;
    accountPending = false;
  } finally {
    submit.disabled = accountPending;
  }
}

function readSavedProfile() {
  try {
    const stored = localStorage.getItem(profileStorageKey);
    if (!stored) return {};
    const saved = JSON.parse(stored);
    if (typeof saved.id === "string" && typeof saved.token === "string") return saved;
  } catch (error) {
    console.warn("Saved operator credentials could not be read.", error);
    try {
      localStorage.removeItem(profileStorageKey);
    } catch (removeError) {
      console.error("Could not remove unreadable sign-in data.", removeError);
    }
    return {};
  }
  try {
    localStorage.removeItem(profileStorageKey);
  } catch (error) {
    console.error("Could not remove invalid sign-in data.", error);
  }
  return {};
}

function clearGeneratedArtworkPreview(type) {
  const previousUrl = generatedArtworkUrls.get(type);
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  generatedArtworkUrls.delete(type);
  if (type === "operator") {
    document.querySelector(".operator-image").src = document.querySelector(".operator-image").dataset.defaultSrc;
  } else {
    const preview = document.querySelector(`#${type}-preview`);
    preview.style.removeProperty("background-image");
    preview.style.removeProperty("background-size");
    preview.style.removeProperty("background-position");
    preview.style.removeProperty("opacity");
  }
}

function clearAllGeneratedArtworkPreviews() {
  GENERATED_ART_TYPES.forEach(clearGeneratedArtworkPreview);
}

async function loadGeneratedArtwork(type) {
  if (!profile?.artwork?.[type]) {
    clearGeneratedArtworkPreview(type);
    return;
  }
  const credentials = readSavedProfile();
  try {
    const response = await fetch(apiUrl(`/api/generated-art/${type}`), {
      headers: {
        Authorization: `Bearer ${credentials.token || ""}`,
        "X-Profile-Id": credentials.id || "",
      },
    });
    if (!response.ok) throw new Error(`Artwork request failed: ${response.status}`);
    const blobUrl = URL.createObjectURL(await response.blob());
    const previousUrl = generatedArtworkUrls.get(type);
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    generatedArtworkUrls.set(type, blobUrl);
    if (type === "operator") {
      document.querySelector(".operator-image").src = blobUrl;
    } else {
      const preview = document.querySelector(`#${type}-preview`);
      preview.style.backgroundImage = `url("${blobUrl}")`;
      preview.style.backgroundSize = "cover";
      preview.style.backgroundPosition = "center";
      preview.style.opacity = "1";
    }
  } catch (error) {
    console.error(`Could not load ${type} artwork.`, error);
  }
}

function setImageGenerationAvailability(available) {
  for (const type of GENERATED_ART_TYPES) {
    const button = document.querySelector(`#generate-${type}-art`);
    if (button) {
      button.disabled = !available || !profile || button.dataset.busy === "true";
      button.title = available
        ? "Generate local concept artwork using the server API."
        : "Set OPENAI_API_KEY on the server to enable generation.";
    }
  }
}

async function generateArtwork(type, button) {
  if (!profile) return;
  const credentials = readSavedProfile();
  button.dataset.busy = "true";
  button.textContent = "GENERATING...";
  setImageGenerationAvailability(imageGenerationAvailable);
  try {
    const response = await fetch(apiUrl("/api/generate-art"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${credentials.token || ""}`,
        "Content-Type": "application/json",
        "X-Profile-Id": credentials.id || "",
      },
      body: JSON.stringify({ assetType: type }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Image generation failed.");
    renderProfile(result.profile);
    GENERATED_ART_TYPES.forEach(loadGeneratedArtwork);
    toast(`${type.toUpperCase()} ART GENERATED`);
  } catch (error) {
    toast(error.message);
  } finally {
    delete button.dataset.busy;
    button.textContent = `GENERATE ${type.toUpperCase()} ART`;
    setImageGenerationAvailability(imageGenerationAvailable);
  }
}

function renderProfile(nextProfile) {
  profile = nextProfile;
  accountPending = false;
  document.querySelector("#account-submit").disabled = false;
  ui.accountScreen.classList.add("hidden");
  document.querySelector("#account-tools").classList.remove("hidden");
  document.querySelector("#account-name").textContent = profile.username || profile.name;
  weaponInfo = profile.weapons?.find((weapon) => weapon.id === profile.weaponId) || null;
  const weaponSelect = document.querySelector("#weapon-select");
  weaponSelect.replaceChildren(...(profile.weapons || []).map((weapon) => {
    const option = document.createElement("option");
    option.value = weapon.id;
    option.textContent = weapon.name;
    return option;
  }));
  weaponSelect.value = profile.weaponId;
  const vehicleSelect = document.querySelector("#vehicle-select");
  vehicleSelect.replaceChildren(...(profile.vehicles || []).map((vehicle) => {
    const option = document.createElement("option");
    option.value = String(vehicle.id);
    option.textContent = vehicle.name;
    return option;
  }));
  vehicleSelect.value = String(profile.vehicleId);
  document.querySelector("#operator-gender").value = profile.gender;
  updateLoadoutPreviews();
  setImageGenerationAvailability(imageGenerationAvailable);
  GENERATED_ART_TYPES.forEach(loadGeneratedArtwork);
  document.querySelector("#player-avatar-image").src = cipher.sprite;
  document.querySelector(".player-info small").textContent =
    `${cipher.name.toUpperCase()} · LV ${String(cipher.level).padStart(2, "0")}`;
  document.querySelector("#solo-mission").replaceChildren(...(profile.soloMissions || []).map((mission) => {
    const option = document.createElement("option");
    option.value = mission.id;
    option.textContent = `${mission.title} · ${mission.description}`;
    return option;
  }));
  if (document.activeElement !== ui.callsign) ui.callsign.value = profile.name;
  document.querySelector("#rank-name").textContent = profile.rank;
  document.querySelector("#rank-initial").textContent = profile.rank[0] || "R";
  document.querySelector("#rank-games").textContent = `${profile.games} RANKED · ${profile.soloGames || 0} SOLO`;
  document.querySelector("#rank-xp").textContent = profile.nextRankXp === profile.rankXp
    ? `${profile.xp} XP · MAX`
    : `${profile.xp - profile.rankXp} / ${profile.nextRankXp - profile.rankXp} XP`;
  document.querySelector("#rank-total-xp").textContent = profile.totalXp;
  document.querySelector("#rank-wins").textContent = profile.wins;
  document.querySelector("#rank-kills").textContent = profile.kills + (profile.soloKills || 0);
  const span = profile.nextRankXp - profile.rankXp;
  const progress = span > 0 ? ((profile.xp - profile.rankXp) / span) * 100 : 100;
  document.querySelector("#rank-progress-bar").style.width = `${THREE.MathUtils.clamp(progress, 0, 100)}%`;
  document.querySelector(".player-info strong").innerHTML = `${escapeHtml(profile.name)} <span>${profile.rank.slice(0, 2)}</span>`;
  document.querySelector(".player-avatar span").textContent = profile.name[0]?.toUpperCase() || "W";
  renderMissions(selectedMode === "normal" ? profile.soloMissions : profile.missions);
}

function updateLoadoutPreviews() {
  const weaponIndex = Math.max(0, profile?.weapons?.findIndex((weapon) => weapon.id === weaponInfo?.id) ?? 0);
  const vehicleId = Number(document.querySelector("#vehicle-select").value || profile?.vehicleId || 0);
  const weaponColumn = weaponIndex < 12 ? weaponIndex % 4 : weaponIndex - 12;
  const weaponRow = weaponIndex < 12 ? Math.floor(weaponIndex / 4) : 3;
  const weaponColumns = weaponIndex < 12 ? 4 : 5;
  const vehicleColumn = vehicleId % 5;
  const vehicleRow = Math.floor(vehicleId / 5);
  const weaponPreview = document.querySelector("#weapon-preview");
  if (!generatedArtworkUrls.has("weapon")) {
    weaponPreview.style.backgroundSize = `${weaponColumns * 100}% 400%`;
    weaponPreview.style.backgroundPosition =
      `${(weaponColumn / (weaponColumns - 1)) * 100}% ${weaponRow * (100 / 3)}%`;
  }
  const vehiclePreview = document.querySelector("#vehicle-preview");
  if (!generatedArtworkUrls.has("vehicle")) {
    vehiclePreview.style.backgroundPosition =
      `${vehicleColumn * 25}% ${vehicleRow * (100 / 3)}%`;
  }
  document.querySelector(".armory-card strong").textContent = weaponInfo?.name || "FIELD WEAPON";
  document.querySelector(".armory-card span").textContent =
    `${weaponInfo?.type?.toUpperCase() || "PRIMARY"} // ${weaponInfo?.magazine || 0} ROUND MAG`;
  document.querySelector(".weapon-copy small").textContent = weaponInfo?.type?.toUpperCase() || "PRIMARY WEAPON";
  const weaponTitle = document.querySelector(".weapon-copy strong");
  weaponTitle.replaceChildren(document.createTextNode(weaponInfo?.name || "FIELD WEAPON"));
  const fireMode = document.querySelector(".weapon-mode");
  const fireLabel = document.createTextNode(` ${weaponInfo?.fireMs && weaponInfo.fireMs < 250 ? "AUTO" : "SEMI"} `);
  const rangeSeparator = document.createElement("b");
  rangeSeparator.textContent = "•";
  fireMode.replaceChildren(document.createElement("i"), fireLabel, rangeSeparator,
    document.createTextNode(` ${weaponInfo?.range || 90}M`));
  document.querySelector(".ammo small").textContent = `${weaponInfo?.category?.toUpperCase() || "PRIMARY"} AMMO`;
  const vehicleName = profile?.vehicles?.find((vehicle) => vehicle.id === vehicleId)?.name || "FIELD VEHICLE";
  document.querySelector("#vehicle-title").textContent = `${vehicleName} RECON VEHICLE`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderMissions(missions) {
  ui.missionList.replaceChildren();
  for (const mission of missions) {
    const row = document.createElement("div");
    row.className = `mission-item${mission.complete ? " complete" : ""}`;
    const icon = document.createElement("span");
    icon.className = "mission-icon";
    icon.textContent = mission.complete ? "✓" : "⌖";
    const copy = document.createElement("div");
    const title = document.createElement("strong");
    title.textContent = mission.title;
    const description = document.createElement("small");
    description.textContent = mission.complete ? "MISSION COMPLETE" : mission.description;
    copy.append(title, description);
    const reward = document.createElement("span");
    reward.className = "mission-reward";
    reward.textContent = mission.complete ? "CLAIMED" : `+${mission.reward} XP`;
    row.append(icon, copy, reward);
    ui.missionList.append(row);
  }
}

function renderCharacterSheet() {
  const sheet = document.querySelector("#cipher-sheet");
  sheet.style.setProperty("--cipher-color", cipher.color);
  document.querySelector("#cipher-name").textContent = cipher.name.toUpperCase();
  document.querySelector("#cipher-role").textContent = cipher.role.toUpperCase();
  document.querySelector("#cipher-level").textContent = `LEVEL ${String(cipher.level).padStart(2, "0")}`;

  const stats = [
    ["HP", `${cipher.hp}/${cipher.maxHp}`],
    ["MP", `${cipher.mp}/${cipher.maxMp}`],
    ["ATK", cipher.attack],
    ["DEF", cipher.defense],
    ["SPD", cipher.speed],
  ];
  const statElements = stats.map(([label, value]) => {
    const stat = document.createElement("div");
    stat.className = "character-stat";
    const name = document.createElement("span");
    name.textContent = label;
    const number = document.createElement("strong");
    number.textContent = String(value);
    stat.append(name, number);
    return stat;
  });
  document.querySelector("#cipher-stats").replaceChildren(...statElements);

  const skills = cipher.skills.map((skill) => {
    const item = document.createElement("span");
    item.className = "character-skill";
    item.textContent = skill.toUpperCase();
    return item;
  });
  document.querySelector("#cipher-skills").replaceChildren(...skills);
}

async function refreshLeaderboard() {
  try {
    const response = await fetch(apiUrl("/api/leaderboard"));
    if (!response.ok) throw new Error(`Leaderboard request failed: ${response.status}`);
    const entries = await response.json();
    ui.leaderboard.replaceChildren();
    if (!entries.length) {
      const empty = document.createElement("div");
      empty.className = "mission-loading";
      empty.textContent = "Your operator can claim the first spot.";
      ui.leaderboard.append(empty);
      return;
    }
    entries.forEach((entry, index) => {
      const row = document.createElement("div");
      row.className = "leader-row";
      const place = document.createElement("span");
      place.className = "leader-place";
      place.textContent = String(index + 1).padStart(2, "0");
      const name = document.createElement("div");
      name.className = "leader-name";
      name.append(document.createTextNode(entry.name));
      const rank = document.createElement("small");
      rank.className = "leader-rank";
      rank.textContent = `${entry.rank} · ${entry.wins} WINS`;
      name.append(rank);
      const xp = document.createElement("span");
      xp.className = "leader-xp";
      xp.textContent = `${entry.xp} XP`;
      row.append(place, name, xp);
      ui.leaderboard.append(row);
    });
  } catch (error) {
    console.error(error);
    ui.leaderboard.textContent = "Leaderboard is unavailable while the server is offline.";
  }
}

async function refreshOnlineCount() {
  try {
    const response = await fetch(apiUrl("/api/status"));
    if (!response.ok) throw new Error(`Status request failed: ${response.status}`);
    const status = await response.json();
    ui.online.textContent = `${status.online} OPERATORS ONLINE`;
    imageGenerationAvailable = Boolean(status.imageGenerationAvailable);
    setImageGenerationAvailability(imageGenerationAvailable);
  } catch (error) {
    console.error(error);
    ui.online.textContent = "NETWORK STATUS UNAVAILABLE";
    imageGenerationAvailable = false;
    setImageGenerationAvailability(false);
  }
}

function renderSquad(nextSquad) {
  squad = nextSquad;
  if (!squad && voiceEnabled) stopSquadVoice();
  ui.squadMembers.replaceChildren();
  document.querySelector(".panel-mark").textContent = squad ? `CODE ${squad.code}` : "04 / 04";
  document.querySelector("#leave-squad").classList.toggle("hidden", !squad);
  if (!squad) {
    const empty = document.createElement("div");
    empty.className = "empty-squad";
    const plus = document.createElement("span");
    plus.textContent = "+";
    const copy = document.createElement("p");
    copy.append("No squad yet.", document.createElement("br"), "Create one or join with a code.");
    empty.append(plus, copy);
    ui.squadMembers.append(empty);
    return;
  }
  for (const member of squad.members) {
    const card = document.createElement("div");
    card.className = `squad-member${member.online ? "" : " offline"}`;
    const avatar = document.createElement("div");
    avatar.className = "squad-member-avatar";
    if (member.id === profile?.id) {
      const image = document.createElement("img");
      image.src = cipher.sprite;
      image.alt = "";
      avatar.append(image);
    } else {
      avatar.textContent = member.name[0]?.toUpperCase() || "W";
      avatar.style.color = `#${operatorLooks[member.style % operatorLooks.length].accent.toString(16).padStart(6, "0")}`;
    }
    const name = document.createElement("div");
    name.className = "squad-member-name";
    name.append(document.createTextNode(member.name));
    const role = document.createElement("small");
    role.className = "squad-member-role";
    role.textContent = member.leader ? "SQUAD LEADER" : member.online ? "READY" : "OFFLINE";
    name.append(role);
    card.append(avatar, name);
    ui.squadMembers.append(card);
  }
}

function appendSquadMessage(name, message) {
  const row = document.createElement("div");
  row.className = "squad-message";
  const sender = document.createElement("strong");
  sender.textContent = `${name}: `;
  row.append(sender, document.createTextNode(message));
  ui.squadMessages.querySelector(".chat-placeholder")?.remove();
  ui.squadMessages.append(row);
  ui.squadMessages.scrollTop = ui.squadMessages.scrollHeight;
}

function updateVoiceUi() {
  for (const button of [
    document.querySelector("#squad-voice-lobby"),
    document.querySelector("#squad-voice-hud"),
  ]) {
    button.textContent = voiceEnabled ? "MIC ON" : "MIC OFF";
    button.classList.toggle("voice-on", voiceEnabled);
    button.setAttribute("aria-label", voiceEnabled ? "Disable squad voice" : "Enable squad voice");
    button.title = voiceEnabled ? "Leave squad voice" : "Join squad voice";
  }
  ui.voiceStatus.textContent = voiceEnabled ? "SQUAD VOICE ON" : "MIC OFF";
  ui.voiceStatus.closest(".squad-voice-row").classList.toggle("voice-on", voiceEnabled);
}

function closeVoicePeer(peerId) {
  const connection = voiceConnections.get(peerId);
  if (connection) {
    connection.close();
    voiceConnections.delete(peerId);
  }
  const audio = voiceAudio.get(peerId);
  if (audio) {
    audio.pause();
    audio.srcObject = null;
    audio.remove();
    voiceAudio.delete(peerId);
  }
}

function stopSquadVoice(notifyServer = true) {
  if (notifyServer && socket.connected) socket.emit("voice:leave");
  for (const peerId of voiceConnections.keys()) closeVoicePeer(peerId);
  for (const peerId of voiceAudio.keys()) closeVoicePeer(peerId);
  voiceStream?.getTracks().forEach((track) => track.stop());
  voiceStream = null;
  voiceEnabled = false;
  updateVoiceUi();
}

async function toggleSquadVoice() {
  if (voiceEnabled) {
    stopSquadVoice();
    return;
  }
  if (!squad) {
    toast("JOIN A SQUAD BEFORE USING VOICE");
    return;
  }
  if (!socket.connected) {
    toast("CONNECT TO WARFRONT BEFORE USING VOICE");
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
    toast("THIS BROWSER DOES NOT SUPPORT VOICE CHAT");
    return;
  }
  if (!window.isSecureContext) {
    toast("MICROPHONE VOICE NEEDS HTTPS ON PHONES");
    return;
  }
  try {
    voiceStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    voiceEnabled = true;
    updateVoiceUi();
    socket.emit("voice:join");
    toast("SQUAD VOICE CONNECTING");
  } catch (error) {
    console.error("Could not access the microphone.", error);
    stopSquadVoice(false);
    toast(error.name === "NotAllowedError" ? "ALLOW MICROPHONE ACCESS TO USE VOICE" : "MICROPHONE IS UNAVAILABLE");
  }
}

function voiceSignal(peerId, signal) {
  if (voiceEnabled && socket.connected) socket.emit("voice:signal", { to: peerId, signal });
}

function makeVoiceConnection(peerId) {
  const existing = voiceConnections.get(peerId);
  if (existing) return existing;
  const connection = new RTCPeerConnection({ iceServers: window.WARFRONT_ICE_SERVERS || [] });
  voiceConnections.set(peerId, connection);
  for (const track of voiceStream?.getTracks() || []) connection.addTrack(track, voiceStream);
  connection.addEventListener("icecandidate", (event) => {
    if (event.candidate) voiceSignal(peerId, event.candidate.toJSON());
  });
  connection.addEventListener("track", (event) => {
    const stream = event.streams[0];
    if (!stream) return;
    let audio = voiceAudio.get(peerId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.setAttribute("aria-label", "Squad voice audio");
      document.body.append(audio);
      voiceAudio.set(peerId, audio);
    }
    audio.srcObject = stream;
    audio.play().catch((error) => {
      console.warn("Squad voice audio needs a user gesture to play.", error);
      toast("TAP THE SCREEN TO ENABLE SQUAD AUDIO");
    });
  });
  connection.addEventListener("connectionstatechange", () => {
    if (connection.connectionState === "failed") {
      closeVoicePeer(peerId);
      toast("VOICE LINK FAILED — CHECK YOUR NETWORK");
    }
  });
  return connection;
}

async function startVoiceOffer(peerId) {
  try {
    const connection = makeVoiceConnection(peerId);
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    voiceSignal(peerId, {
      type: connection.localDescription.type,
      sdp: connection.localDescription.sdp,
    });
  } catch (error) {
    console.error("Could not start squad voice.", error);
    closeVoicePeer(peerId);
    toast("COULD NOT START SQUAD VOICE");
  }
}

async function handleVoiceSignal({ from, signal }) {
  if (!voiceEnabled || !from || !signal) return;
  try {
    const connection = makeVoiceConnection(from);
    if (signal.type === "offer") {
      await connection.setRemoteDescription(signal);
      for (const candidate of connection.pendingCandidates || []) await connection.addIceCandidate(candidate);
      connection.pendingCandidates = [];
      const answer = await connection.createAnswer();
      await connection.setLocalDescription(answer);
      voiceSignal(from, {
        type: connection.localDescription.type,
        sdp: connection.localDescription.sdp,
      });
    } else if (signal.type === "answer") {
      await connection.setRemoteDescription(signal);
      for (const candidate of connection.pendingCandidates || []) await connection.addIceCandidate(candidate);
      connection.pendingCandidates = [];
    } else if (signal.candidate) {
      if (connection.remoteDescription) await connection.addIceCandidate(signal);
      else connection.pendingCandidates = [...(connection.pendingCandidates || []), signal];
    }
  } catch (error) {
    console.error("Squad voice signaling failed.", error);
    closeVoicePeer(from);
    toast("SQUAD VOICE SIGNALING FAILED");
  }
}

function applyMatchState(players, alive) {
  ui.alive.textContent = alive;
  for (const state of players) {
    if (state.id === selfId) {
      if (!player) continue;
      if (Math.hypot(player.position.x - state.x, player.position.z - state.z) > 2.5) {
        player.position.set(state.x, 0, state.z);
      }
      health = state.health;
      armor = state.armor;
      kills = state.kills;
      player.vehicleIndex = state.vehicleIndex ?? null;
      setAmmo(state.ammo, state.reserve);
      updateVitals();
      ui.kills.textContent = kills;
      continue;
    }
    let remote = remotePlayers.get(state.id);
    if (!remote) {
      remote = makeRemotePlayer(state);
      remotePlayers.set(state.id, remote);
    }
    remote.targetX = state.x;
    remote.targetZ = state.z;
    remote.targetYaw = state.yaw;
    remote.alive = state.alive;
    remote.vehicleIndex = state.vehicleIndex ?? null;
  }
}

function initializeMatch(data) {
  soloMode = false;
  selfId = data.selfId;
  document.querySelector("#match-label").textContent = data.mode === "ranked"
    ? "RANKED OPERATION: DUSTFALL"
    : "NORMAL OPERATION: DUSTFALL";
  teammateIds = new Set(data.teammates);
  const self = data.players.find((entry) => entry.id === selfId);
  resetGame(self?.style ?? profile?.style ?? 0, self?.weaponId ?? profile?.weaponId, self?.gender ?? profile?.gender);
  setupVehicles(data.vehicles || VEHICLE_STARTS);
  if (self) {
    player.position.set(self.x, 0, self.z);
    player.mesh.rotation.y = self.yaw;
    player.mesh.add(namePlate(self.name, true));
  }
  applyMatchState(data.players, data.players.filter((entry) => entry.alive).length);
  matchReady = true;
  ui.start.querySelector("#start-button span").textContent = "ENTER THE BATTLE";
  ui.start.querySelector("#start-button b").textContent = "→";
  toast("MATCH FOUND — SQUAD UP");
}

function enterMatch() {
  if (!matchReady) return;
  started = true;
  paused = false;
  gameEnded = false;
  document.body.classList.add("in-match");
  ui.pause.classList.add("hidden");
  ui.result.classList.add("hidden");
  ui.mobileControls.classList.toggle("hidden", !window.matchMedia("(pointer: coarse)").matches);
  if (ui.mobileControls.classList.contains("hidden")) requestPointerLock();
}

function queueForMatch() {
  if (!profile) {
    showAccountScreen("Sign in or create an account before deploying.");
    return;
  }
  if (matchReady) {
    enterMatch();
    return;
  }
  if (selectedMode === "normal") {
    startSoloMission(document.querySelector("#solo-mission").value);
    return;
  }
  if (!socket.connected) {
    toast("CONNECT TO THE WARFRONT SERVER FIRST");
    return;
  }
  socket.emit("queue:join", { mode: selectedMode });
}

function startSoloMission(missionId) {
  if (!profile) {
    showAccountScreen("Sign in or create an account before deploying.");
    return;
  }
  soloMission = profile.soloMissions?.find((mission) => mission.id === missionId) || profile.soloMissions?.[0];
  if (!soloMission) {
    toast("SOLO MISSIONS ARE UNAVAILABLE");
    return;
  }
  soloMode = true;
  clearSoloBots();
  soloBots = [];
  soloRunTime = 0;
  soloDriveTime = 0;
  soloBotFireTime = 0;
  soloHudText = "";
  teammateIds.clear();
  resetGame(profile.style, profile.weaponId, profile.gender);
  setupVehicles();
  player.position.set(-90, 22.4, 0);
  player.mesh.rotation.y = Math.PI;
  player.mesh.add(namePlate(profile.name, true));
  dropParachute = createDropParachute();
  player.mesh.add(dropParachute);
  transportPlane = createTransportPlane();
  dropSequence = { elapsed: 0, releaseAt: 1.1, released: false, airTime: 0 };
  ui.dropTitle.textContent = "TRANSPORT INBOUND";
  ui.dropCopy.textContent = "PREPARE TO DEPLOY";
  ui.dropBanner.classList.remove("hidden");
  document.body.classList.add("drop-active");
  const count = 8;
  ui.alive.textContent = String(count + 1);
  for (let index = 0; index < count; index += 1) {
    let angle = (Math.PI * 2 * index) / count;
    let radius = 34;
    let x = -36 + Math.sin(angle) * radius;
    let z = Math.cos(angle) * radius;
    for (let attempt = 0; attempt < 32 && overlapsSolid(x, z, 1); attempt += 1) {
      angle += Math.PI / 9;
      radius = 28 + (attempt % 3) * 4;
      x = -36 + Math.sin(angle) * radius;
      z = Math.cos(angle) * radius;
    }
    const state = {
      id: `bot-${index}`,
      name: `HOSTILE-${String(index + 1).padStart(2, "0")}`,
      style: (profile.style + index + 1) % operatorLooks.length,
      gender: index % 2 === 0 ? "female" : "male",
      weaponId: profile.weaponId,
      x,
      z,
      yaw: Math.atan2(-x, -z),
      alive: true,
    };
    const remote = makeRemotePlayer(state);
    remotePlayers.set(state.id, remote);
    soloBots.push({ id: index, remote, alive: true, health: 100 });
  }
  selfId = "solo-player";
  matchReady = true;
  started = true;
  paused = false;
  gameEnded = false;
  document.body.classList.add("in-match");
  ui.pause.classList.add("hidden");
  ui.result.classList.add("hidden");
  ui.mobileControls.classList.toggle("hidden", !window.matchMedia("(pointer: coarse)").matches);
  document.querySelector("#match-label").textContent = `SOLO MISSION: ${soloMission.title}`;
  document.querySelector(".objective strong").textContent = soloMission.title;
  updateSoloMissionHud();
  if (ui.mobileControls.classList.contains("hidden")) requestPointerLock();
  socket.emit("solo:start", { missionId: soloMission.id });
}

function finishSoloMission(won) {
  if (!soloMode) return;
  const completedMission = soloMission;
  soloMode = false;
  started = false;
  paused = false;
  gameEnded = true;
  matchReady = false;
  document.body.classList.remove("in-match");
  ui.mobileControls.classList.add("hidden");
  document.exitPointerLock?.();
  triggerHeld = false;
  if (won && completedMission) {
    document.querySelector("#result-title").innerHTML = "MISSION<br /><em>COMPLETE</em>";
    document.querySelector("#result-copy").textContent = `${completedMission.title} secured. Mission XP and your solo record are being saved.`;
  } else {
    document.querySelector("#result-title").innerHTML = "MISSION<br /><em>FAILED</em>";
    document.querySelector("#result-copy").textContent = "Your operator was eliminated before the objective was complete. Regroup and try again.";
  }
  document.querySelector("#result-kills").textContent = String(kills);
  const seconds = Math.floor(soloRunTime);
  document.querySelector("#result-duration").textContent =
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  socket.emit("solo:finish", {
    missionId: completedMission?.id,
    kills,
    duration: seconds,
    driveSeconds: Math.floor(soloDriveTime),
  });
  ui.result.classList.remove("hidden");
}

function stopMatchAndReturn() {
  if (!soloMode) socket.emit("match:leave");
  returnToLobby();
}

function returnToLobby() {
  started = false;
  paused = false;
  gameEnded = false;
  matchReady = false;
  soloMode = false;
  clearSoloBots();
  soloBots = [];
  activeVehicle = null;
  dropSequence = null;
  dropParachute = null;
  if (transportPlane) scene.remove(transportPlane);
  transportPlane = null;
  document.body.classList.remove("in-match");
  document.body.classList.remove("drop-active");
  ui.dropBanner.classList.add("hidden");
  ui.mobileControls.classList.add("hidden");
  ui.pause.classList.add("hidden");
  ui.result.classList.add("hidden");
  player.mesh.visible = false;
  remotePlayers.forEach((remote) => { remote.mesh.visible = false; });
  document.querySelector("#match-label").textContent = "WARFRONT // ONLINE OPERATIONS";
  ui.alive.textContent = "0";
  document.querySelector(".objective strong").textContent = "ELIMINATE HOSTILES";
  document.querySelector(".objective small").textContent = "BE THE LAST ONE STANDING";
  document.exitPointerLock?.();
}

function clearSoloBots() {
  for (const bot of soloBots) {
    scene.remove(bot.remote.mesh);
  }
}

function handleMatchEnd(result) {
  started = false;
  paused = false;
  gameEnded = true;
  matchReady = false;
  document.body.classList.remove("in-match");
  document.exitPointerLock?.();
  if (result.profile) renderProfile(result.profile);
  document.querySelector("#result-title").innerHTML = result.won ? "VICTORY<br /><em>SECURED</em>" : "MATCH<br /><em>COMPLETE</em>";
  document.querySelector("#result-copy").textContent = result.mode === "ranked"
    ? result.won
      ? "Victory secured. Ranked points and your operator record have been updated."
      : "The zone claimed another operator. Your ranked record has been updated."
    : result.won
      ? "Victory secured. Your casual match record has been updated; ranked points are unchanged."
      : "Your casual match record has been updated; ranked points are unchanged.";
  document.querySelector("#result-kills").textContent = result.kills;
  document.querySelector("#result-duration").textContent = `${Math.floor(result.duration / 60)}:${String(result.duration % 60).padStart(2, "0")}`;
  const missions = result.earnedMissions?.length
    ? `MISSIONS COMPLETE: ${result.earnedMissions.join(", ")}`
    : "No new field orders completed this run.";
  document.querySelector("#result-copy").textContent += ` ${missions}`;
  ui.result.classList.remove("hidden");
  ui.start.querySelector("#start-button span").textContent = "FIND A MATCH";
  refreshLeaderboard();
}

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  updateTransportPlane(delta);
  if (started && !paused && !gameEnded) {
    matchSeconds += delta;
    updatePlayer(delta);
    updateSoloBots(delta);
    updateBullets(delta);
    updateRemotePlayers(delta);
    updateEffects(delta);
    updateHeading();
    updateUI();
    if (ammo === 0 && reserve > 0 && reloadTimer === 0) reload();
  } else {
    updateEffects(delta);
    updateRemotePlayers(delta);
    if (player && matchReady) updateCamera(delta);
  }
  updateVehicleBillboards();
  renderer.render(scene, camera);
}

function resetGame(style = 0, weaponId = profile?.weaponId, gender = profile?.gender) {
  if (transportPlane) scene.remove(transportPlane);
  transportPlane = null;
  dropParachute = null;
  dropSequence = null;
  if (player) {
    scene.remove(player.mesh);
  }
  remotePlayers.forEach((remote) => {
    scene.remove(remote.mesh);
  });
  remotePlayers.clear();
  bullets.forEach((bullet) => scene.remove(bullet.mesh));
  effects.forEach((effect) => scene.remove(effect.mesh));
  bullets.length = 0;
  effects.length = 0;
  player = makePlayer(style, weaponId, gender);
  health = 100;
  armor = 100;
  setAmmo(weaponInfo?.magazine || MAGAZINE, weaponInfo?.reserve || 120);
  kills = 0;
  matchSeconds = 0;
  movementTimer = 0;
  shootCooldown = 0;
  reloadTimer = 0;
  cameraYaw = 0;
  cameraPitch = 0.18;
  ui.kills.textContent = "0";
  ui.alive.textContent = "0";
  updateVitals();
  document.querySelector("#kill-feed").replaceChildren();
  updateCamera(1);
}

function requestPointerLock() {
  canvas.requestPointerLock?.();
}

function pauseGame() {
  if (!started || gameEnded) return;
  paused = true;
  document.exitPointerLock?.();
  ui.pause.classList.remove("hidden");
}

function toast(message) {
  ui.toast.textContent = message;
  ui.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 1100);
}

function playShot(volume = 0.12, pitch = 1) {
  if (!soundOn) return;
  try {
    audioContext ||= new AudioContext();
    if (audioContext.state === "suspended") audioContext.resume();
    const sampleCount = Math.floor(audioContext.sampleRate * 0.12);
    const noiseBuffer = audioContext.createBuffer(1, sampleCount, audioContext.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < sampleCount; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    const noise = audioContext.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = audioContext.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(3600 * pitch, audioContext.currentTime);
    filter.frequency.exponentialRampToValueAtTime(500 * pitch, audioContext.currentTime + 0.09);
    const noiseGain = audioContext.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.72, audioContext.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.075);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(audioContext.destination);
    noise.start();
    noise.stop(audioContext.currentTime + 0.08);

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(115 * pitch, audioContext.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(45 * pitch, audioContext.currentTime + 0.09);
    gain.gain.setValueAtTime(volume * 0.5, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.1);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.1);
  } catch (error) {
    console.warn("Audio is unavailable in this browser.", error);
  }
}

function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
}

addEnvironment();
renderCharacterSheet();
player = makePlayer(0);
player.mesh.visible = false;
renderSquad(null);
camera.position.set(0, 4, 14);
camera.lookAt(0, 1, 0);
const vehicleAssetsPromise = loadVehiclePhotos();

document.querySelector("#start-button").addEventListener("click", queueForMatch);
document.querySelector("#cancel-queue").addEventListener("click", () => socket.emit("queue:leave"));
document.querySelector("#mode-normal").addEventListener("click", () => selectMode("normal"));
document.querySelector("#mode-ranked").addEventListener("click", () => selectMode("ranked"));
document.querySelector("#resume-button").addEventListener("click", () => {
  paused = false;
  ui.pause.classList.add("hidden");
  requestPointerLock();
});
document.querySelector("#restart-button").addEventListener("click", stopMatchAndReturn);
document.querySelector("#play-again-button").addEventListener("click", () => {
  ui.result.classList.add("hidden");
  queueForMatch();
});
document.querySelector("#drop-skip").addEventListener("click", skipDrop);
document.querySelector("#pause-button").addEventListener("click", pauseGame);
ui.saveName.addEventListener("click", () => {
  const name = ui.callsign.value.trim();
  if (name.length < 2) {
    toast("CALLSIGNS NEED AT LEAST 2 CHARACTERS");
    return;
  }
  socket.emit("profile:name", { name });
});
document.querySelector("#account-form").addEventListener("submit", submitAccount);
document.querySelector("#account-switch").addEventListener("click", () => {
  setAccountMode(authMode === "login" ? "signup" : "login");
});
document.querySelector("#squad-voice-lobby").addEventListener("click", toggleSquadVoice);
document.querySelector("#squad-voice-hud").addEventListener("click", toggleSquadVoice);
document.querySelector("#logout-button").addEventListener("click", async () => {
  const credentials = readSavedProfile();
  try {
    const response = await fetch(apiUrl("/api/logout"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(credentials),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Sign out failed.");
    clearSavedCredentials();
    clearAllGeneratedArtworkPreviews();
    profile = null;
    setImageGenerationAvailability(imageGenerationAvailable);
    socket.disconnect();
    socket.auth = {};
    document.querySelector("#account-tools").classList.add("hidden");
    showAccountScreen("You have signed out.");
    setAccountMode("login");
  } catch (error) {
    toast(error.message);
  }
});
document.querySelector("#weapon-select").addEventListener("change", (event) => {
  weaponInfo = profile?.weapons?.find((weapon) => weapon.id === event.target.value) || null;
  updateLoadoutPreviews();
  if (profile && weaponInfo) socket.emit("profile:weapon", { weaponId: weaponInfo.id });
});
document.querySelector("#vehicle-select").addEventListener("change", (event) => {
  updateLoadoutPreviews();
  if (profile) socket.emit("profile:vehicle", { vehicleId: Number(event.target.value) });
});
for (const type of GENERATED_ART_TYPES) {
  document.querySelector(`#generate-${type}-art`).addEventListener("click", (event) => {
    generateArtwork(type, event.currentTarget);
  });
}
for (const type of GENERATED_ART_TYPES) {
  document.querySelector(`#generate-${type}-art`).addEventListener("click", (event) => {
    generateArtwork(type, event.currentTarget);
  });
}
document.querySelector("#operator-gender").addEventListener("change", (event) => {
  if (profile) socket.emit("profile:gender", { gender: event.target.value });
});
document.querySelector("#vehicle-button").addEventListener("click", enterVehicle);
document.querySelector("#reload-button").addEventListener("click", reload);
document.querySelector("#fire-button").addEventListener("pointerdown", (event) => {
  event.preventDefault();
  triggerHeld = true;
  firePlayer();
});
document.querySelector("#fire-button").addEventListener("pointerup", () => { triggerHeld = false; });
document.querySelector("#fire-button").addEventListener("pointercancel", () => { triggerHeld = false; });
const moveStick = document.querySelector("#move-stick");
const moveStickKnob = moveStick.querySelector("i");
function updateTouchMove(event) {
  const rect = moveStick.getBoundingClientRect();
  const radius = rect.width * 0.36;
  const x = event.clientX - (rect.left + rect.width / 2);
  const y = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(x, y);
  const scale = distance > radius ? radius / distance : 1;
  const clampedX = x * scale;
  const clampedY = y * scale;
  touchMoveX = clampedX / radius;
  touchMoveY = clampedY / radius;
  moveStickKnob.style.transform = `translate(calc(-50% + ${clampedX}px), calc(-50% + ${clampedY}px))`;
}
moveStick.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  moveStick.setPointerCapture(event.pointerId);
  updateTouchMove(event);
});
moveStick.addEventListener("pointermove", (event) => {
  if (moveStick.hasPointerCapture(event.pointerId)) updateTouchMove(event);
});
function resetTouchMove() {
  touchMoveX = 0;
  touchMoveY = 0;
  moveStickKnob.style.transform = "translate(-50%, -50%)";
}
moveStick.addEventListener("pointerup", resetTouchMove);
moveStick.addEventListener("pointercancel", resetTouchMove);
let aimPointer = null;
let aimX = 0;
let aimY = 0;
canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "touch" || !started || paused) return;
  aimPointer = event.pointerId;
  aimX = event.clientX;
  aimY = event.clientY;
});
window.addEventListener("pointermove", (event) => {
  if (event.pointerId !== aimPointer) return;
  cameraYaw -= (event.clientX - aimX) * 0.006;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + (event.clientY - aimY) * 0.004, -0.12, 0.85);
  aimX = event.clientX;
  aimY = event.clientY;
});
window.addEventListener("pointerup", (event) => {
  if (event.pointerId === aimPointer) aimPointer = null;
});
document.querySelector("#create-squad").addEventListener("click", () => socket.emit("squad:create"));
document.querySelector("#join-squad").addEventListener("click", () => {
  socket.emit("squad:join", { code: document.querySelector("#squad-code").value });
});
document.querySelector("#leave-squad").addEventListener("click", () => socket.emit("squad:leave"));
document.querySelector("#chat-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#chat-input");
  const message = input.value.trim();
  if (!message) return;
  socket.emit("squad:chat", { message });
  input.value = "";
});
document.querySelector("#sound-toggle").addEventListener("click", (event) => {
  soundOn = !soundOn;
  event.currentTarget.textContent = soundOn ? "♫" : "×";
  toast(soundOn ? "SOUND ON" : "SOUND OFF");
});

socket.on("connect", () => {
  ui.online.textContent = "CONNECTED TO WARFRONT";
  updateVoiceUi();
  refreshOnlineCount();
  refreshLeaderboard();
});
socket.on("connect_error", (error) => {
  accountPending = false;
  document.querySelector("#account-submit").disabled = false;
  if (error.message === "AUTH_REQUIRED") {
    clearSavedCredentials();
    clearAllGeneratedArtworkPreviews();
    profile = null;
    setImageGenerationAvailability(imageGenerationAvailable);
    showAccountScreen("Your session expired. Sign in to continue.");
  } else {
    ui.online.textContent = "SERVER UNAVAILABLE · RUN npm start";
    if (profile) showAccountScreen("Could not connect to the server. Please retry.");
    console.error("WARFRONT connection failed.", error);
  }
});
socket.on("disconnect", () => {
  if (voiceEnabled) stopSquadVoice(false);
  ui.online.textContent = "CONNECTION LOST · RECONNECTING";
});
socket.on("auth:error", (payload) => {
  console.error(payload.message);
  clearSavedCredentials();
  clearAllGeneratedArtworkPreviews();
  profile = null;
  setImageGenerationAvailability(imageGenerationAvailable);
  showAccountScreen(payload.message);
});
socket.on("auth:revoked", (payload) => {
  clearSavedCredentials();
  clearAllGeneratedArtworkPreviews();
  profile = null;
  setImageGenerationAvailability(imageGenerationAvailable);
  socket.disconnect();
  showAccountScreen(payload.message || "Your session ended. Sign in again.");
});
socket.on("profile:state", renderProfile);
socket.on("queue:state", (state) => {
  document.querySelector("#cancel-queue").classList.toggle("hidden", !state.queued);
  const label = ui.start.querySelector("#start-button span");
  if (!matchReady) label.textContent = state.queued ? "SEARCHING FOR OPERATORS..." : "FIND A MATCH";
  toast(state.message);
});
socket.on("queue:error", (payload) => toast(payload.message));
socket.on("squad:state", renderSquad);
socket.on("squad:error", (payload) => toast(payload.message));
socket.on("squad:message", (payload) => appendSquadMessage(payload.name, payload.message));
socket.on("voice:peers", (peers) => {
  if (!voiceEnabled || !Array.isArray(peers)) return;
  for (const peer of peers) {
    if (profile?.id < peer.id) startVoiceOffer(peer.id);
  }
});
socket.on("voice:peer-joined", (peer) => {
  if (voiceEnabled && profile?.id < peer.id) startVoiceOffer(peer.id);
});
socket.on("voice:signal", handleVoiceSignal);
socket.on("voice:peer-left", ({ id }) => closeVoicePeer(id));
socket.on("voice:session-ended", () => stopSquadVoice(false));
socket.on("voice:error", (payload) => {
  stopSquadVoice(false);
  toast(payload.message);
});
socket.on("match:started", initializeMatch);
socket.on("match:state", (state) => {
  applyMatchState(state.players, state.alive);
  state.vehicles?.forEach(setVehicleState);
});
socket.on("player:moved", (state) => {
  const remote = remotePlayers.get(state.id);
  if (!remote) return;
  remote.targetX = state.x;
  remote.targetZ = state.z;
  remote.targetYaw = state.yaw;
  remote.vehicleIndex = state.vehicleIndex ?? null;
});
socket.on("player:correction", (position) => {
  if (!player) return;
  player.position.set(position.x, 0, position.z);
  player.mesh.rotation.y = position.yaw;
  player.vehicleIndex = position.vehicleIndex ?? null;
  if (activeVehicle && player.vehicleIndex !== activeVehicle.id) {
    activeVehicle = null;
    player.mesh.visible = true;
  }
  if (player.vehicleIndex !== null) {
    activeVehicle = vehicleModels.get(player.vehicleIndex) || null;
    if (activeVehicle) {
      activeVehicle.mesh.position.set(position.x, 0, position.z);
      activeVehicle.mesh.rotation.y = position.yaw;
      player.mesh.visible = false;
      cameraYaw = position.yaw - Math.PI;
    }
  }
});
socket.on("vehicle:state", (vehicle) => {
  setVehicleState(vehicle);
  updateVehicleButton();
});
socket.on("vehicle:moved", setVehicleState);
socket.on("vehicle:entered", ({ vehicle }) => {
  setVehicleState(vehicle);
  activeVehicle = vehicleModels.get(vehicle.id) || null;
  if (!activeVehicle) return;
  player.vehicleIndex = vehicle.id;
  player.position.set(vehicle.x, 0, vehicle.z);
  player.mesh.visible = false;
  vehicleSpeed = 0;
  cameraYaw = vehicle.yaw - Math.PI;
  updateVehicleButton();
  toast("VEHICLE SECURED — DRIVE WITH W A S D");
});
socket.on("vehicle:exited", (position) => {
  if (activeVehicle) activeVehicle.driverId = null;
  activeVehicle = null;
  player.vehicleIndex = null;
  player.position.set(position.x, 0, position.z);
  player.mesh.rotation.y = position.yaw;
  player.mesh.visible = true;
  updateVehicleButton();
});
socket.on("vehicle:error", (payload) => toast(payload.message));
socket.on("player:shot", (state) => setAmmo(state.ammo, state.reserve));
socket.on("player:ammo", (state) => {
  reloadTimer = 0;
  setAmmo(state.ammo, state.reserve);
  toast("MAGAZINE READY");
});
socket.on("player:damaged", (state) => {
  health = state.health;
  armor = state.armor;
  updateVitals();
  showDamage();
  addFeed(state.attacker, profile?.name || "YOU");
});
socket.on("player:hit", (state) => {
  if (state.shooterId === selfId) showHit();
});
socket.on("player:fired", (state) => {
  if (state.playerId === selfId) return;
  const remote = remotePlayers.get(state.playerId);
  if (!remote || !remote.alive) return;
  const origin = remote.mesh.position.clone().add(new THREE.Vector3(0, 1.48, 0));
  const direction = new THREE.Vector3(state.direction.x, state.direction.y, state.direction.z);
  createBullet(origin, direction, "remote", 0, 0xff7958);
  muzzleFlash(origin.clone().addScaledVector(direction, 0.8), 0xff7047);
  playShot(0.11, 0.78);
});
socket.on("player:eliminated", (state) => {
  const target = state.playerId === selfId ? profile?.name || "YOU" : remotePlayers.get(state.playerId)?.name || "OPERATOR";
  const attacker = state.killerId === selfId ? profile?.name || "YOU" : remotePlayers.get(state.killerId)?.name || "ZONE";
  addFeed(attacker, target);
  if (state.playerId === selfId) {
    health = 0;
    updateVitals();
    player.mesh.visible = false;
    triggerHeld = false;
    toast("ELIMINATED — SPECTATING");
  } else {
    const remote = remotePlayers.get(state.playerId);
    if (remote) remote.alive = false;
  }
});
socket.on("match:ended", handleMatchEnd);
socket.on("match:left", returnToLobby);
socket.on("solo:result", (result) => {
  if (result.profile) renderProfile(result.profile);
  if (result.success) {
    document.querySelector("#result-title").innerHTML = "MISSION<br /><em>COMPLETE</em>";
    document.querySelector("#result-copy").textContent = result.earned
      ? "Mission complete. Your solo record and mission reward have been saved."
      : "Mission complete. This field order was already claimed on your account.";
  } else {
    document.querySelector("#result-title").innerHTML = "MISSION<br /><em>FAILED</em>";
    document.querySelector("#result-copy").textContent = "Mission requirements were not met on the server. Try again.";
  }
});
socket.on("solo:error", (payload) => toast(payload.message));

document.addEventListener("pointerlockchange", () => {
  mouseLocked = document.pointerLockElement === canvas;
  if (!mouseLocked) triggerHeld = false;
  if (!mouseLocked && started && !gameEnded && !paused && document.visibilityState === "visible") {
    paused = true;
    ui.pause.classList.remove("hidden");
  }
});
document.addEventListener("mousemove", (event) => {
  if (!mouseLocked || paused || gameEnded) return;
  cameraYaw -= event.movementX * 0.0024;
  cameraPitch = THREE.MathUtils.clamp(cameraPitch + event.movementY * 0.0018, -0.12, 0.85);
});
document.addEventListener("mousedown", (event) => {
  if (event.button === 0 && mouseLocked) {
    triggerHeld = true;
    firePlayer();
  }
});
document.addEventListener("mouseup", (event) => {
  if (event.button === 0) triggerHeld = false;
});
document.addEventListener("keydown", (event) => {
  keys.add(event.code);
  if (event.code === "KeyR") reload();
  if (event.code === "KeyE") enterVehicle();
  if (event.code === "Escape" && started && !paused && !gameEnded) pauseGame();
  if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => {
  keys.clear();
  triggerHeld = false;
});
window.addEventListener("resize", handleResize);

setAccountMode("login");
selectMode("normal");
if (typeof savedProfile.id === "string" && typeof savedProfile.token === "string") {
  socket.connect();
} else {
  showAccountScreen();
}
if ("serviceWorker" in navigator &&
    (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  navigator.serviceWorker.register("/service-worker.js")
    .catch((error) => console.warn("WARFRONT app install support is unavailable.", error));
}
refreshOnlineCount();
refreshLeaderboard();
setInterval(refreshOnlineCount, 15000);
animate();
vehicleAssetsPromise
  .then((errors) => {
    for (const error of errors) console.error("WARFRONT could not prepare an image asset.", error);
    updateVehicleBillboards();
    renderer.render(scene, camera);
  })
  .catch((error) => console.error("WARFRONT image assets failed to initialize.", error))
  .finally(() => window.dispatchEvent(new Event("warfront:ready")));

function selectMode(mode) {
  if (matchReady || !document.querySelector("#cancel-queue").classList.contains("hidden")) return;
  selectedMode = mode;
  document.querySelector("#mode-normal").classList.toggle("selected", mode === "normal");
  document.querySelector("#mode-ranked").classList.toggle("selected", mode === "ranked");
  document.querySelector("#start-screen").classList.toggle("solo-selected", mode === "normal");
  document.querySelector("#start-button span").textContent = mode === "normal" ? "START SOLO MISSION" : "FIND A MATCH";
  document.querySelector(".squad-panel").classList.toggle("hidden", mode === "normal");
  document.querySelector(".solo-mission-picker").classList.toggle("hidden", mode !== "normal");
  document.querySelector(".name-field").classList.toggle("hidden", mode === "normal");
  if (profile) renderMissions(mode === "normal" ? profile.soloMissions : profile.missions);
}
