// Skyline Courier — deterministic screenshot scenes.
// ?shot=title|fly|ring|land&seed=1 stages one frozen frame per shot so the
// screenshots are real renders of the game's own code, never composites.
export function stageShot(shot, world, flight, mission) {
  const s = flight.state;
  const ring = world.ringRun[0];

  if (shot === 'title') {
    // Parked on the runway: the standard chase camera, the Kestrel large
    // at the bottom of the frame under the menu, runway and isles ahead.
    flight.reset(true);
    s.heading = 0;
    return { mission: null, storm: 0 };
  }

  if (shot === 'fly') {
    // Mid-flight: 180 m up, cruising toward the first ring, islands below.
    flight.reset(false);
    s.x = -120;
    s.z = -350;
    s.y = 185;
    s.heading = 0.12;
    s.speed = 58;
    s.throttle = 0.72;
    s.fuel = 82;
    s.onGround = false;
    s.pitch = -0.06;
    s.roll = 0.12;
    mission.start(0);
    return { mission, storm: 0 };
  }

  if (shot === 'ring') {
    // A heartbeat from the first ring: it fills the frame.
    flight.reset(false);
    const approach = 95;
    s.x = ring.x - Math.sin(0.1) * approach;
    s.z = ring.z + Math.cos(0.1) * approach;
    s.y = ring.y;
    s.heading = 0.1;
    s.speed = 62;
    s.throttle = 0.8;
    s.fuel = 74;
    s.onGround = false;
    s.pitch = -0.02;
    mission.start(0);
    return { mission, storm: 0 };
  }

  if (shot === 'land') {
    // Final approach to Meridian Field from the south, over open water:
    // low, slow, runway dead ahead, sea below, home island rising behind it.
    flight.reset(false);
    s.x = 6;
    s.z = world.runway.z + 1160;
    s.y = 55;
    s.heading = 0;
    s.speed = 38;
    s.throttle = 0.35;
    s.fuel = 46;
    s.onGround = false;
    s.pitch = 0.06;
    mission.start(0);
    return { mission, storm: 0 };
  }

  return { mission: null, storm: 0 };
}
