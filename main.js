const canvas = document.getElementById("front-lever");
const ctx = canvas.getContext("2d");

const hbMessage = document.getElementById("successMessage");
const btnClose = document.getElementById("closeWindow");
const buttonsExe = document.querySelectorAll(".btn-opzione");
const descText = document.getElementById("desc-propedeutica");

const slider = document.getElementById("myRange");
const taovalue = document.getElementById("demo");
const angleDisplay = document.getElementById("angle-display");
const holdDisplay = document.getElementById("hold-display");

// Costanti fisiche e di gioco
const DAMPING = 0.94;
const MAX_ANGLE = Math.PI - 0.15;
const MIN_ANGLE = 0;
const GOAL_TETA = Math.PI / 2; // 90 gradi (orizzontale)
const ANGLE_TOLERANCE = 0.08;  // Tolleranza in radianti (~4.5 gradi)
const HOLD_TARGET = 3.0;       // Secondi richiesti per vincere

let animationId = null;
let lastTime = 0;
let delta = 0;
let isVictoryShown = false;
let chiave = "full";

const progressions = {
  'tuck': {
    label: 'Tuck Front Lever',
    radius: 0.42,
    inertia: 16,
    desc: 'Ginocchia al petto: braccio di leva ridotto. Richiede meno forza.'
  },
  'full': {
    label: 'Full Front Lever',
    radius: 0.84,
    inertia: 38,
    desc: 'Corpo completamente esteso: braccio di leva massimo.'
  }
};

// Stato fisico dell'atleta
let l = {
  teta: 0,
  m: 70,
  g: 9.81,
  rcom: progressions.full.radius,
  inertia: progressions.full.inertia,
  omega: 0,
  alpha: 0
};

let taomusc = parseInt(slider.value, 10) || 0;
taovalue.textContent = taomusc;

// Gestione resize del canvas per mantenerlo nitido e ben centrato
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  renderScene();
}
window.addEventListener("resize", resizeCanvas);

// Aggiorna la colorazione dinamica della barra dello slider
function updateSliderFill() {
  const min = parseFloat(slider.min);
  const max = parseFloat(slider.max);
  const val = ((slider.value - min) / (max - min)) * 100;
  slider.style.background = `linear-gradient(to right, #a855f7 0%, #7c3aed ${val}%, #2a2152 ${val}%, #2a2152 100%)`;
}

// Selezione propedeutica
buttonsExe.forEach(button => {
  button.addEventListener("click", () => {
    if (isVictoryShown) return;

    chiave = button.dataset.scelta;
    const opzioneScelta = progressions[chiave];

    buttonsExe.forEach(b => b.classList.remove("attivo"));
    button.classList.add("attivo");

    l.rcom = opzioneScelta.radius;
    l.inertia = opzioneScelta.inertia;
    descText.textContent = opzioneScelta.desc;
    delta = 0;

    startAnimation();
  });
});

// La tua funzione originale per l'angolo delle braccia nel tuck
function armAnglefun(teta) {
  if (teta === 0) {
    return 0;
  } else {
    return Math.PI / 2 + (18 * Math.PI / 180) * teta;
  }
}

