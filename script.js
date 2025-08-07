// Tetris Mobile - Vanilla JS + Canvas + WebAudio + PWA
// Works on desktop and mobile. No external assets required.

/* ------------------ Constants ------------------ */
const COLS = 10;
const ROWS = 20;
const CELL = 24; // canvas scale units
const DROP_INTERVAL_START = 1000; // ms
const LINES_PER_LEVEL = 10;

const COLORS = {
  I: "#22d3ee",
  J: "#60a5fa",
  L: "#f59e0b",
  O: "#fbbf24",
  S: "#34d399",
  T: "#a78bfa",
  Z: "#f472b6",
  G: "#1f2937" // grid
};

// Tetromino definitions using rotation states (0,1,2,3)
const SHAPES = {
  I: [
    [[0,0,0,0],
     [1,1,1,1],
     [0,0,0,0],
     [0,0,0,0]],
    [[0,0,1,0],
     [0,0,1,0],
     [0,0,1,0],
     [0,0,1,0]],
    [[0,0,0,0],
     [0,0,0,0],
     [1,1,1,1],
     [0,0,0,0]],
    [[0,1,0,0],
     [0,1,0,0],
     [0,1,0,0],
     [0,1,0,0]],
  ],
  J: [
    [[1,0,0],
     [1,1,1],
     [0,0,0]],
    [[0,1,1],
     [0,1,0],
     [0,1,0]],
    [[0,0,0],
     [1,1,1],
     [0,0,1]],
    [[0,1,0],
     [0,1,0],
     [1,1,0]],
  ],
  L: [
    [[0,0,1],
     [1,1,1],
     [0,0,0]],
    [[0,1,0],
     [0,1,0],
     [0,1,1]],
    [[0,0,0],
     [1,1,1],
     [1,0,0]],
    [[1,1,0],
     [0,1,0],
     [0,1,0]],
  ],
  O: [
    [[1,1],
     [1,1]],
    [[1,1],
     [1,1]],
    [[1,1],
     [1,1]],
    [[1,1],
     [1,1]],
  ],
  S: [
    [[0,1,1],
     [1,1,0],
     [0,0,0]],
    [[0,1,0],
     [0,1,1],
     [0,0,1]],
    [[0,0,0],
     [0,1,1],
     [1,1,0]],
    [[1,0,0],
     [1,1,0],
     [0,1,0]],
  ],
  T: [
    [[0,1,0],
     [1,1,1],
     [0,0,0]],
    [[0,1,0],
     [0,1,1],
     [0,1,0]],
    [[0,0,0],
     [1,1,1],
     [0,1,0]],
    [[0,1,0],
     [1,1,0],
     [0,1,0]],
  ],
  Z: [
    [[1,1,0],
     [0,1,1],
     [0,0,0]],
    [[0,0,1],
     [0,1,1],
     [0,1,0]],
    [[0,0,0],
     [1,1,0],
     [0,1,1]],
    [[0,1,0],
     [1,1,0],
     [1,0,0]],
  ]
};

const SCORES = { single: 100, double: 300, triple: 500, tetris: 800 };

/* ------------------ State ------------------ */
const boardCanvas = document.getElementById('board');
const nextCanvas = document.getElementById('next');
const ctx = boardCanvas.getContext('2d');
const nctx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');

boardCanvas.width = COLS * CELL;
boardCanvas.height = ROWS * CELL;

let grid, current, nextPiece, bag = [];
let score = 0, lines = 0, level = 1;
let dropInterval = DROP_INTERVAL_START;
let lastDrop = 0;
let paused = false;
let gameOver = false;

/* ------------------ Audio (Korobeiniki via WebAudio) ------------------ */
let audioCtx = null;
let gainNode = null;
let isMuted = false;
let musicStarted = false;

// Korobeiniki theme (A-type) simplified sequence
// Frequencies (Hz) and durations (seconds)
const melody = (() => {
  const A4=440; const Bb4=466.16; const B4=493.88; const C5=523.25; const Db5=554.37; const D5=587.33;
  const Eb5=622.25; const E5=659.25; const F5=698.46; const Gb5=739.99; const G5=783.99; const Ab5=830.61; const A5=880;
  // Roughly matches the main hook; kept short and looped.
  const q = 0.22, e = 0.11; // quarter and eighth durations
  return [
    [E5,e],[B4,e],[C5,e],[D5,e],[C5,e],[B4,e],[A4,q],
    [A4,e],[C5,e],[E5,q],[D5,e],[C5,e],[B4,q],
    [C5,e],[D5,e],[E5,e],[C5,e],[A4,e],[A4,e],[A4,q],
    [D5,e],[F5,e],[A5,q],[G5,e],[F5,e],[E5,q],
    [C5,e],[E5,e],[G5,q],[F5,e],[E5,e],[D5,q],
    [B4,e],[D5,e],[F5,q],[E5,e],[D5,e],[C5,q]
  ];
})();

function initAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  gainNode = audioCtx.createGain();
  gainNode.gain.value = 0.15;
  gainNode.connect(audioCtx.destination);
}

