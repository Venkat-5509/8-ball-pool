// 8-Ball Pool — simplified but playable physics + touch controls
// Mobile-first. Top-down canvas with shaded "3D" balls and cue stick.

const canvas = document.getElementById('table');
const overlay = document.getElementById('overlay');
const ctx = canvas.getContext('2d');
const newBtn = document.getElementById('newGame');
const placeBtn = document.getElementById('placeCue');
const turnEl = document.getElementById('turn');
const scoreEl = document.getElementById('score');
const powerSlider = document.getElementById('powerSlider');
const powerValue = document.getElementById('powerValue');
const powBtns = Array.from(document.querySelectorAll('.pow-btn'));

let DPR = Math.max(1, window.devicePixelRatio || 1);

function resize(){
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.floor(rect.width * DPR);
  canvas.height = Math.floor(rect.height * DPR);
  ctx.setTransform(DPR,0,0,DPR,0,0);
}

window.addEventListener('resize', ()=>{ resize(); draw() });
resize();

// Table geometry (relative to canvas css size)
function tableMetrics(){
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const margin = Math.min(w,h) * 0.06; // rail width
  const rx = margin, ry = margin, rw = w - margin*2, rh = h - margin*2;
  const pocketR = Math.max(20, Math.min(w,h)*0.06);
  const pockets = [
    {x:rx,y:ry}, {x:rx+rw/2,y:ry}, {x:rx+rw,y:ry},
    {x:rx,y:ry+rh}, {x:rx+rw/2,y:ry+rh}, {x:rx+rw,y:ry+rh}
  ];
  return {w,h,rx,ry,rw,rh,pocketR,pockets};
}

const metrics = tableMetrics();

// Ball model
class Ball{
  constructor(n,x,y){
    this.n = n; // 0 cue, 1-15 numbers
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.potted = false;
    this.radius = 12; // will scale
    this.color = Ball.colorFor(n);
  }
  static colorFor(n){
    if (n===0) return '#FFFFFF';
    const palette = {
      1:'#f6b26b',2:'#3c78d8',3:'#e06666',4:'#6aa84f',5:'#674ea7',6:'#f1c232',7:'#ff7f50',
      9:'#f6b26b',10:'#3c78d8',11:'#e06666',12:'#6aa84f',13:'#674ea7',14:'#f1c232',15:'#ff7f50',8:'#000000'
    };
    return palette[n] || '#888';
  }
}

let balls = [];
let pocketRadius = 28;
let rail = {};
let dragging = false, dragStart=null, dragCurr=null;
let ballInHand = false;
let currentPlayer = 1; // 1 or 2
let assigned = {1: null, 2: null}; // 'solids' or 'stripes'
let scores = {1:0,2:0};
let moving = false;
let lastPottedThisShot = [];

function setupGame(){
  // compute radii relative to canvas
  const tb = tableMetrics();
  pocketRadius = tb.pocketR;
  const w = tb.rw; const h = tb.rh;
  const cx = tb.rx + w/4; // rack center X (to right)
  const cy = tb.ry + h/2;
  balls = [];
  // cue ball left of center
  const cueX = tb.rx + w*0.18; const cueY = cy;
  const r = Math.max(10, Math.min(tb.rw,tb.rh)/40);

  // add cue
  const cue = new Ball(0,cueX,cueY); cue.radius = r; balls.push(cue);

  // rack 15 balls in standard triangle with 5 rows
  const startX = tb.rx + w*0.62; let idx = 1;
  for (let row=0; row<5; row++){
    for (let col=0; col<=row; col++){
      const x = startX + row * (r*2*0.98);
      const offset = (-(row)*r) + (col * r*2);
      const y = cy + offset;
      const ball = new Ball(idx,x,y); ball.radius = r; balls.push(ball);
      idx++;
      if (idx>15) break;
    }
  }

  assigned = {1:null,2:null};
  currentPlayer = 1;
  scores = {1:0,2:0};
  updateUI();
}

