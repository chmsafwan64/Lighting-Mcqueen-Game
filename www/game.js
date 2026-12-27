const canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
const resize = () => { canvas.width = innerWidth; canvas.height = innerHeight; };
addEventListener('resize', resize); resize();

const input = { left:false, right:false, gas:false, brake:false, drift:false, boost:false, steer:0 };
const keys = {};
addEventListener('keydown', e => keys[e.key.toLowerCase()] = true);
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

// Simple Web Audio synth loop
let audioCtx, osc, gain;
document.getElementById('audioBtn').onclick = () => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    osc = audioCtx.createOscillator(); gain = audioCtx.createGain();
    osc.type = 'sawtooth'; gain.gain.value = 0.03;
    osc.connect(gain); gain.connect(audioCtx.destination); osc.start();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const muted = gain.gain.value === 0;
  gain.gain.value = muted ? 0.035 : 0;
  document.getElementById('audioBtn').textContent = muted ? 'Sound: ON' : 'Sound: OFF';
};

// Wheel & D-pad touch helpers
const wheel = document.getElementById('wheel');
let wheelActive = false;
const setWheel = e => {
  const r = wheel.getBoundingClientRect(), t = e.touches ? e.touches[0] : e;
  const dx = (t.clientX - (r.left + r.width/2)) / (r.width/2);
  input.steer = Math.max(-1, Math.min(1, dx));
  wheel.style.transform = `rotate(${input.steer * 55}deg)`;
};
wheel.addEventListener('touchstart', e => { wheelActive = true; setWheel(e); });
wheel.addEventListener('touchmove', e => { if (wheelActive) setWheel(e); });
wheel.addEventListener('touchend', () => { wheelActive = false; input.steer = 0; wheel.style.transform = ''; });

const bindHold = (id, prop) => {
  const el = document.getElementById(id);
  const on = e => { e.preventDefault(); input[prop] = true; };
  const off = () => input[prop] = false;
  ['touchstart','mousedown'].forEach(ev => el.addEventListener(ev, on));
  ['touchend','touchcancel','mouseup','mouseleave'].forEach(ev => el.addEventListener(ev, off));
};
bindHold('gas','gas'); bindHold('drift','drift'); bindHold('boost','boost');

const dpad = document.getElementById('dpad');
dpad.addEventListener('touchmove', e => {
  const r = dpad.getBoundingClientRect(), t = e.touches[0];
  const nx = (t.clientX - (r.left + r.width/2)) / (r.width/2);
  const ny = (t.clientY - (r.top + r.height/2)) / (r.height/2);
  input.left = nx < -0.25; input.right = nx > 0.25; input.gas = ny < -0.25; input.brake = ny > 0.25;
});
dpad.addEventListener('touchend', () => { input.left = input.right = input.gas = input.brake = false; });

const makeCar = (num, color, x, y, ai) => ({ num, color, x, y, vx:0, vy:0, angle:0, speed:0, nitro:100, lap:1, ai, sparks:[] });
const cars = [
  makeCar('94', '#d92626', 0, 0, false),
  makeCar('42', '#2563eb', 0, -48, true),
  makeCar('10', '#16a34a', 0, 48, true),
];

const trackR = 420;
function update() {
  const kLeft = keys['arrowleft'] || keys['a'] || input.left;
  const kRight = keys['arrowright'] || keys['d'] || input.right;
  const kGas = keys['arrowup'] || keys['w'] || input.gas;
  const kDrift = keys[' '] || input.drift;
  const kBoost = keys['shift'] || input.boost;

  for (const c of cars) {
    let steer = input.steer || (kRight - kLeft);
    let throttle = kGas ? 1 : 0.25;
    let drifting = kDrift;
    let boosting = kBoost && c.nitro > 1;

    if (c.ai) {
      const targetAngle = Math.atan2(c.y, c.x) + Math.PI / 2;
      let diff = ((targetAngle - c.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      steer = Math.max(-1, Math.min(1, diff * 2.2));
      throttle = c.num === '42' ? 0.92 : 0.84;
      drifting = Math.abs(diff) > 0.35;
      boosting = false;
    }

    const maxSpd = boosting ? 11.5 : 8.2;
    c.speed += (throttle * maxSpd - c.speed) * 0.04;
    c.angle += steer * (drifting ? 0.062 : 0.042) * Math.min(1, Math.abs(c.speed) / 3);
    if (boosting) c.nitro = Math.max(0, c.nitro - 1.2); else c.nitro = Math.min(100, c.nitro + 0.25);

    const targetVx = Math.cos(c.angle) * c.speed;
    const targetVy = Math.sin(c.angle) * c.speed;
    const grip = drifting ? 0.06 : 0.2;
    c.vx += (targetVx - c.vx) * grip;
    c.vy += (targetVy - c.vy) * grip;
    c.x += c.vx; c.y += c.vy;

    const dist = Math.hypot(c.x, c.y) || 1;
    if (dist < trackR - 95 || dist > trackR + 95) {
      const clamped = Math.max(trackR - 95, Math.min(trackR + 95, dist));
      c.x = (c.x / dist) * clamped; c.y = (c.y / dist) * clamped;
      c.speed *= 0.92;
    }

    if (drifting && Math.abs(c.speed) > 4) {
      c.sparks.push({ x: c.x - Math.cos(c.angle)*22, y: c.y - Math.sin(c.angle)*22, life: 16 });
    }
    c.sparks.forEach(s => s.life--);
    c.sparks = c.sparks.filter(s => s.life > 0);
  }

  if (osc && audioCtx && audioCtx.state === 'running') {
    osc.frequency.value = 75 + Math.abs(cars[0].speed) * 18;
  }
}

function draw() {
  const p = cars[0];
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#ff8c42'); grad.addColorStop(0.55, '#2b1b3d'); grad.addColorStop(1, '#120d1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width/2 - p.x, canvas.height/2 - p.y);

  ctx.strokeStyle = '#333742'; ctx.lineWidth = 210;
  ctx.beginPath(); ctx.arc(0, 0, trackR, 0, Math.PI*2); ctx.stroke();
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.setLineDash([18, 18]);
  ctx.beginPath(); ctx.arc(0, 0, trackR, 0, Math.PI*2); ctx.stroke();
  ctx.setLineDash([]);

  for (const c of cars) {
    for (const s of c.sparks) {
      ctx.fillStyle = `rgba(255,190,60,${s.life/16})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, Math.PI*2); ctx.fill();
    }
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(c.angle);
    ctx.fillStyle = c.color; ctx.fillRect(-26, -14, 52, 28);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(c.num, -8, 5);
    ctx.restore();
  }
  ctx.restore();

  const kmh = Math.round(Math.abs(p.speed) * 24);
  document.getElementById('stats').textContent = `CAR #94 · NITRO ${Math.round(p.nitro)}% · ${kmh} KM/H`;
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

(function loop(){ update(); draw(); requestAnimationFrame(loop); })();
