// Skyline Courier — all drawing: sky, pseudo-3D terrain, runway, rings,
// balloons, clouds, the Kestrel herself, and the HUD. Canvas 2D only.
import { CONFIG } from './config.js';

const TAU = Math.PI * 2;

function parseColor(c) {
  if (c.startsWith('rgb')) {
    return c.slice(4, -1).split(',').map((v) => Number(v.trim()));
  }
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

function mixColor(a, b, t) {
  const pa = parseColor(a);
  const pb = parseColor(b);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function createRenderer(canvas, world) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const focal = (H / 2) / Math.tan((70 * Math.PI) / 360); // ~70 deg vertical fov

  // Camera state, recomputed each frame from the flight state.
  function cameraFor(flight) {
    const s = flight.state;
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    const behind = s.camBehind ?? CONFIG.cameraBehind;
    const above = s.camAbove ?? CONFIG.cameraAbove;
    const camX = s.x - fx * behind;
    const camZ = s.z - fz * behind;
    const camY = s.y + above;
    // Look at a point ahead of the plane, slightly below it: the view tilts down.
    const lookX = s.x + fx * 60;
    const lookZ = s.z + fz * 60;
    const lookY = s.y - 3;
    const tilt = Math.atan2(camY - lookY, 60);
    return {
      x: camX, y: camY, z: camZ,
      heading: s.heading,
      tilt,
      horizonY: H / 2 - tilt * focal,
    };
  }

  function project(cam, wx, wy, wz) {
    const dx = wx - cam.x;
    const dy = wy - cam.y;
    const dz = wz - cam.z;
    const sinH = Math.sin(cam.heading);
    const cosH = Math.cos(cam.heading);
    // Camera space: forward = (sin h, 0, -cos h), right = (cos h, 0, sin h).
    const cz = dx * sinH - dz * cosH;
    const cx = dx * cosH + dz * sinH;
    if (cz < 3) return null;
    return {
      x: W / 2 + (cx / cz) * focal,
      y: cam.horizonY - (dy / cz) * focal,
      cz,
    };
  }

  function fogFactor(cz) {
    const t = (cz - CONFIG.fogStart) / (CONFIG.fogEnd - CONFIG.fogStart);
    return Math.max(0, Math.min(1, t));
  }

  function terrainColor(h, wx, wz, cz) {
    // Smooth palette stops by height, blended with a gentle rolling
    // variation — no hard bands, no checkerboard.
    const stops = [
      [-2, CONFIG.water.deep],
      [0.6, CONFIG.water.shallow],
      [3, CONFIG.sand],
      [8, '#60a24e'],
      [20, '#4f8a3e'],
      [48, '#8a8478'],
      [62, '#a09a8e'],
      [78, CONFIG.snow],
    ];
    let base;
    if (h <= stops[0][0]) base = stops[0][1];
    else if (h >= stops[stops.length - 1][0]) base = stops[stops.length - 1][1];
    else {
      let i = 0;
      while (i < stops.length - 2 && h > stops[i + 1][0]) i += 1;
      const a = stops[i];
      const b = stops[i + 1];
      const t = (h - a[0]) / (b[0] - a[0]);
      base = mixColor(a[1], b[1], t * t * (3 - 2 * t));
    }
    const v = 0.5 + 0.5 * Math.sin(wx * 0.021 + 1.7) * Math.sin(wz * 0.017 + 0.6);
    const shaded = mixColor(base, '#000000', (1 - v) * 0.04);
    return mixColor(shaded, CONFIG.sky.horizon, fogFactor(cz) * 0.75);
  }

  function drawSky(cam, time, storm) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (storm > 0.3) {
      g.addColorStop(0, '#3d4a63');
      g.addColorStop(0.45, '#6d7a90');
      g.addColorStop(0.62, '#aab2bd');
    } else {
      g.addColorStop(0, CONFIG.sky.zenith);
      g.addColorStop(0.45, CONFIG.sky.mid);
      g.addColorStop(0.62, CONFIG.sky.horizon);
    }
    g.addColorStop(0.62, CONFIG.sky.horizon);
    g.addColorStop(1, '#cfe3f2');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Sun: fixed bearing relative to the heading so it stays put in the world.
    const sunBearing = 0.8; // radians from north
    const rel = sunBearing - cam.heading;
    const sunX = W / 2 + Math.sin(rel) * W * 0.55;
    const sunY = cam.horizonY - H * 0.22;
    if (sunX > -80 && sunX < W + 80) {
      const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
      sg.addColorStop(0, 'rgba(255,244,200,0.95)');
      sg.addColorStop(0.25, 'rgba(255,226,150,0.55)');
      sg.addColorStop(1, 'rgba(255,226,150,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(sunX - 90, sunY - 90, 180, 180);
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 22, 0, TAU);
      ctx.fill();
    }
    void time;
  }

  function drawClouds(cam) {
    for (const c of world.clouds) {
      const p = project(cam, c.x, c.y, c.z);
      if (!p || p.cz > CONFIG.viewDistance) continue;
      const scale = focal / p.cz;
      const w = c.size * scale;
      if (w < 4) continue;
      ctx.fillStyle = `rgba(255,255,255,${c.alpha * (1 - fogFactor(p.cz) * 0.6)})`;
      for (const [ox, oy, r] of [[-0.35, 0.05, 0.42], [0, -0.08, 0.55], [0.38, 0.06, 0.4]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * w, p.y + oy * w, r * w, r * w * 0.55, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawTerrain(cam) {
    const rows = 34;
    const cols = 56;
    const halfFov = 1.15; // tan of the horizontal half-angle: covers the edges
    const near = 28;
    const far = CONFIG.viewDistance;
    // Far to near so nearer ground paints over farther ground.
    for (let i = rows - 1; i >= 0; i -= 1) {
      const t0 = i / rows;
      const t1 = (i + 1) / rows;
      const cz0 = near * Math.pow(far / near, t0);
      const cz1 = near * Math.pow(far / near, t1);
      const hw0 = cz0 * halfFov;
      const hw1 = cz1 * halfFov;
      for (let j = 0; j < cols; j += 1) {
        const u0 = j / cols;
        const u1 = (j + 1) / cols;
        // Camera-space corners -> world space.
        const corners = [];
        let ok = true;
        for (const [u, cz, hw] of [[u0, cz0, hw0], [u1, cz0, hw0], [u1, cz1, hw1], [u0, cz1, hw1]]) {
          const cx = (u * 2 - 1) * hw;
          const wx = cam.x + Math.cos(cam.heading) * cx + Math.sin(cam.heading) * cz;
          const wz = cam.z + Math.sin(cam.heading) * cx - Math.cos(cam.heading) * cz;
          const wy = world.heightAt(wx, wz);
          const p = project(cam, wx, wy, wz);
          if (!p) { ok = false; break; }
          corners.push(p);
        }
        if (!ok) continue;
        const mcx = (corners[0].x + corners[2].x) / 2;
        const mcz = (cz0 + cz1) / 2;
        const wxm = cam.x + Math.cos(cam.heading) * ((u0 + u1 - 1) * hw0) + Math.sin(cam.heading) * mcz;
        const wzm = cam.z + Math.sin(cam.heading) * ((u0 + u1 - 1) * hw0) - Math.cos(cam.heading) * mcz;
        const hm = world.heightAt(wxm, wzm);
        ctx.fillStyle = terrainColor(hm, wxm, wzm, mcz);
        ctx.beginPath();
        ctx.moveTo(corners[0].x, corners[0].y);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(corners[k].x, corners[k].y);
        ctx.closePath();
        ctx.fill();
        void mcx;
      }
    }
  }

  function drawStrip(cam, strip, isHome) {
    const r = world.runway;
    const len = isHome ? r.length : 300;
    const wid = isHome ? r.width : 20;
    const h = isHome ? r.height : world.heightAt(strip.x, strip.z);
    const hx = isHome ? r.x : strip.x;
    const hz = isHome ? r.z : strip.z;
    const hd = isHome ? r.heading : strip.heading;
    const dx = Math.sin(hd);
    const dz = -Math.cos(hd);
    const px = Math.cos(hd);
    const pz = Math.sin(hd);
    const corners = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const wx = hx + dx * a * (len / 2) + px * b * (wid / 2);
      const wz = hz + dz * a * (len / 2) + pz * b * (wid / 2);
      const p = project(cam, wx, h + 0.4, wz);
      if (!p) return;
      corners.push(p);
    }
    ctx.fillStyle = CONFIG.runwayAsphalt;
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let k = 1; k < 4; k += 1) ctx.lineTo(corners[k].x, corners[k].y);
    ctx.closePath();
    ctx.fill();
    // Centreline dashes.
    ctx.fillStyle = CONFIG.runwayLine;
    for (let d = -len / 2 + 20; d < len / 2 - 10; d += 40) {
      const pts = [];
      let ok = true;
      for (const [a, b] of [[-1, -0.12], [1, -0.12], [1, 0.12], [-1, 0.12]]) {
        const wx = hx + dx * (d + a * 12) + px * b * wid;
        const wz = hz + dz * (d + a * 12) + pz * b * wid;
        const p = project(cam, wx, h + 0.6, wz);
        if (!p) { ok = false; break; }
        pts.push(p);
      }
      if (!ok) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < 4; k += 1) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawRing(cam, ring, passed, isFuel, time) {
    const p = project(cam, ring.x, ring.y, ring.z);
    if (!p || p.cz > CONFIG.viewDistance) return;
    const radius = (ring.r / p.cz) * focal;
    if (radius < 3) return;
    const pulse = 1 + 0.06 * Math.sin(time * 3 + ring.index);
    const rr = radius * pulse;
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, 1 - fogFactor(p.cz));
    ctx.lineWidth = Math.max(2, rr * 0.09);
    ctx.strokeStyle = passed ? '#39d353' : isFuel ? '#ffc93d' : '#ff8c42';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, rr * 0.03);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, rr * 0.82, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawBalloons(cam, time) {
    for (const b of world.balloons) {
      const bob = Math.sin(time * 0.5 + b.phase) * 3;
      const p = project(cam, b.x, b.y + bob, b.z);
      if (!p || p.cz > CONFIG.viewDistance) continue;
      const r = (b.r / p.cz) * focal;
      if (r < 2) continue;
      ctx.fillStyle = b.hue;
      ctx.beginPath();
      ctx.arc(p.x, p.y - r * 0.4, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#5a4632';
      ctx.fillRect(p.x - r * 0.28, p.y + r * 0.55, r * 0.56, r * 0.5);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.5, p.y + r * 0.3);
      ctx.lineTo(p.x - r * 0.28, p.y + r * 0.55);
      ctx.moveTo(p.x + r * 0.5, p.y + r * 0.3);
      ctx.lineTo(p.x + r * 0.28, p.y + r * 0.55);
      ctx.stroke();
    }
  }

  function drawPlane(flight, time) {
    const s = flight.state;
    const cam = cameraFor(flight);
    const p = project(cam, s.x, s.y, s.z);
    const px = p ? p.x : W / 2;
    const py = p ? p.y : H * 0.6;
    const scale = p ? Math.max(0.35, Math.min(1.6, focal * 0.011 / Math.max(8, p.cz) * 16)) : 1;
    // Chase view: the plane is 16 m ahead of the camera, so draw it large.
    const size = 150 * (p ? Math.min(1.4, 260 / Math.max(60, p.cz * 16)) : 1);
    void scale;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s.roll * 0.9);
    const k = size / 150;
    ctx.scale(k, k);
    // Propeller blur (nose, top of the drawing — the plane points away).
    ctx.fillStyle = 'rgba(220,230,240,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -78, 26, 5, 0, 0, TAU);
    ctx.fill();
    // Wings (seen from behind-above).
    const wingGrad = ctx.createLinearGradient(0, -10, 0, 30);
    wingGrad.addColorStop(0, '#f7f3e8');
    wingGrad.addColorStop(1, '#d8d2bd');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-78, 6);
    ctx.quadraticCurveTo(-40, -14, -8, -2);
    ctx.lineTo(8, -2);
    ctx.quadraticCurveTo(40, -14, 78, 6);
    ctx.quadraticCurveTo(40, 16, 8, 12);
    ctx.lineTo(-8, 12);
    ctx.quadraticCurveTo(-40, 16, -78, 6);
    ctx.closePath();
    ctx.fill();
    // Orange wing tips.
    ctx.fillStyle = '#e8722a';
    ctx.beginPath();
    ctx.moveTo(-78, 6);
    ctx.quadraticCurveTo(-62, -6, -52, -4);
    ctx.lineTo(-52, 8);
    ctx.quadraticCurveTo(-62, 12, -78, 6);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(78, 6);
    ctx.quadraticCurveTo(62, -6, 52, -4);
    ctx.lineTo(52, 8);
    ctx.quadraticCurveTo(62, 12, 78, 6);
    ctx.closePath();
    ctx.fill();
    // Fuselage (receding away from the viewer).
    const fus = ctx.createLinearGradient(0, -70, 0, 55);
    fus.addColorStop(0, '#2f7f8f');
    fus.addColorStop(0.55, '#3f9db0');
    fus.addColorStop(1, '#2a6b7c');
    ctx.fillStyle = fus;
    ctx.beginPath();
    ctx.moveTo(-13, 52);
    ctx.quadraticCurveTo(-15, -20, -7, -72);
    ctx.quadraticCurveTo(0, -80, 7, -72);
    ctx.quadraticCurveTo(15, -20, 13, 52);
    ctx.quadraticCurveTo(0, 58, -13, 52);
    ctx.closePath();
    ctx.fill();
    // Cabin windows.
    ctx.fillStyle = '#bfe6ff';
    ctx.beginPath();
    ctx.ellipse(0, -52, 7, 12, 0, 0, TAU);
    ctx.fill();
    // Tail fin + stabiliser.
    ctx.fillStyle = '#e8722a';
    ctx.beginPath();
    ctx.moveTo(-4, 48);
    ctx.lineTo(-4, 22);
    ctx.lineTo(0, 14);
    ctx.lineTo(4, 22);
    ctx.lineTo(4, 48);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f7f3e8';
    ctx.beginPath();
    ctx.moveTo(-26, 46);
    ctx.lineTo(26, 46);
    ctx.lineTo(18, 54);
    ctx.lineTo(-18, 54);
    ctx.closePath();
    ctx.fill();
    // Navigation lights.
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(-78, 6, 3.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#34c759';
    ctx.beginPath();
    ctx.arc(78, 6, 3.5, 0, TAU);
    ctx.fill();
    // Gentle bob.
    void time;
    ctx.restore();
  }

  function drawCompass(cam, heading) {
    const cx = W / 2;
    const cy = 34;
    ctx.save();
    ctx.fillStyle = 'rgba(10,25,40,0.55)';
    roundRect(cx - 170, cy - 16, 340, 32, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const points = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
    const deg = ((heading * 180) / Math.PI % 360 + 360) % 360;
    for (const [d, label] of points) {
      let diff = ((d - deg + 540) % 360) - 180;
      const x = cx + diff * 1.4;
      if (Math.abs(diff) > 115) continue;
      ctx.fillText(label, x, cy);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(x - 0.5, cy + 9, 1, 5);
      ctx.fillStyle = '#fff';
    }
    ctx.fillStyle = '#ffc93d';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 14);
    ctx.lineTo(cx - 5, cy - 22);
    ctx.lineTo(cx + 5, cy - 22);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function gauge(x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(10,25,40,0.55)';
    roundRect(x, y, w, h, 5);
    ctx.fill();
    ctx.fillStyle = color;
    const iw = Math.max(0, (w - 6) * Math.max(0, Math.min(1, frac)));
    if (iw > 0) {
      roundRect(x + 3, y + 3, iw, h - 6, 3);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + w + 8, y + h / 2);
  }

  function drawHUD(flight, mission, score, time) {
    const s = flight.state;
    const altFt = Math.round(s.y * 3.281);
    const spdKt = Math.round(s.speed * 1.944);
    const hdg = Math.round(((s.heading * 180) / Math.PI % 360 + 360) % 360);
    ctx.save();
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    // Top-left instruments.
    ctx.fillStyle = 'rgba(10,25,40,0.55)';
    roundRect(14, 14, 196, 74, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.fillText(`ALT  ${altFt.toLocaleString()} ft`, 26, 32);
    ctx.fillText(`SPD  ${spdKt} kt`, 26, 56);
    ctx.fillText(`HDG  ${String(hdg).padStart(3, '0')}°`, 26, 78);
    drawCompass(cameraFor(flight), s.heading);
    // Top-right mission panel.
    ctx.fillStyle = 'rgba(10,25,40,0.55)';
    roundRect(W - 264, 14, 250, 74, 10);
    ctx.fill();
    ctx.fillStyle = '#ffc93d';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(mission.name, W - 252, 32);
    ctx.fillStyle = '#fff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(mission.objectiveText(), W - 252, 56);
    ctx.fillText(`SCORE  ${score}`, W - 252, 78);
    // Bottom-left gauges.
    gauge(14, H - 66, 150, 14, s.throttle, '#39d353', 'THR');
    gauge(14, H - 42, 150, 14, s.fuel / CONFIG.fuelCapacity, s.fuel < 25 ? '#ff3b30' : '#ffc93d', 'FUEL');
    // Bottom-right clock.
    ctx.fillStyle = 'rgba(10,25,40,0.55)';
    roundRect(W - 150, H - 66, 136, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const mm = String(Math.floor(time / 60)).padStart(2, '0');
    const ss = String(Math.floor(time % 60)).padStart(2, '0');
    ctx.fillText(`TIME ${mm}:${ss}`, W - 138, H - 42);
    // Warnings.
    const warnings = [];
    if (s.fuel < 25 && s.fuel > 0) warnings.push('LOW FUEL');
    if (s.fuel <= 0) warnings.push('OUT OF FUEL');
    if (!s.onGround && s.speed < CONFIG.minFlySpeed) warnings.push('STALL — NOSE DOWN, ADD POWER');
    if (s.damage > 0) warnings.push(`DAMAGE ${Math.round(s.damage)}%`);
    if (warnings.length && Math.floor(time * 2) % 2 === 0) {
      ctx.fillStyle = '#ff3b30';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(warnings.join('  •  '), W / 2, 96);
    }
    ctx.restore();
  }

  function drawTitle(missionList, selected) {
    ctx.fillStyle = 'rgba(8,20,36,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('SKYLINE COURIER', W / 2, H * 0.24);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd9a0';
    ctx.fillText('A courier seaplane over the Meridian Isles — fly the rings, mind the fuel.', W / 2, H * 0.24 + 38);
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('CHOOSE A SORTIE  —  press 1, 2 or 3, or click', W / 2, H * 0.42);
    missionList.forEach((m, i) => {
      const y = H * 0.42 + 44 + i * 44;
      const isSel = i === selected;
      ctx.fillStyle = isSel ? 'rgba(255,201,61,0.9)' : 'rgba(10,25,40,0.6)';
      roundRect(W / 2 - 330, y - 19, 660, 38, 9);
      ctx.fill();
      ctx.fillStyle = isSel ? '#1a2a3a' : '#fff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText(`${i + 1}.  ${m.name} — ${m.blurb}`, W / 2, y);
    });
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('W / S throttle   •   Arrow keys pitch & bank   •   mouse steers   •   Space airbrake   •   M sound   •   pull up after takeoff!', W / 2, H * 0.42 + 44 + missionList.length * 44 + 26);
    ctx.restore();
  }

  function drawRain(time, intensity) {
    if (intensity <= 0.05) return;
    ctx.save();
    ctx.strokeStyle = `rgba(200,215,235,${0.35 * intensity})`;
    ctx.lineWidth = 1;
    const count = Math.floor(140 * intensity);
    for (let i = 0; i < count; i += 1) {
      const seed = i * 97.13;
      const x = ((seed * 1.7 + time * 320) % (W + 40)) - 20;
      const y = ((seed * 2.3 + time * 900) % (H + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8 * intensity, y + 22 * intensity);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFlash(text, now, at) {
    if (!text || now - at > 3) return;
    ctx.save();
    ctx.fillStyle = 'rgba(10,25,40,0.6)';
    const w = ctx.measureText(text).width + 40;
    roundRect(W / 2 - w / 2, 120, w, 40, 9);
    ctx.fill();
    ctx.fillStyle = '#ffc93d';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, 140);
    ctx.restore();
  }

  function drawCenterText(lines, sub) {
    ctx.save();
    ctx.fillStyle = 'rgba(8,20,36,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    lines.forEach((line, i) => ctx.fillText(line, W / 2, H * 0.4 + i * 56));
    if (sub) {
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillStyle = '#ffd9a0';
      ctx.fillText(sub, W / 2, H * 0.4 + lines.length * 56 + 20);
    }
    ctx.restore();
  }

  return {
    cameraFor,
    project,
    drawSky,
    drawClouds,
    drawTerrain,
    drawStrip,
    drawRing,
    drawBalloons,
    drawPlane,
    drawHUD,
    drawRain,
    drawFlash,
    drawTitle,
    drawCenterText,
  };
}
