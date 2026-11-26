// Skyline Courier — the three sorties.
// Ring Run: thread eight rings over the isles. Island Hop: land on three
// island strips and come home. Storm Courier: five rings in worsening weather
// on a tight tank. Each mission tracks its own progress and score.
import { CONFIG } from './config.js';

function dist3(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export const MISSION_DEFS = [
  {
    id: 'ring-run',
    name: 'Ring Run',
    blurb: 'Thread 8 rings over the isles — fast and clean',
  },
  {
    id: 'island-hop',
    name: 'Island Hop',
    blurb: 'Land on 3 island strips, then come home',
  },
  {
    id: 'storm-courier',
    name: 'Storm Courier',
    blurb: '5 rings through a storm on a tight tank',
  },
];

export function createMission(def, world, flight) {
  const state = {
    id: def.id,
    name: def.name,
    blurb: def.blurb,
    startedAt: 0,
    score: 0,
    done: false,
    failed: false,
    nextRing: 0,
    rings: [],
    stripsDone: 0,
    targetStrip: 0,
    returnedHome: false,
    storm: 0,
    fuelRingsPassed: new Set(),
    message: '',
    messageAt: 0,
  };

  function start(now) {
    state.startedAt = now;
    state.score = 0;
    state.done = false;
    state.failed = false;
    state.nextRing = 0;
    state.stripsDone = 0;
    state.targetStrip = 0;
    state.returnedHome = false;
    state.storm = 0;
    state.fuelRingsPassed = new Set();
    if (def.id === 'ring-run') state.rings = world.ringRun.map((r) => ({ ...r, passed: false }));
    if (def.id === 'storm-courier') {
      state.rings = world.stormRun.map((r) => ({ ...r, passed: false }));
      flight.state.fuel = 70;
    }
    if (def.id === 'island-hop') {
      flight.state.fuel = CONFIG.fuelCapacity;
    }
  }

  function flash(message, now) {
    state.message = message;
    state.messageAt = now;
  }

  function objectiveText() {
    if (state.done) return 'SORTIE COMPLETE';
    if (def.id === 'ring-run') return `Rings ${state.nextRing}/8 — next ring ahead`;
    if (def.id === 'storm-courier') return `Rings ${state.nextRing}/5 — storm rising`;
    if (def.id === 'island-hop') {
      if (state.targetStrip < world.strips.length) {
        return `Land on ${world.strips[state.targetStrip].name} (${state.stripsDone}/3)`;
      }
      return 'Return home — land on Meridian Field';
    }
    return '';
  }

  // Called every frame while flying. Returns nothing; sets done/failed and score.
  function update(dt, now, flight, audio) {
    const s = flight.state;
    if (state.done || state.failed) return;

    // Fuel rings refill in every mission.
    for (const fr of world.fuelRings) {
      if (state.fuelRingsPassed.has(fr.index)) continue;
      if (dist3(s, fr) < fr.r) {
        state.fuelRingsPassed.add(fr.index);
        s.fuel = Math.min(CONFIG.fuelCapacity, s.fuel + CONFIG.fuelRingRefill);
        state.score += 25;
        flash('FUEL +34', now);
        if (audio) audio.chime();
      }
    }

    if (def.id === 'ring-run' || def.id === 'storm-courier') {
      if (def.id === 'storm-courier') {
        state.storm = Math.min(1, (now - state.startedAt) / 90);
      }
      const ring = state.rings[state.nextRing];
      if (ring && dist3(s, ring) < ring.r * 0.95) {
        ring.passed = true;
        state.nextRing += 1;
        state.score += CONFIG.ringScore;
        flash(`RING ${state.nextRing}/${state.rings.length}  +100`, now);
        if (audio) audio.chime();
        if (state.nextRing >= state.rings.length) {
          const elapsed = now - state.startedAt;
          const bonus = CONFIG.missionBonus + Math.max(0, Math.round(600 - elapsed) * CONFIG.timeBonusPerSecond);
          state.score += bonus;
          state.done = true;
          flash(`SORTIE COMPLETE  +${bonus}`, now);
        }
      }
    }

    if (def.id === 'island-hop') {
      if (s.onGround && s.landed) {
        if (state.targetStrip < world.strips.length) {
          const strip = world.strips[state.targetStrip];
          const d = Math.hypot(s.x - strip.x, s.z - strip.z);
          if (d < 220) {
            state.stripsDone += 1;
            state.targetStrip += 1;
            state.score += CONFIG.landingScore;
            flash(`LANDED ${strip.name}  +250`, now);
            if (audio) audio.thump();
          }
        } else if (!state.returnedHome) {
          const d = Math.hypot(s.x - world.runway.x, s.z - world.runway.z);
          if (d < 260) {
            state.returnedHome = true;
            const elapsed = now - state.startedAt;
            const bonus = CONFIG.missionBonus + Math.max(0, Math.round(900 - elapsed) * CONFIG.timeBonusPerSecond);
            state.score += bonus;
            state.done = true;
            flash(`HOME SAFE  +${bonus}`, now);
          }
        }
      }
    }

    // Out of fuel over water or terrain ends the sortie (the plane glides down).
    if (s.fuel <= 0 && !s.onGround && s.y < 12) {
      state.failed = true;
    }
    if (s.crashed) state.failed = true;
  }

  // Return the live state object itself (not a spread copy): start() and
  // update() mutate this same object, so rings, score, storm and done stay
  // visible to the renderer and the game loop. A spread copy would freeze
  // them at their initial values and the rings would never draw.
  return Object.assign(state, { start, update, objectiveText, flash });
}