function drawTable(){
  const tb = tableMetrics();
  const w = tb.w, h = tb.h;
  // draw felt
  ctx.clearRect(0,0,w,h);
  // outer rail
  ctx.fillStyle = '#2f1e13';
  roundRect(ctx, tb.rx-12, tb.ry-12, tb.rw+24, tb.rh+24, 18, true, false);
  // inner felt
  ctx.fillStyle = '#0e7a44';
  roundRect(ctx, tb.rx, tb.ry, tb.rw, tb.rh, 12, true, false);

  // pockets
  for (let p of tb.pockets){
    const grad = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, pocketRadius);
    grad.addColorStop(0,'rgba(0,0,0,0.7)'); grad.addColorStop(0.7,'rgba(0,0,0,0.9)'); grad.addColorStop(1,'rgba(0,0,0,1)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(p.x,p.y,pocketRadius,0,Math.PI*2); ctx.fill();
  }

  // table lines (subtle)
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 1;
  ctx.strokeRect(tb.rx+0.5, tb.ry+0.5, tb.rw-1, tb.rh-1);
}

function drawBalls(){
  for (let b of balls){
    if (b.potted) continue;
    drawBall(b);
  }
}

function drawBall(b){
  const x = b.x, y = b.y, r=b.radius;
  // shadow
  ctx.save();
  const sh = Math.max(6, r*0.9);
  ctx.beginPath(); ctx.ellipse(x, y + r*0.5, sh, sh*0.45, 0, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(1,1,1,0.35)'; ctx.fill(); ctx.restore();

  // ball body with radial gradient
  const grad = ctx.createRadialGradient(x - r*0.3, y - r*0.4, r*0.1, x, y, r);
  grad.addColorStop(0,'rgba(255,255,255,0.9)');
  grad.addColorStop(0.12,'rgba(255,255,255,0.55)');
  grad.addColorStop(0.18, shade(b.color, 1.0));
  grad.addColorStop(1, shade(b.color, -0.2));
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle = grad; ctx.fill();

  // number or stripe
  ctx.save();
  ctx.fillStyle = (b.n===8? '#fff' : (b.n===0? '#000' : '#fff'));
  ctx.font = `${Math.round(r*0.9)}px sans-serif`;
  ctx.textAlign='center'; ctx.textBaseline='middle';
  if (b.n===0){
    // cue has no number
  } else if (b.n===8){
    // small white circle with 8
    ctx.beginPath(); ctx.arc(x,y,r*0.48,0,Math.PI*2); ctx.fillStyle='#fff'; ctx.fill();
    ctx.fillStyle='#000'; ctx.fillText('8', x, y + 1);
  } else if (b.n >=9){
    // stripe: draw white stripe and number
    ctx.beginPath(); ctx.rect(x - r, y - r*0.24, r*2, r*0.48); ctx.fillStyle='#fff'; ctx.fill();
    ctx.fillStyle='#000'; ctx.fillText(String(b.n), x, y);
  } else {
    // solid: number on center
    ctx.fillStyle='#fff'; ctx.fillText(String(b.n), x, y);
  }
  ctx.restore();
}

function roundRect(ctx,x,y,w,h,r,fill,stroke){
  if (typeof r === 'undefined') r=5; if (typeof r === 'number') r={tl:r,tr:r,br:r,bl:r};
  ctx.beginPath(); ctx.moveTo(x+r.tl,y); ctx.lineTo(x+w-r.tr,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r.tr);
  ctx.lineTo(x+w,y+h-r.br); ctx.quadraticCurveTo(x+w,y+h,x+w-r.br,y+h);
  ctx.lineTo(x+r.bl,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r.bl); ctx.lineTo(x,y+r.tl); ctx.quadraticCurveTo(x,y,x+r.tl,y);
  ctx.closePath(); if (fill) ctx.fill(); if (stroke) ctx.stroke();
}

function shade(hex, percent){
  // hex color simple lighten/darken
  const f = hex.slice(1), t = percent<0?0:255, p = Math.abs(percent);
  const R = parseInt(f.substring(0,2),16), G=parseInt(f.substring(2,4),16), B=parseInt(f.substring(4,6),16);
  const r = Math.round((t - R)*p)+R; const g = Math.round((t-G)*p)+G; const b = Math.round((t-B)*p)+B;
  return `rgb(${r},${g},${b})`;
}

// physics loop
let lastTime = null;
function step(ts){
  if (!lastTime) lastTime = ts; const dt = Math.min(40, ts - lastTime) / 16; lastTime = ts;
  updatePhysics(dt);
  draw();
  requestAnimationFrame(step);
}

function updatePhysics(dt){
  const tb = tableMetrics();
  const friction = 0.992; // per frame multiplier
  moving = false;
  // move balls
  for (let b of balls){
    if (b.potted) continue;
    b.x += b.vx * dt; b.y += b.vy * dt;

    // wall collisions
    const left = tb.rx + b.radius, right = tb.rx + tb.rw - b.radius;
    const top = tb.ry + b.radius, bottom = tb.ry + tb.rh - b.radius;
    if (b.x < left){ b.x = left; b.vx = -b.vx * 0.98; }
    if (b.x > right){ b.x = right; b.vx = -b.vx * 0.98; }
    if (b.y < top){ b.y = top; b.vy = -b.vy * 0.98; }
    if (b.y > bottom){ b.y = bottom; b.vy = -b.vy * 0.98; }

    // pockets
    for (let p of tb.pockets){
      const dx = b.x - p.x, dy = b.y - p.y; const dist = Math.sqrt(dx*dx + dy*dy);
      if (dist < pocketRadius * 0.7){
        // pot the ball
        if (!b.potted){ b.potted = true; b.vx = b.vy = 0; lastPottedThisShot.push(b); }
      }
    }

    // friction
    b.vx *= friction; b.vy *= friction;
    if (Math.abs(b.vx) > 0.01 || Math.abs(b.vy) > 0.01) moving = true; else { b.vx = 0; b.vy = 0; }
  }

  // collisions ball-ball
  for (let i=0;i<balls.length;i++){
    for (let j=i+1;j<balls.length;j++){
      const A = balls[i], B = balls[j]; if (A.potted || B.potted) continue;
      const dx = B.x - A.x, dy = B.y - A.y; const dist = Math.hypot(dx,dy);
      const minD = A.radius + B.radius;
      if (dist < minD && dist>0){
        // resolve overlap
        const overlap = (minD - dist)/2;
        const nx = dx/dist, ny = dy/dist;
        A.x -= nx * overlap; A.y -= ny * overlap; B.x += nx * overlap; B.y += ny * overlap;
        // resolve velocities (elastic)
        const dvx = B.vx - A.vx, dvy = B.vy - A.vy;
        const impact = dvx*nx + dvy*ny;
        if (impact > 0) {
          const impulse = impact * 1.0; // mass = 1
          A.vx += nx * impulse; A.vy += ny * impulse;
          B.vx -= nx * impulse; B.vy -= ny * impulse;
        }
      }
    }
  }

  // if balls stopped and previously there were potted balls, resolve turn logic
  if (!moving && lastPottedThisShot.length>0){
    handlePots(lastPottedThisShot.slice()); lastPottedThisShot = [];
  }

  // if stopped and no potted this shot and no movement then switch turn if shot happened
  if (!moving && shotFired){
    // check if any ball potted during this shot is handled above; if none, switch turn
    if (shotPottedCount === 0){ switchTurn(); }
    shotFired = false; shotPottedCount = 0;
    // allow ball-in-hand cleared
    if (ballInHandPending) { ballInHand = true; ballInHandPending = false; }
  }
}

function handlePots(pottedBalls){
  // track potted balls for scoring and rules
  // determine which were potted (ignore cue)
  let pottedNonCue = pottedBalls.filter(b=>b.n!==0 && !b._counted);
  let cueWasPotted = pottedBalls.some(b=>b.n===0);
  let pocketedOwn = false;
  for (let b of pottedNonCue){
    b._counted = true; // avoid double counting
    const isSolid = b.n >=1 && b.n<=7;
    const isStripe = b.n >=9 && b.n<=15;

    // assign groups if not yet
    if (!assigned[1] && !assigned[2]){
      if (currentPlayer ===1){ assigned[1] = isSolid? 'solids':'stripes'; assigned[2] = isSolid? 'stripes':'solids'; }
      else { assigned[2] = isSolid? 'solids':'stripes'; assigned[1] = isSolid? 'stripes':'solids'; }
    }

    const playerGroup = assigned[currentPlayer];
    const thisIsOwn = (playerGroup === 'solids' && isSolid) || (playerGroup==='stripes' && isStripe);
    if (thisIsOwn) pocketedOwn = true;

    // scoring: add to player's count
    if (thisIsOwn) scores[currentPlayer]++;
  }

  // dealing with 8-ball
  const eight = pottedBalls.find(b => b.n===8);
  if (eight){
    // if player has pocketed all their balls -> win, else lose
    const playerHasAll = (assigned[currentPlayer] && scores[currentPlayer] >= 7);
    if (playerHasAll){
      // win
      setTimeout(()=>{ alert(`Player ${currentPlayer} wins by sinking the 8-ball!`); }, 100);
      // reset after short delay
      setTimeout(()=>{ setupGame(); }, 600);
      return;
    } else {
      setTimeout(()=>{ alert(`Player ${currentPlayer} sank the 8‑ball prematurely and loses.`); }, 100);
      setTimeout(()=>{ setupGame(); }, 600);
      return;
    }
  }

  // cue ball pocket = foul -> opponent ball-in-hand
  if (cueWasPotted){
    ballInHandPending = true; // allow opponent to place
    switchTurn(true); // switch to opponent immediately
  } else {
    // if pocketed own ball, same player shoots again; else switch
    if (!pocketedOwn) switchTurn();
  }
  updateUI();
}

function switchTurn(skipNotification){
  currentPlayer = currentPlayer===1?2:1;
  ballInHand = false; // only active when true
  if (!skipNotification) updateUI();
}

function draw(){
  resize();
  drawTable();
  drawBalls();
  drawAim();
  updateUI();
}

// aiming visuals
let shotFired = false; let shotPottedCount = 0; let ballInHandPending = false;
function drawAim(){
  if (!dragging) return;
  const cue = balls.find(b=>b.n===0 && !b.potted);
  if (!cue) return;
  const cs = canvas.getBoundingClientRect();
  const sx = cue.x, sy = cue.y;
  const dx = dragCurr.x - sx, dy = dragCurr.y - sy; const dist = Math.hypot(dx,dy);
  const angle = Math.atan2(dy,dx);
  // aim line
  ctx.save(); ctx.strokeStyle='rgba(255,255,255,0.7)'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(sx,sy); ctx.lineTo(sx - Math.cos(angle)*Math.min(180,dist*1.6), sy - Math.sin(angle)*Math.min(180,dist*1.6)); ctx.stroke();
  // cue stick
  ctx.translate(sx,sy); ctx.rotate(Math.atan2(dy,dx));
  ctx.fillStyle = '#4a2f1b'; ctx.fillRect(-200, -4, 180, 8);
  ctx.restore();
  // draw power meter near cue ball
  const multiplier = Number(powerSlider ? powerSlider.value : 1);
  const pBarW = 80, pBarH=8;
  ctx.save();
  ctx.fillStyle='rgba(0,0,0,0.45)'; ctx.fillRect(sx - pBarW/2, sy + cue.radius + 10, pBarW, pBarH);
  ctx.fillStyle='rgba(255,200,80,0.95)'; ctx.fillRect(sx - pBarW/2, sy + cue.radius + 10, pBarW * ((Math.min(1, (dist*0.12*multiplier)/1.8))), pBarH);
  ctx.strokeStyle='rgba(255,255,255,0.06)'; ctx.strokeRect(sx - pBarW/2, sy + cue.radius + 10, pBarW, pBarH);
  ctx.restore();
}

// pointer controls
canvas.style.touchAction = 'none';
canvas.addEventListener('pointerdown', (e)=>{
  const p = pointerPos(e);
  const cue = balls.find(b=>b.n===0);
  if (!cue) return;
  if (ballInHand){
    // place cue ball directly
    cue.x = p.x; cue.y = p.y; cue.vx = cue.vy = 0; ballInHand = false; updateUI(); return;
  }
  // only allow aiming if cue is stationary
  if (Math.abs(cue.vx) > 0.5 || Math.abs(cue.vy) > 0.5) return;
  // start aiming if touch near cue ball
  const d = Math.hypot(p.x - cue.x, p.y - cue.y);
  if (d < cue.radius*3.5){
    dragging = true; dragStart = {x:p.x,y:p.y}; dragCurr = {x:p.x,y:p.y};
  }
});

canvas.addEventListener('pointermove', (e)=>{ if (!dragging) return; dragCurr = pointerPos(e); draw(); });
canvas.addEventListener('pointerup', (e)=>{
  if (!dragging) return; dragging=false; const cue = balls.find(b=>b.n===0 && !b.potted); if (!cue) return;
  const p = pointerPos(e); const dx = p.x - cue.x, dy = p.y - cue.y; const dist = Math.hypot(dx,dy); if (dist < 4) return;
  // shot impulse opposite to drag direction
  const angle = Math.atan2(dy,dx); const power = Math.min(25, dist * 0.12);
  // apply user-selected multiplier from slider
  const multiplier = Number(powerSlider ? powerSlider.value : 1);
  const maxPower = 40; // slightly increased max when multiplier high
  const shotPower = Math.min(maxPower, power * multiplier);
  cue.vx = -Math.cos(angle) * shotPower; cue.vy = -Math.sin(angle) * shotPower;
  shotFired = true; shotPottedCount = 0; // track pots during shot
});

// power UI events
if (powerSlider){
  const updatePowerLabel = ()=>{ powerValue.textContent = `${Math.round(Number(powerSlider.value)*100)}%`; };
  powerSlider.addEventListener('input', ()=>{ updatePowerLabel(); powBtns.forEach(b=>b.classList.remove('active')); });
  updatePowerLabel();
}
powBtns.forEach(btn=>{
  btn.addEventListener('click', (e)=>{
    const v = Number(btn.dataset.val);
    if (powerSlider) powerSlider.value = v;
    powBtns.forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    if (powerValue) powerValue.textContent = `${Math.round(v*100)}%`;
  });
});

function pointerPos(e){
  const r = canvas.getBoundingClientRect(); return {x:(e.clientX - r.left), y:(e.clientY - r.top)};
}

// handle potted count increment when a ball is potted right away
// We'll check during updatePhysics: when ball.potted set, we push to lastPottedThisShot
// Count non-cue potted

// UI and game actions
newBtn.addEventListener('click', ()=>{ if (confirm('Start a new game?')) setupGame();});
placeBtn.addEventListener('click', ()=>{ ballInHand = true; alert('Place the cue ball by tapping on the table.'); });

function updateUI(){
  let p1 = assigned[1]||'—', p2 = assigned[2]||'—';
  turnEl.textContent = `Player ${currentPlayer}'s turn • Solids: ${p1} • Stripes: ${p2}`;
  scoreEl.textContent = `P1: ${scores[1]} • P2: ${scores[2]}`;
}

// init
setupGame(); draw(); requestAnimationFrame(step);

// small helper: reset potted flags and counts after potting
setInterval(()=>{
  for (let b of balls){ if (b.potted) b.vx=b.vy=0; }
}, 1000);

// utilities
function rand(min,max){return Math.random()*(max-min)+min}
