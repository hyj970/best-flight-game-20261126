// Skyline Courier — keyboard + mouse input.
// Arrow keys / WASD fly the plane; the mouse steers by banking toward the
// cursor; clicks pick menu items. Touch is not a target: desktop Chrome only.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered: keys pressed since the last read()
  let steer = 0; // -1..1 from mouse position
  let mouseX = 0;
  let mouseY = 0;
  let clicked = false;
  let clickX = 0;
  let clickY = 0;

  const KEYMAP = {
    ArrowUp: 'pitchDown',
    KeyW: 'throttleUp',
    ArrowDown: 'pitchUp',
    KeyS: 'throttleDown',
    ArrowLeft: 'rollLeft',
    KeyA: 'rollLeft',
    ArrowRight: 'rollRight',
    KeyD: 'rollRight',
    Space: 'brake',
  };

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (!e.repeat) pressed.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
    const cx = rect.width / 2;
    steer = Math.max(-1, Math.min(1, (mouseX - cx) / (rect.width * 0.32)));
  }
  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    clickX = e.clientX - rect.left;
    clickY = e.clientY - rect.top;
    clicked = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);

  function read() {
    // Snapshot this frame's fresh presses, then clear them: wasPressed is
    // true exactly once per physical key press.
    const snapshot = new Set(pressed);
    pressed.clear();
    const out = {
      pitchUp: false,
      pitchDown: false,
      rollLeft: false,
      rollRight: false,
      throttleUp: false,
      throttleDown: false,
      brake: false,
      steer,
      mouseX,
      mouseY,
    };
    // Pitch: ArrowUp pushes the nose down, ArrowDown pulls up (stick style).
    out.pitchDown = keys.has('ArrowUp');
    out.pitchUp = keys.has('ArrowDown');
    out.rollLeft = keys.has('ArrowLeft') || keys.has('KeyA');
    out.rollRight = keys.has('ArrowRight') || keys.has('KeyD');
    out.throttleUp = keys.has('KeyW');
    out.throttleDown = keys.has('KeyS');
    out.brake = keys.has('Space');
    out.wasPressed = (code) => snapshot.has(code);
    return out;
  }

  function consumeClick() {
    if (!clicked) return null;
    clicked = false;
    return { x: clickX, y: clickY };
  }

  return { read, consumeClick };
}