function playMelodyLoop() {
  if (!audioCtx) initAudio();
  const startAt = audioCtx.currentTime + 0.05;
  let t = startAt;
  melody.forEach(([freq, dur]) => {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    osc.connect(g);
    g.connect(gainNode);
    const attack = 0.005, release = 0.03;
    g.gain.setValueAtTime(0.0, t);
    g.gain.linearRampToValueAtTime(isMuted ? 0.0 : 0.9, t + attack);
    g.gain.setValueAtTime(isMuted ? 0.0 : 0.9, t + dur - release);
    g.gain.linearRampToValueAtTime(0.0, t + dur);
    osc.start(t);
    osc.stop(t + dur + 0.01);
    t += dur;
  });
  // Schedule next loop
  const total = melody.reduce((s, m) => s + m[1], 0);
  setTimeout(() => {
    if (musicStarted && !isMuted) playMelodyLoop();
    else if (musicStarted && isMuted) setTimeout(() => playMelodyLoop(), total*1000);
  }, total * 1000);
}

function toggleMusic() {
  if (!musicStarted) {
    musicStarted = true;
    initAudio();
    playMelodyLoop();
  } else {
    isMuted = !isMuted;
  }
}

document.getElementById('btn-audio').addEventListener('click', () => {
  toggleMusic();
  document.getElementById('btn-audio').textContent = isMuted ? "🔈 Music Off" : "🔊 Music";
});

/* ------------------ Helpers ------------------ */
function createGrid() {
  return Array.from({length: ROWS}, () => Array(COLS).fill(0));
}

function mergePiece() {
  current.shape.forEach((row, y) => {
    row.forEach((val, x) => {
      if (val) grid[y + current.y][x + current.x] = current.type;
    });
  });
}

function collide(px, py, shape) {
  for (let y=0; y<shape.length; y++) {
    for (let x=0; x<shape[y].length; x++) {
      if (!shape[y][x]) continue;
      const nx = px + x, ny = py + y;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && grid[ny][nx]) return true;
    }
  }
  return false;
}

function rotate(shape) {
  const N = shape.length;
  const res = Array.from({length: N}, () => Array(N).fill(0));
  for (let y=0; y<N; y++) for (let x=0; x<N; x++) res[x][N-1-y] = shape[y][x];
  return res;
}

function spawnPiece(type) {
  const shapes = SHAPES[type];
  const shape = shapes[0].map(row => row.slice());
  const size = shape.length;
  const x = Math.floor((COLS - size)/2);
  const y = - (size === 4 ? 2 : 1);
  return { type, shape, rot: 0, x, y };
}

function refillBag() {
  const types = Object.keys(SHAPES);
  const shuffled = types.sort(() => Math.random() - 0.5);
  bag.push(...shuffled);
}

function nextFromBag() {
  if (bag.length === 0) refillBag();
  return bag.shift();
}

/* ------------------ Drawing ------------------ */
function drawCell(cx, cy, color) {
  ctx.fillStyle = color;
  ctx.fillRect(cx, cy, CELL, CELL);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2;
  ctx.strokeRect(cx+1, cy+1, CELL-2, CELL-2);
}

function drawBoard() {
  ctx.fillStyle = "#0b0e14";
  ctx.fillRect(0, 0, boardCanvas.width, boardCanvas.height);
  // Grid
  for (let y=0; y<ROWS; y++) {
    for (let x=0; x<COLS; x++) {
      const t = grid[y][x];
      drawCell(x*CELL, y*CELL, t ? COLORS[t] : "#0f172a");
    }
  }
  // Current piece
  if (current) {
    current.shape.forEach((row, y) => {
      row.forEach((val, x) => {
        if (val) drawCell((current.x+x)*CELL, (current.y+y)*CELL, COLORS[current.type]);
      });
    });
  }
  if (gameOver) {
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillRect(0,0,boardCanvas.width,boardCanvas.height);
    ctx.fillStyle = "#fca5a5";
    ctx.font = "bold 28px ui-sans-serif, system-ui";
    ctx.textAlign = "center";
    ctx.fillText("GAME OVER", boardCanvas.width/2, boardCanvas.height/2 - 10);
    ctx.fillStyle = "#e5e7eb";
    ctx.font = "16px ui-sans-serif, system-ui";
    ctx.fillText("Tap Restart to play again", boardCanvas.width/2, boardCanvas.height/2 + 16);
  }
}

function drawNext() {
  nctx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
  const type = nextPiece.type;
  const shape = nextPiece.shape;
  const color = COLORS[type];
  const size = shape.length;
  const cell = Math.floor(Math.min(nextCanvas.width, nextCanvas.height)/ (size+1));
  const xoff = Math.floor((nextCanvas.width - size*cell)/2);
  const yoff = Math.floor((nextCanvas.height - size*cell)/2);
  for (let y=0; y<size; y++) {
    for (let x=0; x<size; x++) {
      if (shape[y][x]) {
        nctx.fillStyle = color;
        nctx.fillRect(xoff + x*cell, yoff + y*cell, cell, cell);
        nctx.strokeStyle = "#0f172a";
        nctx.strokeRect(xoff + x*cell + 1, yoff + y*cell + 1, cell-2, cell-2);
      }
    }
  }
}

