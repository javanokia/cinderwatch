import type * as THREE from 'three';

export type ColorTuple = [number, number, number];
export type Vec4Tuple = [number, number, number, number];
export type Vec2Tuple = [number, number];
export type Vec3Tuple = [number, number, number];

export interface Rng {
  (): number;
  range: (a: number, b: number) => number;
  int: (a: number, b: number) => number;
  pick: <T>(arr: readonly T[]) => T;
  sign: () => 1 | -1;
  chance: (p: number) => boolean;
}

export type BiomeKey = 'ashen' | 'frost' | 'fen' | 'ember' | 'dunes';
export type TowerKind = 'archer' | 'bombard' | 'spire' | 'guard';
export type TowerBranch = 'ranger' | 'musketeer' | 'paladin' | 'barbarian' | 'arcane' | 'sorcerer' | 'bertha' | 'tesla';
export type UpgradeCategory = 'archer' | 'barracks' | 'mage' | 'artillery' | 'meteor' | 'hero';
export type GameMode = 'campaign' | 'endless';
export type DamageType = 'physical' | 'magic' | 'true';
export type SpellId = 'meteor' | 'reinforce';

export interface FloatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  t: number;
  dur: number;
  scale?: number;
}

export interface FallingMeteor {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  dur: number;
  r: number;
  dmg: number;
}

export interface BurnZone {
  x: number;
  y: number;
  z: number;
  r: number;
  t: number;
  dps: number;
  tick: number;
}

export interface SpellSlot {
  id: SpellId;
  cd: number;
  maxCd: number;
  active: number;
}
export type GamePhase = 'play' | 'clear' | 'defeat' | 'victory' | 'crumble' | 'rise';
export type TreeKind = 'tree' | 'pine' | 'willow' | 'charred' | 'palm';

export interface WeatherConfig {
  n: Vec2Tuple;
  velA: Vec3Tuple;
  swayA: Vec2Tuple;
  sizeA: Vec2Tuple;
  colA: Vec4Tuple;
  alA: Vec3Tuple;
  yA: Vec2Tuple;
  velB: Vec3Tuple;
  swayB: Vec2Tuple;
  sizeB: Vec2Tuple;
  colB: Vec4Tuple;
  alB: Vec3Tuple;
  yB: Vec2Tuple;
  amb: Vec3Tuple;
}

export interface BiomeConfig {
  key: BiomeKey;
  col: Record<string, number>;
  strata: number[];
  hemi: [number, number, number];
  moon: [number, number];
  fill: [number, number];
  moonPos: Vec3Tuple;
  clear: Vec3Tuple;
  mistAmb: Vec3Tuple;
  mist: Vec4Tuple;
  sky: Vec3Tuple;
  lift: Vec3Tuple;
  sat: number;
  expo: number;
  sprAmb: Vec3Tuple;
  cover: Vec4Tuple;
  coverCol: Vec3Tuple;
  coverP: Vec4Tuple;
  wat: Vec4Tuple;
  watA: Vec3Tuple;
  watB: Vec3Tuple;
  fall: Vec4Tuple;
  fallA: Vec3Tuple;
  fallB: Vec3Tuple;
  spray: 'water' | 'lava' | 'none';
  relief: Vec4Tuple;
  puddles: number;
  ponds: number;
  sway: number;
  wind: number;
  beacon?: number;
  bankGlow?: number;
  vein?: number;
  wx: WeatherConfig;
  mobs: Record<string, number>;
  early: Record<string, number>;
  boss: string[];
  tints: Record<string, ColorTuple>;
  wispHex: number;
  trees: Array<[TreeKind, number, number, number]>;
  stumps: number;
  rocks: number;
  tufts: number;
  webs: number;
}

export interface LayoutPad {
  x: number;
  z: number;
  s: number;
  side: number;
  cov: number;
}

export interface StreamCross {
  i: number;
  j: number;
  s: number;
  x: number;
  z: number;
  rel: number;
  ra: number;
}

