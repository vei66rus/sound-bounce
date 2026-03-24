import { Application, Graphics } from "pixi.js";

(async () => {
 const app = new Application();

 await app.init({
  background: "#0a0a2e",
  resizeTo: window,
 });

 const container = document.getElementById("pixi-container")!;
 container.appendChild(app.canvas);

 const menu = document.getElementById("menu")!;
 const controls = document.getElementById("controls")!;
 const startBtn = document.getElementById("start-btn")!;
 const stopBtn = document.getElementById("stop-btn")!;
 const clearBtn = document.getElementById("clear-btn")!;

 interface Line {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  nx: number;
  ny: number;
  len: number;
  color: number;
 }

 interface Ball {
  g: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  trail: { x: number; y: number }[];
 }

 const lines: Line[] = [];
 const balls: Ball[] = [];
 let isRunning = false;
 let isDrawing = false;
 let lineStart = { x: 0, y: 0 };

 const lineGraphic = new Graphics();
 const trailGraphic = new Graphics();
 const previewGraphic = new Graphics();
 app.stage.addChild(trailGraphic);
 app.stage.addChild(lineGraphic);
 app.stage.addChild(previewGraphic);

 const ballColors = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa8e6cf, 0xff8b94, 0xc3b1e1, 0x85e3ff, 0xffc75f];
 const notes = [261, 293, 329, 349, 392, 440, 493, 523, 587, 659, 698, 783];
 const audioCtx = new AudioContext();
 let lastSoundTime = 0;

 function playBounceSound(lineIndex: number) {
  const now = Date.now();
  if (now - lastSoundTime < 40) return;
  lastSoundTime = now;
  if (audioCtx.state === "suspended") audioCtx.resume();
  const freq = notes[lineIndex % notes.length];
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  gain.gain.value = 0.06;
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.4);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.4);
 }

 function randomColor(): number {
  return ballColors[Math.floor(Math.random() * ballColors.length)];
 }

 function spawnBall() {
  const color = randomColor();
  const g = new Graphics().circle(0, 0, 5).fill({ color });
  const x = 80 + Math.random() * (app.screen.width - 160);
  const y = -10;
  g.x = x;
  g.y = y;
  app.stage.addChild(g);
  balls.push({ g, x, y, vx: (Math.random() - 0.5) * 1.5, vy: 0, color, trail: [] });
 }

 let spawnInterval: number | null = null;

 function startGame() {
  isRunning = true;
  spawnBall();
  spawnInterval = window.setInterval(() => {
   if (isRunning && balls.length < 25) spawnBall();
  }, 2000);
 }

 function stopGame() {
  isRunning = false;
  if (spawnInterval) {
   clearInterval(spawnInterval);
   spawnInterval = null;
  }
 }

 function clearAll() {
  stopGame();
  lines.length = 0;
  lineGraphic.clear();
  trailGraphic.clear();
  for (const ball of balls) {
   app.stage.removeChild(ball.g);
  }
  balls.length = 0;
 }

 startBtn.addEventListener("click", () => {
  if (audioCtx.state === "suspended") audioCtx.resume();
  menu.style.display = "none";
  container.style.display = "block";
  controls.style.display = "flex";
  startGame();
 });

 stopBtn.addEventListener("click", () => {
  if (isRunning) {
   stopGame();
   stopBtn.textContent = "Resume";
  } else {
   isRunning = true;
   spawnInterval = window.setInterval(() => {
    if (isRunning && balls.length < 25) spawnBall();
   }, 2000);
   stopBtn.textContent = "Stop";
  }
 });

 clearBtn.addEventListener("click", () => {
  clearAll();
  stopBtn.textContent = "Stop";
  startGame();
 });

 app.canvas.addEventListener("mousedown", (e) => {
  isDrawing = true;
  lineStart = { x: e.offsetX, y: e.offsetY };
 });

 app.canvas.addEventListener("mousemove", (e) => {
  if (!isDrawing) return;
  previewGraphic.clear();
  previewGraphic
      .moveTo(lineStart.x, lineStart.y)
      .lineTo(e.offsetX, e.offsetY)
      .stroke({ width: 2, color: 0x4488ff, alpha: 0.4 });
 });

 app.canvas.addEventListener("mouseup", (e) => {
  if (!isDrawing) return;
  isDrawing = false;
  previewGraphic.clear();

  const dx = e.offsetX - lineStart.x;
  const dy = e.offsetY - lineStart.y;
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 20) return;

  const nx = -dy / len;
  const ny = dx / len;

  const lineColor = ballColors[lines.length % ballColors.length];

  lines.push({ x1: lineStart.x, y1: lineStart.y, x2: e.offsetX, y2: e.offsetY, nx, ny, len, color: lineColor });

  lineGraphic
      .moveTo(lineStart.x, lineStart.y)
      .lineTo(e.offsetX, e.offsetY)
      .stroke({ width: 3, color: lineColor });

  lineGraphic.circle(lineStart.x, lineStart.y, 4).fill({ color: lineColor });
  lineGraphic.circle(e.offsetX, e.offsetY, 4).fill({ color: lineColor });
 });

 const gravity = 0.12;
 const ballRadius = 5;
 const subSteps = 4;
 const maxTrailLength = 12;

 function checkLineCollision(ball: Ball, line: Line): boolean {
  const px = ball.x - line.x1;
  const py = ball.y - line.y1;
  const dist = px * line.nx + py * line.ny;
  const dx = line.x2 - line.x1;
  const dy = line.y2 - line.y1;
  const dot = (px * dx + py * dy) / (line.len * line.len);

  if (Math.abs(dist) < ballRadius + 3 && dot > -0.02 && dot < 1.02) {
   const vn = ball.vx * line.nx + ball.vy * line.ny;

   if ((dist > 0 && vn < 0) || (dist < 0 && vn > 0)) {
    ball.vx -= 2 * vn * line.nx;
    ball.vy -= 2 * vn * line.ny;
    ball.vx *= 0.85;
    ball.vy *= 0.85;

    const push = dist > 0 ? ballRadius + 4 : -(ballRadius + 4);
    ball.x = line.x1 + dot * dx + push * line.nx;
    ball.y = line.y1 + dot * dy + push * line.ny;
    return true;
   }
  }
  return false;
 }

 app.ticker.add(() => {
  trailGraphic.clear();

  for (const ball of balls) {
   if (isRunning) {
    ball.vy += gravity;

    const sx = ball.vx / subSteps;
    const sy = ball.vy / subSteps;

    for (let s = 0; s < subSteps; s++) {
     ball.x += sx;
     ball.y += sy;

     for (let i = 0; i < lines.length; i++) {
      if (checkLineCollision(ball, lines[i])) {
       playBounceSound(i);
       break;
      }
     }
    }

    if (ball.x < 0) { ball.x = 0; ball.vx = Math.abs(ball.vx) * 0.9; }
    if (ball.x > app.screen.width) { ball.x = app.screen.width; ball.vx = -Math.abs(ball.vx) * 0.9; }

    if (ball.y > app.screen.height + 30) {
     ball.x = 80 + Math.random() * (app.screen.width - 160);
     ball.y = -10;
     ball.vx = (Math.random() - 0.5) * 1.5;
     ball.vy = 0;
     ball.trail = [];
    }
   }

   ball.trail.push({ x: ball.x, y: ball.y });
   if (ball.trail.length > maxTrailLength) ball.trail.shift();

   for (let t = 0; t < ball.trail.length - 1; t++) {
    const alpha = (t / ball.trail.length) * 0.3;
    const size = (t / ball.trail.length) * 3;
    trailGraphic.circle(ball.trail[t].x, ball.trail[t].y, size).fill({ color: ball.color, alpha });
   }

   ball.g.x = ball.x;
   ball.g.y = ball.y;
  }
 });
})();