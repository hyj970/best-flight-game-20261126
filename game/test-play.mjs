// Headless gameplay smoke test (Node, no browser): exercises the real
// flight + mission modules the way main.js drives them.
import { buildWorld } from './src/world.js';
import { createFlight } from './src/flight.js';
import { MISSION_DEFS, createMission } from './src/missions.js';

const world = buildWorld(1);
const flight = createFlight(world);
const s = flight.state;
let failures = 0;
function check(name, ok) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failures += 1;
}

// --- 1. Takeoff: full throttle from the runway, lift off ---
const mission = createMission(MISSION_DEFS[0], world, flight);
mission.start(0);
flight.reset(true);
check('starts on runway, onGround', s.onGround && Math.abs(s.z - (world.runway.z + 120)) < 1);
let event = '';
for (let i = 0; i < 600; i += 1) {
  event = flight.update(1 / 60, { throttleUp: true });
  if (event === 'takeoff') break;
}
check('takes off under full throttle', event === 'takeoff' && !s.onGround && s.speed > 24);
check('takes off while still on the runway', event === 'takeoff' && Math.abs(s.z - world.runway.z) < world.runway.length / 2);
// A player pulls up after takeoff (ArrowDown) and climbs clear of the hills.
check('climbs away after takeoff', (() => { for (let i = 0; i < 180; i += 1) flight.update(1 / 60, { pitchUp: true }); return s.y > world.runway.height + 25 && !s.crashed; })());
check('fuel burns', s.fuel < 100);

// --- 2. Ring pass: fly through ring 0 ---
const ring = world.ringRun[0];
const dx = ring.x - s.x;
const dz = ring.z - s.z;
s.heading = Math.atan2(dx, -dz);
s.x = ring.x;
s.z = ring.z;
s.y = ring.y;
s.speed = 60;
s.onGround = false;
mission.update(0.5, 1, flight, { ring() {}, chime() {}, thump() {}, crash() {}, engine() {} });
check('ring 0 passes, score 100', mission.score === 100 && mission.nextRing === 1);

// --- 3. Fuel ring: fly through a golden ring, fuel rises ---
const fr = world.fuelRings[0];
s.x = fr.x;
s.z = fr.z + 10;
s.y = fr.y;
const fuelBefore = s.fuel;
mission.update(0.5, 2, flight, { ring() {}, chime() {}, thump() {}, crash() {}, engine() {} });
check('fuel ring refuels', s.fuel > fuelBefore);

// --- 4. Landing: gentle touchdown on the home runway ---
// Hold a shallow descent (pitch re-set each step, as a player holding the
// key would) from just above the runway.
s.x = 0;
s.z = world.runway.z + 160;
s.y = world.runway.height + 2;
s.heading = 0;
s.speed = 30;
s.throttle = 0.35; // hold flying speed: no throttle means stall and a hard drop
s.verticalSpeed = -1;
s.onGround = false;
s.pitch = 0;
s.roll = 0;
event = '';
for (let i = 0; i < 600 && !event; i += 1) {
  s.pitch = 0.08;
  event = flight.update(1 / 60, {});
}
check('gentle touchdown lands, not crashes', event === 'landed' && s.onGround && !s.crashed);

// --- 5. Crash: a slow, shallow dive into the hillside east of the runway
// (off any strip, gentle sink) ends the sortie.
s.onGround = false;
s.x = 500;
s.z = 0;
s.y = world.heightAt(500, 0) + 10;
s.speed = 20;
s.throttle = 0.25; // hold speed: without it the wing stalls and drops hard
s.heading = 0;
s.verticalSpeed = -2;
s.pitch = 0.2;
s.crashed = false;
s.crashReason = '';
event = '';
for (let i = 0; i < 600 && !event; i += 1) {
  s.pitch = 0.2;
  event = flight.update(1 / 60, {});
}
check('hard impact crashes', event === 'crashed' && s.crashed);

// --- 6. Mission completion: pass all rings ---
const m2 = createMission(MISSION_DEFS[0], world, flight);
m2.start(0);
flight.reset(true);
const audio = { ring() {}, chime() {}, thump() {}, crash() {}, engine() {} };
for (const r of world.ringRun) {
  s.x = r.x;
  s.z = r.z + 5;
  s.y = r.y;
  s.speed = 60;
  s.onGround = false;
  m2.update(0.5, 3, flight, audio);
}
check('all 8 rings complete the mission', m2.done && m2.score >= 1300);
check('mission bonus included', m2.score > 800);

console.log(failures === 0 ? 'ALL GAMEPLAY TESTS PASSED' : `${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