export interface LayoutResult {
  seed: number;
  pts: Vec2Tuple[];
  L: number;
  cave: { x: number; z: number };
  gate: { x: number; z: number };
  kx: number;
  stream: Vec2Tuple[];
  cross: StreamCross;
  streamFront: boolean;
  pads: LayoutPad[];
  mirrored: boolean;
}

export interface Pad {
  x: number;
  z: number;
  s: number;
  cov: number;
  y: number;
  y0: number;
  face: number;
  tower: TowerEntity | null;
}

export interface Pond {
  x: number;
  z: number;
  r: number;
  y: number;
}

export interface FallInfo {
  x: number;
  y: number;
  z: number;
  ox: number;
  oz: number;
  w: number;
  ext: number;
  v0: number;
}

export interface BoardFire {
  x: number;
  y: number;
  z: number;
  size: number;
  type?: string;
  fx?: Partial<FlameInstance>;
}

export interface EnvLightSource {
  x: number;
  y: number;
  z: number;
  c: number;
  I: number;
  d: number;
  flick?: number;
}

export interface BoardPiece {
  mesh: THREE.Mesh;
  cx: number;
  cy: number;
  cz: number;
  kind: string;
  t: number;
  delay: number;
  spin: THREE.Vector3;
  vy?: number;
  dusted?: boolean;
  set?: boolean;
}

