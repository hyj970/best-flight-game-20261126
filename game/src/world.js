// Skyline Courier — the Meridian Isles.
// A seeded archipelago: gaussian island bumps over a flat sea, one flattened
// home island with a runway, ring courses, fuel rings, balloons and clouds.
import { CONFIG } from './config.js';
import { makeRng } from './random.js';

export function buildWorld(seed) {
  const rng = makeRng(seed);

  // Islands: {x, z, radius, peak}. The first is the home island.
  const islands = [
    { x: 0, z: 0, radius: 950, peak: 52, name: 'Meridian Field' },
    { x: -1450, z: -1150, radius: 720, peak: 120, name: 'Gull Rock' },
    { x: 1350, z: -1500, radius: 640, peak: 95, name: 'Tern Cay' },
    { x: -900, z: 1500, radius: 800, peak: 150, name: 'Harbour Hill' },
    { x: 1600, z: 1200, radius: 700, peak: 180, name: 'Storm Peak' },
    { x: 300, z: -2400, radius: 560, peak: 70, name: 'Lantern Isle' },
    { x: -2100, z: 400, radius: 620, peak: 110, name: 'Fog Point' },
  ];

  // Gentle rolling noise so no island is a perfect cone.
  const noise = [];
  for (let i = 0; i < 6; i += 1) {
    noise.push({
      ax: rng.range(0.0004, 0.0011),
      az: rng.range(0.0004, 0.0011),
      px: rng.range(0, Math.PI * 2),
      pz: rng.range(0, Math.PI * 2),
      amp: rng.range(2, 6),
    });
  }

  const runway = CONFIG.runway;

  function rawHeight(x, z) {
    let island = 0;
    for (const isl of islands) {
      const dx = x - isl.x;
      const dz = z - isl.z;
      const d2 = dx * dx + dz * dz;
      const sigma = isl.radius * 0.55;
      island += isl.peak * Math.exp(-d2 / (2 * sigma * sigma));
    }
    // Rolling noise only where there is land: the sea stays flat.
    const land = Math.max(0, Math.min(1, island / 15));
    let h = island;
    for (const n of noise) {
      h += land * n.amp * Math.sin(x * n.ax + n.px) * Math.cos(z * n.az + n.pz);
    }
    return h;
  }

  // Island airstrips for the Island Hop mission (flat pads on three isles).
  // Declared before heightAt: heightAt flattens pads around them, and the
  // ring courses below already call heightAt.
  const strips = [
    { x: -1450, z: -1150, name: 'Gull Rock', heading: 0.4 },
    { x: 1350, z: -1500, name: 'Tern Cay', heading: -0.3 },
    { x: -900, z: 1500, name: 'Harbour Hill', heading: 0.2 },
  ];
  for (const strip of strips) strip.h = rawHeight(strip.x, strip.z);

  // Flatten the ground under the runway so landings are fair.
  function heightAt(x, z) {
    let h = rawHeight(x, z);
    const rl = runway.length / 2;
    const rw = runway.width / 2 + 30;
    const along = z - runway.z; // runway runs north-south (heading 0)
    const across = x - runway.x;
    // A long, gently tapering departure corridor past each runway end, so a
    // fresh takeoff has room to climb before the hills rise.
    if (Math.abs(along) < rl + 400 && Math.abs(across) < rw) {
      const edgeX = Math.min(1, (rw - Math.abs(across)) / 30);
      const edgeZ = Math.min(1, (rl + 400 - Math.abs(along)) / 400);
      const blend = Math.min(edgeX, edgeZ);
      h = h * (1 - blend) + runway.height * blend;
    }
    // Flatten a pad around each island airstrip.
    for (const strip of strips) {
      const d = Math.hypot(x - strip.x, z - strip.z);
      if (d < 190) {
        const blend = Math.max(0, Math.min(1, (190 - d) / 60));
        h = h * (1 - blend) + strip.h * blend;
      }
    }
    return h;
  }

  // Ring course: a loop over the isles, each ring facing the course.
  function ringCourse(count, startX, startZ) {
    const rings = [];
    let x = startX;
    let z = startZ;
    let heading = 0;
    for (let i = 0; i < count; i += 1) {
      heading += rng.range(-0.55, 0.55);
      const step = rng.range(420, 620);
      x += Math.sin(heading) * step;
      z -= Math.cos(heading) * step;
      const ground = heightAt(x, z);
      rings.push({
        x,
        z,
        y: Math.max(ground + rng.range(55, 130), 70),
        r: CONFIG.ringRadius,
        index: i,
      });
    }
    return rings;
  }

  const ringRun = ringCourse(8, 0, -700);
  const stormRun = ringCourse(5, 400, -900);
  // A few golden fuel rings hang over open water between the isles.
  const fuelRings = [
    { x: -800, z: -600, y: 95, r: 22, index: 0 },
    { x: 900, z: -400, y: 110, r: 22, index: 1 },
    { x: 0, z: 900, y: 90, r: 22, index: 2 },
    { x: -1400, z: 900, y: 120, r: 22, index: 3 },
  ];

  // Hot-air balloons drift slowly; they are soft obstacles, not scenery.
  const balloons = [];
  for (let i = 0; i < 5; i += 1) {
    balloons.push({
      x: rng.range(-2200, 2200),
      z: rng.range(-2400, 1600),
      y: rng.range(120, 220),
      r: rng.range(14, 20),
      hue: rng.pick(['#d95f4b', '#e8a33d', '#5f8fd9', '#7fb069']),
      drift: rng.range(1.5, 4),
      phase: rng.range(0, Math.PI * 2),
    });
  }

  // Clouds: billboard puffs the renderer draws far away.
  const clouds = [];
  for (let i = 0; i < 26; i += 1) {
    clouds.push({
      x: rng.range(-3200, 3200),
      z: rng.range(-3200, 2600),
      y: rng.range(240, 380),
      size: rng.range(90, 260),
      alpha: rng.range(0.5, 0.85),
    });
  }

  return {
    seed,
    islands,
    runway,
    heightAt,
    ringRun,
    stormRun,
    fuelRings,
    balloons,
    clouds,
    strips,
  };
}