// Disegno sbarra e linea guida orizzontale
function drawEnvironment(barX, barY, scale) {
  const armLen = 1.08 * scale;
  const shoulderY = barY + armLen;

  // Linea tratteggiata del target orizzontale (90°)
  ctx.save();
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = delta > 0 ? "rgba(74, 222, 128, 0.5)" : "rgba(168, 85, 247, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barX - 40, shoulderY);
  ctx.lineTo(barX + 2.8 * scale, shoulderY);
  ctx.stroke();

  // Etichetta target
  ctx.fillStyle = "rgba(216, 180, 254, 0.6)";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText("Target 90°", barX + 2.1 * scale, shoulderY - 8);
  ctx.restore();

  // Montanti sbarra
  ctx.strokeStyle = "#4c3d82";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(barX - 45, barY);
  ctx.lineTo(barX - 45, canvas.height - 20);
  ctx.stroke();

  // Sbarra principale
  ctx.strokeStyle = "#e9d5ff";
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(barX - 60, barY);
  ctx.lineTo(barX + 60, barY);
  ctx.stroke();

  // Anello di progresso tenuta (3 secondi) attorno alla sbarra
  if (delta > 0) {
    const progress = Math.min(delta / HOLD_TARGET, 1);
    ctx.strokeStyle = "#4ade80";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(barX, barY, 22, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
    ctx.stroke();
  }
}

// Disegno Full Front Lever (con la tua posizione originale della testa)
function drawFullFrontLever(ctx, barX, barY, state, scale) {
  const torsoLen = 1.0 * scale;
  const armLen = 1.08 * scale;
  const thighLen = 0.85 * scale;
  const shinLen = 0.85 * scale;
  const headRadius = 0.18 * scale;

  const hand = { x: barX, y: barY };
  const shoulder = {
    x: hand.x,
    y: hand.y + armLen
  };
  const hip = {
    x: shoulder.x + Math.sin(state.teta) * torsoLen,
    y: shoulder.y + Math.cos(state.teta) * torsoLen
  };
  const ankle = {
    x: hip.x + Math.sin(state.teta) * (thighLen + shinLen),
    y: hip.y + Math.cos(state.teta) * (thighLen + shinLen)
  };
  // Testa esattamente come l'avevi messa tu
  const head = {
    x: shoulder.x - headRadius * 1.4,
    y: shoulder.y
  };

  drawStickman(ctx, { hand, shoulder, hip, knee: null, ankle, head, headRadius });
}

// Disegno Tuck Front Lever (con la tua posizione originale di gambe e testa)
function drawTuckFrontLever(ctx, barX, barY, state, scale) {
  const torsoLen = 1.0 * scale;
  const armLen = 1.08 * scale;
  const thighLen = 0.85 * scale;
  const shinLen = 0.85 * scale;
  const headRadius = 0.18 * scale;

  const armAngle = armAnglefun(state.teta);
  const thighAngle = state.teta + (55 * Math.PI / 180);
  const shinAngle = state.teta;

  const hand = { x: barX, y: barY };
  const shoulder = {
    x: hand.x + Math.cos(armAngle) * armLen,
    y: hand.y + Math.sin(armAngle) * armLen
  };

  let hip = {
    x: shoulder.x + Math.sin(state.teta) * torsoLen,
    y: shoulder.y + Math.cos(state.teta) * torsoLen
  };

  const max_teta = 110 * Math.PI / 180;
  if (state.teta > max_teta) {
    hip.x = shoulder.x + Math.sin(max_teta) * torsoLen;
    hip.y = shoulder.y + Math.cos(max_teta) * torsoLen;
  }

  let knee = {
    x: hip.x + Math.cos(thighAngle) * thighLen,
    y: hip.y - Math.sin(thighAngle) * thighLen
  };

  const max_thigh_angle = Math.PI;
  if (thighAngle > max_thigh_angle) {
    knee.x = hip.x + Math.cos(max_thigh_angle) * thighLen;
    knee.y = hip.y + Math.sin(max_thigh_angle) * thighLen;
  }

  const ankle = {
    x: knee.x + Math.sin(shinAngle) * shinLen,
    y: knee.y + Math.cos(shinAngle) * shinLen
  };

  // Testa esattamente come l'avevi messa tu
  const head = {
    x: shoulder.x - headRadius * 1.4,
    y: shoulder.y
  };

  drawStickman(ctx, { hand, shoulder, hip, knee, ankle, head, headRadius });
}

// Funzione grafica per l'atleta con estetica viola/neon
function drawStickman(ctx, joints) {
  const { hand, shoulder, hip, knee, ankle, head, headRadius } = joints;
  const isAligned = Math.abs(l.teta - GOAL_TETA) <= ANGLE_TOLERANCE;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Braccia
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.lineTo(shoulder.x, shoulder.y);
  ctx.stroke();

  // Gambe
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(hip.x, hip.y);
  if (knee) {
    ctx.lineTo(knee.x, knee.y);
  }
  ctx.lineTo(ankle.x, ankle.y);
  ctx.stroke();

  // Busto (evidenziato in viola brillante o verde quando in posizione)
  ctx.save();
  ctx.strokeStyle = isAligned ? "#4ade80" : "#a855f7";
  ctx.shadowColor = isAligned ? "rgba(74, 222, 128, 0.7)" : "rgba(168, 85, 247, 0.8)";
  //ctx.shadowBlur = 14;
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(shoulder.x, shoulder.y);
  ctx.lineTo(hip.x, hip.y);
  ctx.stroke();
  ctx.restore();

  // Testa
  ctx.fillStyle = "#18132e";
  ctx.strokeStyle = isAligned ? "#4ade80" : "#d8b4fe";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(head.x, head.y, headRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Articolazioni (mano, spalla e anca)
  ctx.fillStyle = "#f3f0ff";
  [hand, shoulder, hip].forEach(pt => {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
}

// Render completo della scena centrata e proporzionata
function renderScene() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Calcolo scala dinamica in base alla grandezza del canvas
  const scale = Math.min(canvas.width / 4.2, canvas.height / 3.6, 125);
  const barX = canvas.width * 0.28;
  const barY = canvas.height * 0.16;

  drawEnvironment(barX, barY, scale);

  if (chiave === "tuck") {
    drawTuckFrontLever(ctx, barX, barY, l, scale);
  } else {
    drawFullFrontLever(ctx, barX, barY, l, scale);
  }

  // Aggiorna telemetria UI
  const deg = Math.round((l.teta * 180) / Math.PI);
  angleDisplay.textContent = `${deg}°`;
  holdDisplay.textContent = `${delta.toFixed(1)} / ${HOLD_TARGET.toFixed(1)} s`;
}

function victory() {
  isVictoryShown = true;
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }
  renderScene();
  hbMessage.showModal();
}

btnClose.addEventListener("click", () => {
  hbMessage.close();
  isVictoryShown = false;
  delta = 0;
  startAnimation();
});

// Loop fisico
function callback(timestamp) {
  if (isVictoryShown) return;

  if (!lastTime) lastTime = timestamp;
  const elapsed = Math.min((timestamp - lastTime) / 1000, 0.05);
  lastTime = timestamp;

  // Calcolo momenti torcenti
  const taograv = l.rcom * l.m * l.g * Math.sin(l.teta);
  const taoref = taomusc - taograv;

  l.alpha = taoref / l.inertia;
  l.omega += l.alpha * elapsed;
  l.omega *= DAMPING;
  l.teta += l.omega * elapsed;

  // Limiti fisici
  if (l.teta > MAX_ANGLE) {
    l.teta = MAX_ANGLE;
    l.omega = 0;
  } else if (l.teta < MIN_ANGLE) {
    l.teta = MIN_ANGLE;
    l.omega = 0;
  }

  // Controllo tenuta isometrica a 90°
  if (Math.abs(l.teta - GOAL_TETA) <= ANGLE_TOLERANCE) {
    delta += elapsed;
    if (delta >= HOLD_TARGET) {
      delta = HOLD_TARGET;
      victory();
      return;
    }
  } else {
    delta = 0;
  }

  renderScene();

  const isNearlyStopped =
    Math.abs(l.omega) < 0.001 &&
    Math.abs(l.alpha) < 0.001 &&
    delta === 0;

  if (isNearlyStopped) {
    animationId = null;
  } else {
    animationId = requestAnimationFrame(callback);
  }
}

function startAnimation() {
  if (isVictoryShown) return;
  if (!animationId) {
    lastTime = performance.now();
    animationId = requestAnimationFrame(callback);
  }
}

slider.oninput = function () {
  if (isVictoryShown) return;
  taomusc = parseInt(this.value, 10) || 0;
  taovalue.textContent = taomusc;
  updateSliderFill();
  startAnimation();
};

// Inizializzazione all'avvio
updateSliderFill();
resizeCanvas();