export interface Board {
  seed: number;
  index: number;
  lay: LayoutResult;
  L: number;
  n: number;
  px: Float32Array;
  pz: Float32Array;
  py: Float32Array;
  tx: Float32Array;
  tz: Float32Array;
  ax: Float32Array;
  az: Float32Array;
  pads: Pad[];
  kx: number;
  zc: number;
  keepY: number;
  heightAt: (x: number, z: number) => number;
  hAt: (x: number, z: number) => number;
  topAt: (x: number, z: number) => number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  chunks: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  structs: any[];
  fires: BoardFire[];
  glows: unknown[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  chunkAt: (x: number, z: number) => any;
  rng: Rng;
  sd: number;
  bio: BiomeConfig;
  ponds: Pond[];
  env: EnvLightSource[];
  dRoadAt: (x: number, z: number) => number;
  dStrAt: (x: number, z: number) => number;
  cross: StreamCross;
  ci0: number;
  wlc: number;
  swl: Float32Array;
  SP: Vec2Tuple[];
  fallAt: FallInfo | null;
  mirrored: boolean;
  put: (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    T: any,
    x: number,
    z: number,
    o?: {
      y?: number;
      dy?: number;
      ry?: number;
      r?: Vec3Tuple;
      s?: number;
      tint?: ColorTuple;
      ao?: Vec3Tuple | null;
    }
  ) => void;
  bridge?: { x: number; z: number; y: number };
  beacon: { x: number; y: number; z: number };
  gate: { x: number; y: number; z: number };
  cave: { x: number; y: number; z: number; s: number };
  pieces: BoardPiece[];
  group: THREE.Group;
  caster: THREE.Mesh;
  casterTris: number;
  casterAll: number;
  soupsDone?: boolean;
  flames?: FlameInstance[];
  beaconFlame?: FlameInstance;
  igniteAt?: number;
  lit?: boolean;
}

export interface FlameInstance {
  x: number;
  y: number;
  z: number;
  size: number;
  r: number;
  g: number;
  b: number;
  embers: number;
  glow: number;
  on: number;
  seed: number;
  acc: number;
  layers: number;
  alive: boolean;
  smoke: number;
  sacc?: number;
}

export interface TowerEmitter {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  I: number;
  range: number;
  on: number;
  alive: boolean;
  seed: number;
  spot: boolean;
  dx: number;
  dz: number;
  fl: number;
  _spot: number;
}

export interface TowerDef {
  icon: string;
  cost: Vec3Tuple;
  range: Vec3Tuple;
  minRange?: number;
  dmg: Vec3Tuple;
  splash?: Vec3Tuple;
  jumps?: Vec3Tuple;
  slow?: Vec3Tuple;
  slowT?: Vec3Tuple;
  n?: Vec3Tuple;
  hp?: Vec3Tuple;
  rate: Vec3Tuple;
  air: boolean;
  ground: boolean;
  light: Vec3Tuple;
}

export interface TowerMounts {
  flame?: Vec3Tuple | null;
  flameSize?: number;
  flame2?: Vec3Tuple | null;
  top: number;
  archers?: Vec3Tuple[];
  gun?: Vec3Tuple;
  gunLen?: number;
  gunR?: number;
  crystal?: Vec3Tuple;
  crystalS?: number;
  shards?: number;
  rings?: boolean;
  lightAt?: Vec3Tuple;
  door?: Vec3Tuple;
}

export interface TowerEntity {
  pad: Pad;
  kind: TowerKind;
  idx: number;
  lvl: number;
  def: TowerDef;
  x: number;
  y: number;
  z: number;
  yaw: number;
  cs: number;
  sn: number;
  spent: number;
  state: 'build' | 'upgrade' | 'active' | 'gone';
  bt: number;
  cool: number;
  kills: number;
  dealt: number;
  alive: boolean;
  recent: number;
  group: THREE.Group;
  mounts: TowerMounts;
  em: TowerEmitter;
  men: Footman[];
  stun?: number;
  range: number;
  rallyX: number;
  rallyZ: number;
  rallyS: number;
  branch?: TowerBranch | null;
  w: (l: Vec3Tuple, out: { x?: number; y?: number; z?: number }) => { x: number; y: number; z: number };
  setRally?: (x: number, z: number) => void;
  specialize?: (branch: TowerBranch) => boolean;
  upgrade: () => boolean;
  sell: () => void;
  update: (dt: number) => void;
  clearModel: (keepLights: boolean) => void;
  dispose: () => void;
}

export interface MonsterDef {
  hp: number;
  spd: number;
  rad: number;
  mass: number;
  bounty: number;
  lives: number;
  hitH: number;
  top: number;
  dmg: number;
  atkT: number;
  eye: ColorTuple;
  scale: number;
  death: string;
  blade?: boolean;
  cat?: 'swarm' | 'armor' | 'air';
  hop?: Vec2Tuple;
  split?: [string, number];
  armor?: number;
  physArmor: number;
  magicRes: number;
  fly?: boolean;
  alt?: Vec2Tuple;
  flap?: number;
  frenzy?: number;
  slip?: boolean;
  explode?: { r: number; dmg: number; men: number };
  ghost?: Vec2Tuple;
  glow?: number;
  aura?: Vec2Tuple;
  summon?: { type: string; n: number; every: number; max: number; hp: number };
  regen?: number;
  slowRes?: number;
  boss?: boolean;
  stomp?: { every: number; r: number; stun: number };
  enrage?: Vec2Tuple;
  tint?: ColorTuple;
}

export interface Monster {
  type: string;
  def: MonsterDef;
  hp: number;
  maxHp: number;
  s: number;
  lat: number;
  home: number;
  lane: number;
  laneT?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  ph: number;
  mv: number;
  vf: number;
  spdNow: number;
  spdMul: number;
  slowT: number;
  slowF: number;
  shredT: number;
  shredF: number;
  poisonT: number;
  poisonDps: number;
  rootT: number;
  flash: number;
  flinch: number;
  atk: number;
  cd: number;
  foe: Footman | null;
  prog: number;
  vis: boolean;
  dead: boolean;
  dying: number;
  ks: number;
  kl: number;
  hop: number;
  rad: number;
  mass: number;
  hitH: number;
  scale: number;
  fly: boolean;
  torch: boolean;
  flame: FlameInstance | null;
  tint: ColorTuple | null;
  men: number;
  struck: boolean;
  step: number;
  alive: boolean;
  lI: number;
  lCol?: number;
  glowL?: boolean;
  lx: number;
  ly: number;
  lz: number;
  lseed: number;
  vx: number;
  vz: number;
  pop: number;
  haste: number;
  hitAt: number;
  beat: number;
  eth: boolean;
  gT: number;
  cast: number;
  sumN: number;
  sumT: number;
  stT: number;
  rage: boolean;
  alt?: number;
  side?: number;
  endT?: number;
  _tx?: number;
  _tz?: number;
  _x0?: number;
  _z0?: number;
  _ls?: number;
  // Rigging transient flags
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  weapon?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  shield?: any;
  wScale?: number;
  shamble?: boolean;
  heavy?: boolean;
  claw?: boolean;
  staff?: boolean;
  hood?: boolean;
  robe?: boolean;
  drum?: boolean;
  standard?: boolean;
  keg?: boolean;
  wraps?: boolean;
  crown?: boolean;
}

export interface Footman {
  isMan: true;
  tower: TowerEntity | null;
  slot: number;
  rallyS?: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  ph: number;
  mv: number;
  atk: number;
  flinch: number;
  flash: number;
  hp: number;
  maxHp: number;
  dmg: number;
  rad: number;
  mass: number;
  s: number;
  lat: number;
  onRoad: boolean;
  state: 'march' | 'ready';
  target: Monster | null;
  cd: number;
  torch: boolean;
  gone: boolean;
  dead: boolean;
  vf: number;
  scale: number;
  struck: boolean;
  alive: boolean;
  lI: number;
  lCol?: number;
  lx: number;
  ly: number;
  lz: number;
  lseed: number;
  flame: FlameInstance | null;
  leave: boolean;
  lvlUp: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  weapon: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  shield: any;
  wScale?: number;
  age: number;
  foes: number;
  hitAt?: number;
  tempLife?: number;
  isReinforce?: boolean;
  _ls?: number;
}

export interface ArrowProjectile {
  x0: number;
  y0: number;
  z0: number;
  tx: number;
  ty: number;
  tz: number;
  t: number;
  T: number;
  m: Monster;
  dmg: number;
  tower: TowerEntity;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  arc: number;
  dmgType?: DamageType;
  pierce?: number;
  shred?: number;
  crit?: boolean;
  alive: boolean;
  lI: number;
  lCol: number;
  lx: number;
  ly: number;
  lz: number;
  lseed: number;
  ember: number;
  _ls?: number;
}

export interface ShellProjectile {
  x0: number;
  y0: number;
  z0: number;
  tx: number;
  ty: number;
  tz: number;
  t: number;
  T: number;
  dmg: number;
  splash: number;
  tower: TowerEntity;
  x: number;
  y: number;
  z: number;
  sm: number;
  arc: number;
  dmgType?: DamageType;
  pierce?: number;
  shred?: number;
}

export interface WavePreviewItem {
  type: string;
  count: number;
}

export interface StuckArrow {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  life: number;
}

export interface HeroState {
  isHero: true;
  x: number;
  y: number;
  z: number;
  yaw: number;
  ph: number;
  mv: number;
  atk: number;
  flinch: number;
  flash: number;
  hp: number;
  maxHp: number;
  dmg: number;
  armor: number;
  lvl: number;
  xp: number;
  nextXp: number;
  rad: number;
  scale: number;
  alive: boolean;
  dead: boolean;
  respawnT: number;
  skillCd: number;
  skillMaxCd: number;
  hitAt: number;
  rallyX: number;
  rallyZ: number;
  rallyS: number;
  target: Monster | null;
  struck: boolean;
  cd: number;
  torch: boolean;
  flame: FlameInstance | null;
  weapon: unknown;
  shield: unknown;
  wScale: number;
  lI: number;
  lx: number;
  ly: number;
  lz: number;
  lseed: number;
  foes: number;
  onRoad: boolean;
  s: number;
  lat: number;
  vf: number;
  helm?: boolean;
  plate?: boolean;
  crown?: boolean;
  tint?: ColorTuple | null;
}

export interface HealthBar {
  x: number;
  y: number;
  z: number;
  f: number;
  boss: boolean;
  man: boolean;
  hero?: boolean;
  monsterType?: string | null;
  physArmor?: number;
  magicRes?: number;
}

export interface WaveQueueEntry {
  t: number;
  type: string;
  hpMul: number;
}

export interface GameState {
  B: Board;
  t: number;
  gold: number;
  lives: number;
  maxLives: number;
  wave: number;
  slain: number;
  totalSlain: number;
  level: number;
  run: number;
  towers: TowerEntity[];
  mons: Monster[];
  men: Footman[];
  arrows: ArrowProjectile[];
  shells: ShellProjectile[];
  stuck: StuckArrow[];
  hbars: HealthBar[];
  phase: GamePhase;
  press: number;
  bountyMul: number;
  dmgMul: number;
  waveKills: number;
  waveLeaks: number;
  leaks: number;
  leakTypes: Record<string, number>;
  slowmo: number;
  bossDown: boolean;
  queue: WaveQueueEntry[];
  waveT: number;
  nextIn: number;
  spawning: boolean;
  bossWave: boolean;
  bossAlive: boolean;
  k: number;
  phaseT: number;
  banner: string | null;
  started: boolean;
  timeScale: number;
  trickle: number;
  trickleN: number;
  clearT: number;
  paused: boolean;
  speed: number;
  best: number;
  seen: Record<string, number>;
  boardSeed: number;
  boardIndex: number;
  advance?: boolean;
  padCov?: number | null;
  nextQueue: WaveQueueEntry[];
  floats: FloatText[];
  spells: Record<SpellId, SpellSlot>;
  meteors: FallingMeteor[];
  burnZones: BurnZone[];
  selectedMonster: Monster | null;
  mode: GameMode;
  stageIdx: number;
  stageWaves: number;
  stageStars: number[];
  upgrades: Record<UpgradeCategory, number>;
  endlessUnlocked: boolean;
  hero: HeroState | null;
  victoryStars: number;
}

export interface CameraState {
  yaw: number;
  elev: number;
  dist: number;
  x: number;
  y: number;
  z: number;
  zoom: number;
  fx: number;
  fz: number;
  sx: number;
  sz: number;
  man: boolean;
  mx: number;
  mz: number;
  mzoom: number;
  base: number;
  aspect: number;
  autoFollow: boolean;
  za: { to: number; px: number; py: number; rate?: number } | null;
}

export interface RendererState {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  cam: THREE.OrthographicCamera;
  canvas: HTMLCanvasElement;
  dw: number;
  dh: number;
  dpr: number;
  iw: number;
  ih: number;
  quality: number;
  maxW: number;
  tiltShift: boolean;
  bloom: boolean;
  manualQuality: boolean;
  cssW: number;
  cssH: number;
  safe: [number, number, number, number];
  lite: number;
  mobile: boolean;
  opt: boolean;
  viewH: number;
  viewW: number;
  fitW: number;
  fitTall: number;
  shiftY: number;
  hudTop: number;
  px: number;
  frameDt: number;
  fpsText: string;
  focusZ: number;
  dofScale: number;
  dofD: number;
  fade: number;
  exposure: number;
  rt: Record<string, THREE.WebGLRenderTarget>;
  mats: Record<string, THREE.ShaderMaterial>;
  fsScene: THREE.Scene;
  fsCam: THREE.OrthographicCamera;
  fsMesh: THREE.Mesh;
  NL: number;
  lightPos: THREE.Vector3[];
  lightCol: THREE.Vector3[];
}

export interface CinderwatchDebugApi {
  G: GameState;
  R: RendererState;
  CAM: CameraState;
  UI: unknown;
  LT: unknown;
  FX: unknown;
  AI: unknown;
  UIX: unknown;
  MON: Record<string, MonsterDef>;
  MAT: Record<string, THREE.Material>;
  lock?: [number, number, number?];
  step: (rdt: number) => void;
  setPhase: (p: GamePhase) => void;
  spawnMonster: (type: string, o?: { hpMul?: number; s?: number; lat?: number; spdMul?: number; radMul?: number; pop?: number }) => Monster;
  hitMonster: (m: Monster, dmg: number, kind: string, dx: number, dz: number, tower: TowerEntity | null) => boolean;
  tick: (dt: number, render?: boolean) => void;
  bench: (n?: number) => number;
  build: (i: number, kind: TowerKind, lvl?: number) => string | undefined;
  actions?: Record<string, unknown>;
  balance?: {
    DATA: unknown;
    patchBalance: (patch: unknown) => unknown;
    resetBalance: () => unknown;
  };
}

declare global {
  interface Window {
    __cw?: CinderwatchDebugApi;
  }
}