/* ------------------ Game Loop ------------------ */
function reset() {
  grid = createGrid();
  bag = [];
  current = spawnPiece(nextFromBag());
  nextPiece = spawnPiece(nextFromBag());
  score = 0; lines = 0; level = 1;
  dropInterval = DROP_INTERVAL_START;
  lastDrop = performance.now();
  paused = false; gameOver = false;
  updateHUD();
  drawBoard(); drawNext();
}

function updateHUD() {
  scoreEl.textContent = score;
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function softDrop() {
  if (!current) return;
  if (!collide(current.x, current.y+1, current.shape)) {
    current.y++;
  } else {
    // Lock
    mergePiece();
    clearLines();
    // New piece
    current = nextPiece;
    nextPiece = spawnPiece(nextFromBag());
    if (collide(current.x, current.y, current.shape)) {
      gameOver = true;
    }
    drawNext();
  }
}

function hardDrop() {
  while (!collide(current.x, current.y+1, current.shape)) current.y++;
  softDrop();
}

function clearLines() {
  let cleared = 0;
  outer: for (let y=ROWS-1; y>=0; y--) {
    for (let x=0; x<COLS; x++) if (!grid[y][x]) continue outer;
    // Full row
    grid.splice(y,1);
    grid.unshift(Array(COLS).fill(0));
    cleared++; y++;
  }
  if (cleared) {
    const add = cleared === 1 ? SCORES.single
      : cleared === 2 ? SCORES.double
      : cleared === 3 ? SCORES.triple
      : SCORES.tetris;
    score += add * level;
    lines += cleared;
    if (Math.floor(lines / LINES_PER_LEVEL) + 1 > level) {
      level++;
      dropInterval = Math.max(80, Math.floor(DROP_INTERVAL_START * Math.pow(0.85, level-1)));
    }
    updateHUD();
  }
}

function tick(now) {
  if (paused || gameOver) {
    drawBoard();
    requestAnimationFrame(tick);
    return;
  }
  const delta = now - lastDrop;
  if (delta >= dropInterval) {
    softDrop();
    lastDrop = now;
  }
  drawBoard();
  requestAnimationFrame(tick);
}

/* ------------------ Input ------------------ */
document.addEventListener('keydown', (e) => {
  if (gameOver) return;
  if (e.key === 'ArrowLeft') {
    if (!collide(current.x-1, current.y, current.shape)) current.x--;
  } else if (e.key === 'ArrowRight') {
    if (!collide(current.x+1, current.y, current.shape)) current.x++;
  } else if (e.key === 'ArrowUp') {
    const r = rotate(current.shape);
    // wall kicks (simple)
    if (!collide(current.x, current.y, r)) current.shape = r;
    else if (!collide(current.x-1, current.y, r)) { current.x--; current.shape = r; }
    else if (!collide(current.x+1, current.y, r)) { current.x++; current.shape = r; }
  } else if (e.key === 'ArrowDown') {
    softDrop();
  } else if (e.key === ' ') {
    hardDrop();
  } else if (e.key.toLowerCase() === 'p') {
    paused = !paused;
  } else if (e.key.toLowerCase() === 'm') {
    toggleMusic();
  }
});

// Touch controls
function bindHold(btn, onPress, repeatMs=90) {
  let tid = null;
  btn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    onPress();
    tid = setInterval(onPress, repeatMs);
    // Start music at first user gesture to satisfy autoplay policy
    if (!musicStarted) toggleMusic();
  }, {passive:false});
  const stop = (e) => { e.preventDefault(); if (tid) clearInterval(tid); tid = null; };
  btn.addEventListener('touchend', stop, {passive:false});
  btn.addEventListener('touchcancel', stop, {passive:false});
}

bindHold(document.getElementById('left'), () => {
  if (!collide(current.x-1, current.y, current.shape)) current.x--;
});
bindHold(document.getElementById('right'), () => {
  if (!collide(current.x+1, current.y, current.shape)) current.x++;
});
document.getElementById('rotate').addEventListener('touchstart', (e) => {
  e.preventDefault();
  const r = rotate(current.shape);
  if (!collide(current.x, current.y, r)) current.shape = r;
  else if (!collide(current.x-1, current.y, r)) { current.x--; current.shape = r; }
  else if (!collide(current.x+1, current.y, r)) { current.x++; current.shape = r; }
  if (!musicStarted) toggleMusic();
}, {passive:false});
bindHold(document.getElementById('soft'), () => softDrop(), 60);
document.getElementById('hard').addEventListener('touchstart', (e) => {
  e.preventDefault(); hardDrop(); if (!musicStarted) toggleMusic();
}, {passive:false});

// Buttons
document.getElementById('btn-pause').addEventListener('click', () => paused = !paused);
document.getElementById('btn-restart').addEventListener('click', () => reset());

/* ------------------ Bootstrap ------------------ */
reset();
requestAnimationFrame(tick);

// On first click anywhere, start music (desktop)
window.addEventListener('click', () => { if (!musicStarted) toggleMusic(); }, {once:true});
