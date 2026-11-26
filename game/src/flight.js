// Skyline Courier — arcade flight model.
// Throttle sets target speed, banking turns the heading, pitch trades speed
// for altitude, and fuel + damage turn every sortie into decisions.
import { CONFIG } from './config.js';

export function createFlight(world) {
  const state = {
    x: 0,
    z: 420, // parked just south of the runway threshold
    y: world.runway.height,
    heading: 0, // 0 = north (-z)
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: CONFIG.fuelCapacity,
    damage: 0,
    verticalSpeed: 0,
    onGround: true,
    crashed: false,
    crashReason: '',
    landed: false,
    time: 0,
  };

  function reset(atRunway = true) {
    state.x = 0;
    state.z = atRunway ? world.runway.z + 120 : 0; // on the runway, not past its end
    state.y = world.runway.height;
    state.heading = 0;
    state.pitch = 0;
    state.roll = 0;
    state.speed = 0;
    state.throttle = 0;
    state.fuel = CONFIG.fuelCapacity;
    state.damage = 0;
    state.verticalSpeed = 0;
    state.onGround = true;
    state.crashed = false;
    state.crashReason = '';
    state.landed = false;
    state.time = 0;
    // Clear any screenshot-scene camera override: gameplay uses the
    // standard chase camera.
    state.camBehind = undefined;
    state.camAbove = undefined;
  }

  // inputs: {pitchUp, pitchDown, rollLeft, rollRight, throttleUp, throttleDown,
  //          steer (mouse -1..1), brake}
  // dt in seconds. Returns an event string or ''.
  function update(dt, inputs) {
    if (state.crashed) return '';
    state.time += dt;

    // Throttle.
    if (inputs.throttleUp) state.throttle = Math.min(1, state.throttle + CONFIG.throttleStep * dt);
    if (inputs.throttleDown) state.throttle = Math.max(0, state.throttle - CONFIG.throttleStep * dt);

    // Banking: keys or mouse steer.
    const targetRoll = (inputs.rollRight ? 1 : 0) - (inputs.rollLeft ? 1 : 0) + (inputs.steer || 0);
    const clampedRoll = Math.max(-1, Math.min(1, targetRoll));
    state.roll += (clampedRoll * CONFIG.maxRoll - state.roll) * Math.min(1, dt * 6);

    // Pitch: keys only, eased toward the target.
    const targetPitch = (inputs.pitchDown ? 1 : 0) - (inputs.pitchUp ? 1 : 0);
    state.pitch += (targetPitch * CONFIG.maxPitch - state.pitch) * Math.min(1, dt * 5);

    // Heading follows the bank.
    state.heading += -state.roll * CONFIG.turnRate * dt * Math.min(1, state.speed / CONFIG.cruiseSpeed + 0.25);

    // Speed chases the throttle; climbing bleeds speed, diving gains it.
    const targetSpeed = state.throttle * CONFIG.maxSpeed;
    const climbBleed = Math.max(0, state.pitch) * 14;
    state.speed += ((targetSpeed - climbBleed - state.speed) * Math.min(1, dt * 0.5));
    if (state.speed < 0) state.speed = 0;

    // Vertical speed: pitch + speed gives climb; below min speed the wing stalls.
    const stalling = state.speed < CONFIG.minFlySpeed && !state.onGround;
    let climb = -Math.sin(state.pitch) * state.speed * 0.55;
    if (stalling) climb -= 14;
    if (state.onGround) climb = 0;
    state.verticalSpeed = climb;

    // Move.
    const forwardX = Math.sin(state.heading);
    const forwardZ = -Math.cos(state.heading);
    state.x += forwardX * state.speed * dt;
    state.z += forwardZ * state.speed * dt;
    state.y += climb * dt;

    // Fuel.
    state.fuel -= (CONFIG.fuelBurnBase + CONFIG.fuelBurn * state.throttle) * dt;
    if (state.fuel <= 0) {
      state.fuel = 0;
      state.throttle = 0;
    }

    // Ground contact.
    const ground = world.heightAt(state.x, state.z);
    const nearRunway = Math.abs(state.x - world.runway.x) < world.runway.width / 2 + 4
      && Math.abs(state.z - world.runway.z) < world.runway.length / 2 + 4;
    // Island airstrips count as runways too.
    let nearStrip = false;
    for (const strip of world.strips) {
      if (Math.hypot(state.x - strip.x, state.z - strip.z) < 200) { nearStrip = true; break; }
    }
    const onStrip = nearRunway || nearStrip;
    if (state.y <= ground + 0.5) {
      state.y = ground + 0.5;
      if (state.onGround) {
        // Takeoff happens HERE, on the strip: enough speed and throttle (or
        // a pull-up) lifts off. The hop + nose-up keeps the plane from
        // touching down again on the next frame at high speed.
        if (state.speed > CONFIG.minFlySpeed + 6 && (state.throttle > 0.7 || state.pitch < -0.08)) {
          state.onGround = false;
          state.y = ground + 2;
          state.pitch = -0.12;
          return 'takeoff';
        }
        return '';
      }
      // Touchdown.
      const sink = -state.verticalSpeed;
      if (onStrip && sink <= CONFIG.landingMaxSink && state.speed <= CONFIG.landingMaxSpeed) {
        state.onGround = true;
        state.speed *= 0.94;
        state.landed = true;
        return 'landed';
      }
      // The Kestrel is a seaplane: a gentle water touchdown floats, it does not sink.
      if (ground <= 1 && sink <= 4 && state.speed <= 40) {
        state.onGround = true;
        state.speed *= 0.9;
        state.landed = true;
        return 'landed';
      }
      if (sink > CONFIG.landingMaxSink || state.speed > CONFIG.landingMaxSpeed + 25) {
        state.damage += CONFIG.damagePerHardLanding;
        state.onGround = true;
        state.speed *= 0.5;
        if (state.damage >= 100) {
          state.crashed = true;
          state.crashReason = 'Hard landing — the Kestrel broke apart on touchdown.';
          return 'crashed';
        }
        return 'hard-landing';
      }
      state.crashed = true;
      state.crashReason = ground <= 1
        ? 'Ditched in the sea — the Kestrel is a courier, not a submarine.'
        : 'Flew into the hillside. The Meridian Isles are not forgiving.';
      return 'crashed';
    }

    // Takeoff: enough speed and a little pitch lifts off (also reachable
    // when the plane is just above the ground, e.g. right after a hop).
    if (state.onGround && state.speed > CONFIG.minFlySpeed + 6 && state.pitch < -0.08) {
      state.onGround = false;
      state.pitch = -0.12;
      return 'takeoff';
    }
    if (state.onGround && state.speed > CONFIG.minFlySpeed + 6 && state.throttle > 0.7) {
      state.onGround = false;
      state.pitch = -0.12;
      return 'takeoff';
    }
    return '';
  }

  return { state, reset, update };
}
