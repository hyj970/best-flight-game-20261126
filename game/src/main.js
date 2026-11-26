// Skyline Courier — game loop and states.
// Title -> flying -> complete / crashed. Screenshot mode (?shot=...) renders
// one frozen frame and stops, so headless captures are deterministic.
import { CONFIG } from './config.js';
import { buildWorld } from './world.js';
import { createFlight } from './flight.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { MISSION_DEFS, createMission } from './missions.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 1);

const world = buildWorld(seed);
const flight = createFlight(world);
const input = createInput(canvas);
const audio = createAudio();
const render = createRenderer(canvas, world);

let mission = null;
let state = 'title'; // title | flying | complete | crashed
let selected = 0;
let score = 0;
let time = 0;
let last = performance.now();
let storm = 0;

function startMission(index) {
  const def = MISSION_DEFS[index];
  mission = createMission(def, world, flight);
  flight.reset(true);
  mission.start(0);
  score = 0;
  time = 0;
  storm = 0;
  state = 'flying';
  audio.unlock();
}

function drawFrame() {
  const cam = render.cameraFor(flight);
  const s = flight.state;
  const stormLevel = mission && mission.id === 'storm-courier' ? mission.storm : storm;
  render.drawSky(cam, time, stormLevel);
  render.drawClouds(cam);
  render.drawTerrain(cam);
  render.drawStrip(cam, world.runway, true);
  for (const strip of world.strips) render.drawStrip(cam, strip, false);
  if (mission) {
    for (const ring of mission.rings || []) {
      render.drawRing(cam, ring, ring.passed, false, time);
    }
    // Next-ring beacon: an arrow at the screen edge when the ring is off-frame.
    const next = mission.rings && mission.rings[mission.nextRing];
    if (next && state === 'flying') {
      const p = render.project(cam, next.x, next.y, next.z);
      if (!p || p.x < 40 || p.x > canvas.width - 40 || p.y < 60 || p.y > canvas.height - 60) {
        const ang = Math.atan2((p ? p.y : canvas.height / 2) - canvas.height / 2, (p ? p.x : canvas.width / 2) - canvas.width / 2);
        const ax = canvas.width / 2 + Math.cos(ang) * (canvas.width / 2 - 60);
        const ay = canvas.height / 2 + Math.sin(ang) * (canvas.height / 2 - 80);
        const ctx = canvas.getContext('2d');
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = '#ff8c42';
        ctx.beginPath();
        ctx.moveTo(14, 0);
        ctx.lineTo(-10, -10);
        ctx.lineTo(-10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
  for (const fr of world.fuelRings) {
    const passed = mission ? mission.fuelRingsPassed.has(fr.index) : false;
    if (!passed) render.drawRing(cam, fr, false, true, time);
  }
  render.drawBalloons(cam, time);
  render.drawPlane(flight, time);
  render.drawRain(time, stormLevel);
  if (state === 'flying' || state === 'complete' || state === 'crashed') {
    if (mission) {
      render.drawHUD(flight, mission, score, time);
      render.drawFlash(mission.message, time, mission.messageAt);
    }
  }
  if (state === 'title') render.drawTitle(MISSION_DEFS, selected);
  if (state === 'complete') {
    render.drawCenterText(['SORTIE COMPLETE'], `Score ${score} — press R to fly again`);
  }
  if (state === 'crashed') {
    render.drawCenterText(['CRASHED'], `${s.crashReason}  Press R to fly again`);
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  const inp = input.read();

  if (state === 'title') {
    if (inp.wasPressed('Digit1') || inp.wasPressed('Numpad1')) startMission(0);
    else if (inp.wasPressed('Digit2') || inp.wasPressed('Numpad2')) startMission(1);
    else if (inp.wasPressed('Digit3') || inp.wasPressed('Numpad3')) startMission(2);
    else if (inp.wasPressed('ArrowUp')) selected = (selected + MISSION_DEFS.length - 1) % MISSION_DEFS.length;
    else if (inp.wasPressed('ArrowDown')) selected = (selected + 1) % MISSION_DEFS.length;
    else if (inp.wasPressed('Enter')) startMission(selected);
    const click = input.consumeClick();
    if (click) {
      const baseY = canvas.height * 0.42 + 44;
      for (let i = 0; i < MISSION_DEFS.length; i += 1) {
        if (Math.abs(click.y - baseY - i * 44) < 22 && Math.abs(click.x - canvas.width / 2) < 330) {
          startMission(i);
          break;
        }
      }
    }
    // Idle camera: slow drift over the home island.
    flight.state.heading = Math.sin(time * 0.05) * 0.3;
    flight.state.y = world.runway.height;
  } else if (state === 'flying') {
    if (inp.wasPressed('KeyM')) audio.toggle();
    if (inp.wasPressed('KeyP') || inp.wasPressed('Escape')) {
      state = 'paused';
    } else {
      // Storm gusts push the heading around.
      const gust = mission && mission.id === 'storm-courier' ? mission.storm : 0;
      const event = flight.update(dt, inp);
      if (gust > 0) flight.state.heading += Math.sin(time * 1.7) * gust * 0.12 * dt;
      if (event === 'takeoff') audio.thump();
      if (event === 'landed') audio.thump();
      if (event === 'hard-landing') audio.thump();
      if (event === 'crashed') {
        audio.crash();
        state = 'crashed';
      }
      if (mission) {
        mission.update(dt, time, flight, audio);
        score = mission.score;
        if (mission.done) state = 'complete';
        if (mission.failed && !flight.state.crashed) state = 'crashed';
      }
      audio.setEngine(flight.state.throttle, !flight.state.onGround || flight.state.speed > 5);
    }
  } else if (state === 'paused') {
    if (inp.wasPressed('KeyP') || inp.wasPressed('Escape') || inp.wasPressed('Enter')) state = 'flying';
  } else if (inp.wasPressed('KeyR')) {
    state = 'title';
    flight.reset(true);
    mission = null;
    score = 0;
    time = 0;
  }

  drawFrame();
  requestAnimationFrame(tick);
}

function init() {
  canvas.width = 1280;
  canvas.height = 800;
  if (shotName) {
    // Deterministic single frame: stage the scene, render once, stop.
    const staged = stageShot(shotName, world, flight, mission || createMission(MISSION_DEFS[0], world, flight));
    mission = staged.mission;
    if (mission) score = mission.score;
    state = shotName === 'title' ? 'title' : 'flying';
    time = shotName === 'fly' ? 42 : shotName === 'ring' ? 96 : shotName === 'land' ? 130 : 8;
    if (shotName === 'title') selected = 0;
    drawFrame();
    document.title = `Skyline Courier — shot ${shotName}`;
    return;
  }
  flight.reset(true);
  requestAnimationFrame(tick);
}

init();
