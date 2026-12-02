// input.js — keyboard and mouse, turned into one driving input per frame.
// Keys are read from a live set, so every control responds at once.
export function createInput() {
  const keys = new Set();
  const state = {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
    // Edge-triggered actions, consumed by main.js once per press.
    pressed: new Set(),
    mouse: { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 },
  };

  function codeOf(e) {
    return e.code;
  }

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) state.pressed.add(e.code);
    keys.add(e.code);
    sync();
  }

  function onKeyUp(e) {
    keys.delete(e.code);
    sync();
  }

  function sync() {
    state.up = keys.has('ArrowUp') || keys.has('KeyW');
    state.down = keys.has('ArrowDown') || keys.has('KeyS');
    state.left = keys.has('ArrowLeft') || keys.has('KeyA');
    state.right = keys.has('ArrowRight') || keys.has('KeyD');
    state.handbrake = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  function onMouseMove(e) {
    state.mouse.x = e.clientX;
    state.mouse.y = e.clientY;
  }

  function onMouseDown(e) {
    state.mouse.clicked = true;
    state.mouse.clickX = e.clientX;
    state.mouse.clickY = e.clientY;
  }

  function attach(target) {
    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('mousemove', onMouseMove);
    target.addEventListener('mousedown', onMouseDown);
  }

  function driveInput() {
    return {
      throttle: state.up ? 1 : 0,
      brake: state.down ? 1 : 0,
      steer: (state.left ? -1 : 0) + (state.right ? 1 : 0),
      handbrake: state.handbrake,
    };
  }

  function takePressed() {
    const out = state.pressed;
    state.pressed = new Set();
    return out;
  }

  function takeClick() {
    const c = state.mouse.clicked;
    state.mouse.clicked = false;
    return c ? { x: state.mouse.clickX, y: state.mouse.clickY } : null;
  }

  return { state, attach, driveInput, takePressed, takeClick, codeOf };
}
