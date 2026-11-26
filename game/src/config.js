// Skyline Courier — configuration.
// One place for every tunable number: physics, world scale, scoring, palette.
export const CONFIG = {
  // World (metres). The sea is y = 0; terrain rises from it.
  worldSize: 7000,
  seaLevel: 0,

  // Flight model.
  maxSpeed: 92, // m/s at full throttle
  cruiseSpeed: 55,
  minFlySpeed: 18, // below this the wing stops flying
  maxPitch: 0.42, // radians, nose up/down
  maxRoll: 0.9, // radians of bank
  turnRate: 0.55, // heading change per second at full bank
  climbRate: 16, // m/s of climb at full pitch + speed
  throttleStep: 0.55, // per second of key held
  fuelCapacity: 100,
  fuelBurn: 1.35, // per second at full throttle (plus a base drain)
  fuelBurnBase: 0.12,
  fuelRingRefill: 34,
  damagePerHardLanding: 34,
  landingMaxSink: 6.5, // m/s vertical speed allowed on touchdown
  landingMaxSpeed: 48, // m/s ground speed allowed on touchdown

  // Runway (home island, Meridian Field).
  runway: { x: 0, z: -160, heading: 0, length: 420, width: 26, height: 8 },

  // Rings.
  ringRadius: 26,

  // Scoring.
  ringScore: 100,
  landingScore: 250,
  missionBonus: 500,
  timeBonusPerSecond: 2,

  // Camera (chase view, metres behind / above the plane).
  cameraBehind: 16,
  cameraAbove: 5.5,

  // Rendering.
  viewDistance: 2600,
  fogStart: 900,
  fogEnd: 2500,

  // Palette.
  sky: {
    zenith: '#2f6fd0',
    mid: '#7fb2e8',
    horizon: '#d9e9f7',
    dawnZenith: '#3a4a8f',
    dawnMid: '#e8907c',
    dawnHorizon: '#ffd9a0',
  },
  water: { deep: '#14507e', shallow: '#2e86b8', sparkle: '#bfe6ff' },
  sand: '#e8d29a',
  grass: ['#5d9b4a', '#6fae57', '#4f8a3e'],
  rock: '#8a7f72',
  snow: '#f4f7fa',
  runwayAsphalt: '#3c3f45',
  runwayLine: '#f5f2e8',
};
