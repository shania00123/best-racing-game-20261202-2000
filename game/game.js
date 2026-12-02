"use strict";
/* Apex Harbor GP - original top-down circuit racer.
   Static, offline, keyboard + mouse. No network loads. */
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const WORLD_W = 2600, WORLD_H = 1800;
const TRACK_HALF = 92;
const TOTAL_LAPS = 3;

/* Seeded RNG so every load builds the same harbour scenery. */
let seed = 20261203;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

/* Closed harbour circuit centreline. The shape reads as one loop on the minimap. */
const CENTRE = [
  [420, 900], [520, 560], [760, 340], [1120, 280], [1480, 330], [1780, 520],
  [1980, 760], [2140, 1020], [2060, 1300], [1780, 1480], [1400, 1520],
  [1060, 1420], [760, 1460], [500, 1240]
];
const SEGS = [];
let TRACK_LEN = 0;
for (let i = 0; i < CENTRE.length; i++) {
  const a = CENTRE[i], b = CENTRE[(i + 1) % CENTRE.length];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  SEGS.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1], dx, dy, len, start: TRACK_LEN });
  TRACK_LEN += len;
}
function pointAt(s) {
  let d = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  for (const g of SEGS) {
    if (d <= g.start + g.len) {
      const t = g.len === 0 ? 0 : (d - g.start) / g.len;
      return { x: g.ax + g.dx * t, y: g.ay + g.dy * t, ang: Math.atan2(g.dy, g.dx) };
    }
  }
  const g = SEGS[0]; return { x: g.ax, y: g.ay, ang: Math.atan2(g.dy, g.dx) };
}
function nearestS(x, y) {
  let best = 1e18, bestS = 0;
  for (const g of SEGS) {
    const t = Math.max(0, Math.min(1, ((x - g.ax) * g.dx + (y - g.ay) * g.dy) / (g.len * g.len)));
    const px = g.ax + g.dx * t, py = g.ay + g.dy * t;
    const dd = (x - px) * (x - px) + (y - py) * (y - py);
    if (dd < best) { best = dd; bestS = g.start + g.len * t; }
  }
  return { s: bestS, dist: Math.sqrt(best) };
}

/* Deterministic scenery placed away from the racing surface. */
const TREES = [];
for (let i = 0; i < 260 && TREES.length < 90; i++) {
  const x = 120 + rnd() * (WORLD_W - 240), y = 120 + rnd() * (WORLD_H - 240);
  if (nearestS(x, y).dist > TRACK_HALF + 55) TREES.push({ x, y, r: 14 + rnd() * 16 });
}

const CHECKPOINTS = [0.25, 0.5, 0.75].map(f => f * TRACK_LEN);
function makeCar(name, color, s, lane, skill, isPlayer) {
  const p = pointAt(s);
  return { name, color, isPlayer: !!isPlayer, skill,
    x: p.x + Math.cos(p.ang + Math.PI / 2) * lane, y: p.y + Math.sin(p.ang + Math.PI / 2) * lane,
    ang: p.ang, speed: 0, s, lastS: s, lap: 1, nextCp: 0, total: 0,
    lapStart: 0, bestLap: 0, finished: false, finishTime: 0, lane, wob: rnd() * 6.28 };
}
let cars = [], player = null;
let state = "ready"; /* ready | countdown | racing | paused | finished */
let countdown = 0, raceTime = 0, lastTs = 0, mouseSteer = false;
let mouseX = W / 2, mouseY = H / 2, message = "Click Start Race";
const keys = {};

