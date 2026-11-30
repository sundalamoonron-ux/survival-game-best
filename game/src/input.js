// Keyboard and mouse input for Emberfall: WASD/arrows to move, click to gather or
// fight, E to eat, F to cook, 1-4 to craft, P to pause, R to restart.
export function createInput(canvas) {
  const input = {
    up: false,
    down: false,
    left: false,
    right: false,
    mouseX: 0,
    mouseY: 0,
    clicked: false,
    clickX: 0,
    clickY: 0,
    pressedKeys: new Set(),
  };
  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };
  window.addEventListener('keydown', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) {
      input[dir] = true;
      event.preventDefault();
    }
    if (!event.repeat) input.pressedKeys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    const dir = KEYMAP[event.code];
    if (dir) input[dir] = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.clickY = (event.clientY - rect.top) * (canvas.height / rect.height);
    input.clicked = true;
  });
  return input;
}

/** Consume a one-shot key press (true once, then cleared). */
export function consumeKey(input, code) {
  if (!input.pressedKeys.has(code)) return false;
  input.pressedKeys.delete(code);
  return true;
}

/** Consume a mouse click (true once, then cleared). */
export function consumeClick(input) {
  if (!input.clicked) return null;
  input.clicked = false;
  return { x: input.clickX, y: input.clickY };
}