function resetRace() {
  seed = 20261203;
  cars = [
    makeCar("You", "#ffd23f", -30, -28, 1, true),
    makeCar("Mara", "#ef476f", -30, 28, 0.965, false),
    makeCar("Juno", "#06d6a0", -95, -28, 0.95, false),
    makeCar("Piotr", "#4cc9f0", -95, 28, 0.935, false),
    makeCar("Sana", "#f78c6b", -160, -28, 0.92, false),
    makeCar("Theo", "#b8b8ff", -160, 28, 0.905, false)
  ];
  player = cars[0];
  raceTime = 0; state = "ready"; message = "Click Start Race";
}
function beep(freq, ms) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = beep.ac || (beep.ac = new AC());
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = freq; g.gain.value = 0.06;
    o.connect(g); g.connect(ac.destination); o.start();
    setTimeout(() => o.stop(), ms);
  } catch (e) { /* sound is optional */ }
}
function fmtTime(t) {
  if (!t || t < 0) return "--:--.-";
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
}
function updateProgress(car) {
  const n = nearestS(car.x, car.y);
  car.s = n.s; car.offTrack = n.dist > TRACK_HALF;
  if (car.nextCp < CHECKPOINTS.length) {
    const cp = CHECKPOINTS[car.nextCp];
    if (car.lastS < cp && car.s >= cp && car.s - car.lastS < TRACK_LEN / 2) car.nextCp++;
  } else if (car.lastS > TRACK_LEN * 0.85 && car.s < TRACK_LEN * 0.15) {
    const lapTime = raceTime - car.lapStart;
    if (car.lap >= 1 && lapTime > 5 && (!car.bestLap || lapTime < car.bestLap)) car.bestLap = lapTime;
    car.lapStart = raceTime; car.nextCp = 0;
    if (car.lap >= TOTAL_LAPS) { car.finished = true; car.finishTime = raceTime; }
    else car.lap++;
    if (car.isPlayer && !car.finished) message = "Lap " + car.lap + " of " + TOTAL_LAPS;
  }
  car.lastS = car.s;
  car.total = (Math.min(car.lap, TOTAL_LAPS) - 1) * TRACK_LEN + car.s + (car.finished ? TRACK_LEN : 0);
}
function stepPlayer(dt) {
  if (player.finished) { player.speed *= 0.98; return; }
  const up = keys.ArrowUp || keys.KeyW, down = keys.ArrowDown || keys.KeyS;
  const left = keys.ArrowLeft || keys.KeyA, right = keys.ArrowRight || keys.KeyD;
  const hardBrake = keys.Space;
  const maxSpeed = player.offTrack ? 150 : 330;
  if (up) player.speed += 190 * dt;
  else player.speed -= 55 * dt;
  if (down) player.speed -= 230 * dt;
  if (hardBrake) player.speed -= 320 * dt;
  player.speed -= player.speed * (player.offTrack ? 0.9 : 0.22) * dt;
  player.speed = Math.max(-70, Math.min(maxSpeed, player.speed));
  let steer = 0;
  if (left) steer -= 1;
  if (right) steer += 1;
  if (mouseSteer && state === "racing") {
    const cam = camera();
    const tx = cam.x + mouseX, ty = cam.y + mouseY;
    let want = Math.atan2(ty - player.y, tx - player.x);
    let diff = want - player.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    steer = Math.max(-1, Math.min(1, diff * 2.2));
  }
  const grip = Math.min(1, Math.abs(player.speed) / 130);
  player.ang += steer * 2.35 * grip * dt * (player.speed < 0 ? -1 : 1);
  player.x += Math.cos(player.ang) * player.speed * dt;
  player.y += Math.sin(player.ang) * player.speed * dt;
  player.x = Math.max(30, Math.min(WORLD_W - 30, player.x));
  player.y = Math.max(30, Math.min(WORLD_H - 30, player.y));
}
function stepAI(car, dt) {
  if (car.finished) { car.speed *= 0.98; return; }
  const ahead = pointAt(car.s + 130);
  const laneNow = car.lane + Math.sin(raceTime * 0.7 + car.wob) * 16;
  const tx = ahead.x + Math.cos(ahead.ang + Math.PI / 2) * laneNow;
  const ty = ahead.y + Math.sin(ahead.ang + Math.PI / 2) * laneNow;
  let want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.ang;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  car.ang += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff * 3 * dt));
  const target = (car.offTrack ? 145 : 305) * car.skill;
  car.speed += Math.max(-160 * dt, Math.min(150 * dt, target - car.speed));
  car.x += Math.cos(car.ang) * car.speed * dt;
  car.y += Math.sin(car.ang) * car.speed * dt;
}
function camera() {
  return { x: Math.max(0, Math.min(WORLD_W - W, player.x - W / 2)),
           y: Math.max(0, Math.min(WORLD_H - H, player.y - H / 2)) };
}
function drawTrack(cam) {
  ctx.fillStyle = "#0e5a7a"; ctx.fillRect(0, 0, W, H); /* harbour water */
  ctx.fillStyle = "#2e7d4f";
  ctx.fillRect(90 - cam.x, 90 - cam.y, WORLD_W - 180, WORLD_H - 180); /* island */
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  function ribbon(width, style, dash) {
    ctx.beginPath();
    CENTRE.forEach((p, i) => { const x = p[0] - cam.x, y = p[1] - cam.y; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.closePath(); ctx.lineWidth = width; ctx.strokeStyle = style;
    ctx.setLineDash(dash || []); ctx.stroke(); ctx.setLineDash([]);
  }
  ribbon(TRACK_HALF * 2 + 26, "#e63946", [26, 26]);       /* kerbs */
  ribbon(TRACK_HALF * 2, "#333a42");                        /* asphalt */
  ribbon(5, "#ffffff", [30, 34]);                           /* centre dashes */
  /* Chequered finish line across the track at s = 0: crossing it ends a lap. */
  const f = pointAt(0), px = Math.cos(f.ang + Math.PI / 2), py = Math.sin(f.ang + Math.PI / 2);
  for (let i = -4; i < 4; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? "#111" : "#fff";
    const cx = f.x + px * i * 22 + Math.cos(f.ang) * j * 16 - cam.x;
    const cy = f.y + py * i * 22 + Math.sin(f.ang) * j * 16 - cam.y;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(f.ang); ctx.fillRect(-8, -11, 16, 22); ctx.restore();
  }
  ctx.fillStyle = "#fff"; ctx.font = "bold 20px Arial";
  ctx.fillText("FINISH", f.x - cam.x - 38, f.y - cam.y - TRACK_HALF - 14);
  CHECKPOINTS.forEach((cp, i) => {
    const p = pointAt(cp);
    ctx.fillStyle = "#ffd23f";
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, 9, 0, 6.29); ctx.fill();
    ctx.fillStyle = "#14202b"; ctx.font = "bold 12px Arial";
    ctx.fillText(String(i + 1), p.x - cam.x - 4, p.y - cam.y + 4);
  });
  ctx.fillStyle = "#1b4332";
  TREES.forEach(t => { ctx.beginPath(); ctx.arc(t.x - cam.x, t.y - cam.y, t.r, 0, 6.29); ctx.fill(); });
  ctx.fillStyle = "#f4f1de";
  ctx.fillRect(300 - cam.x, 1080 - cam.y, 150, 34); /* grandstand */
  ctx.fillStyle = "#14202b"; ctx.font = "bold 15px Arial";
  ctx.fillText("GRANDSTAND", 312 - cam.x, 1103 - cam.y);
}
function drawCar(car, cam) {
  const x = car.x - cam.x, y = car.y - cam.y;
  ctx.save(); ctx.translate(x, y); ctx.rotate(car.ang);
  ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(-20, -9, 42, 20);
  ctx.fillStyle = car.color; ctx.fillRect(-22, -11, 44, 22);
  ctx.fillStyle = "#14202b"; ctx.fillRect(-6, -8, 16, 16);
  ctx.fillStyle = "#fff"; ctx.fillRect(14, -9, 6, 5); ctx.fillRect(14, 4, 6, 5);
  ctx.restore();
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px Arial";
  ctx.fillText(car.isPlayer ? "YOU" : car.name, x - 16, y - 18);
}
function standings() { return [...cars].sort((a, b) => b.total - a.total); }
function drawHUD() {
  const order = standings();
  const pos = order.indexOf(player) + 1;
  const kmh = Math.round(Math.abs(player.speed) * 0.62);
  ctx.fillStyle = "rgba(10,25,38,0.88)"; ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = "#ffd23f"; ctx.font = "bold 30px Arial";
  ctx.fillText("LAP " + Math.min(player.lap, TOTAL_LAPS) + "/" + TOTAL_LAPS, 18, 42);
  ctx.fillStyle = "#fff";
  ctx.fillText(kmh + " km/h", 250, 42);
  ctx.fillText("POS " + pos + "/6", 470, 42);
  ctx.font = "bold 22px Arial";
  ctx.fillText("TIME " + fmtTime(raceTime), 660, 40);
  ctx.fillText("BEST " + fmtTime(player.bestLap), 900, 40);
  ctx.font = "16px Arial"; ctx.fillStyle = "#cfe8f5";
  ctx.fillText(player.finished ? "Finished" : "Checkpoint " + Math.min(player.nextCp + 1, 3) + " of 3, then FINISH", 18, 90);
  if (player.offTrack && state === "racing") { ctx.fillStyle = "#ffb3b3"; ctx.fillText("Off track - slow!", 420, 90); }
  /* Minimap: the whole recognisable harbour loop, always visible. */
  const mw = 300, mh = 210, mx = W - mw - 14, my = 76;
  ctx.fillStyle = "rgba(10,25,38,0.88)"; ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
  ctx.beginPath();
  CENTRE.forEach((p, i) => { const x = mx + p[0] / WORLD_W * mw, y = my + p[1] / WORLD_H * mh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
  ctx.closePath(); ctx.lineWidth = 9; ctx.strokeStyle = "#e8e8e8"; ctx.stroke();
  const f = pointAt(0);
  ctx.fillStyle = "#ffd23f";
  ctx.fillRect(mx + f.x / WORLD_W * mw - 5, my + f.y / WORLD_H * mh - 5, 10, 10);
  cars.forEach(c => {
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(mx + c.x / WORLD_W * mw, my + c.y / WORLD_H * mh, c.isPlayer ? 6 : 4, 0, 6.29); ctx.fill();
  });
  ctx.fillStyle = "#fff"; ctx.font = "bold 13px Arial"; ctx.fillText("TRACK MAP", mx, my - 10);
  if (state === "ready" || state === "countdown" || state === "finished") {
    ctx.fillStyle = "rgba(10,25,38,0.72)"; ctx.fillRect(W / 2 - 320, H / 2 - 120, 640, 240);
    ctx.fillStyle = "#ffd23f"; ctx.font = "bold 44px Arial"; ctx.textAlign = "center";
    ctx.fillText(state === "countdown" ? String(Math.ceil(countdown)) : message, W / 2, H / 2 - 30);
    ctx.fillStyle = "#fff"; ctx.font = "20px Arial";
    if (state === "finished") {
      order.forEach((c, i) => ctx.fillText((i + 1) + ". " + c.name + "  " + fmtTime(c.finishTime || raceTime), W / 2, H / 2 + 8 + i * 26));
    } else ctx.fillText("3 laps - checkpoints 1-2-3 - then cross FINISH", W / 2, H / 2 + 24);
    ctx.textAlign = "left";
  }
}
function frame(ts) {
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (state === "countdown") {
    countdown -= dt;
    if (countdown <= 0) { state = "racing"; message = "Go!"; beep(880, 180); cars.forEach(c => c.lapStart = 0); }
  } else if (state === "racing") {
    raceTime += dt;
    stepPlayer(dt);
    cars.forEach(c => { if (!c.isPlayer) stepAI(c, dt); });
    cars.forEach(updateProgress);
    if (player.finished) { state = "finished"; message = "Race Finished"; beep(660, 220); }
  }
  const cam = camera();
  drawTrack(cam);
  [...cars].sort((a, b) => a.y - b.y).forEach(c => drawCar(c, cam));
  drawHUD();
  requestAnimationFrame(frame);
}
document.addEventListener("keydown", e => { keys[e.code] = true; if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault(); });
document.addEventListener("keyup", e => { keys[e.code] = false; });
canvas.addEventListener("mousemove", e => {
  const r = canvas.getBoundingClientRect();
  mouseX = (e.clientX - r.left) / r.width * W; mouseY = (e.clientY - r.top) / r.height * H;
});
document.getElementById("startBtn").addEventListener("click", () => {
  if (state === "ready" || state === "finished") { resetRace(); state = "countdown"; countdown = 3; beep(440, 140); }
});
document.getElementById("pauseBtn").addEventListener("click", () => {
  if (state === "racing") { state = "paused"; message = "Paused"; }
  else if (state === "paused") { state = "racing"; }
});
document.getElementById("restartBtn").addEventListener("click", () => { resetRace(); state = "countdown"; countdown = 3; });
document.getElementById("mouseBtn").addEventListener("click", e => {
  mouseSteer = !mouseSteer;
  e.target.textContent = "Mouse Steering: " + (mouseSteer ? "On" : "Off");
});
resetRace();
requestAnimationFrame(frame);
