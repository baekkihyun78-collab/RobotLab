import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as G from "./gait.js";

const DEG = 180 / Math.PI;
const GRAV = 9.81;
const SIM_DT = 1 / 120; // 고정 시뮬레이션 주기 (ZMP 미분 계산을 안정적으로 하기 위함)

// ---------------- 파라미터 ----------------
const DEFAULTS = { stepLength: 0.2, stepHeight: 0.06, stepTime: 0.6, height: 0.76, sway: 0.03, doubleSupport: 0.2, armSwing: 0.8, speed: 1 };
const P = { ...DEFAULTS };
const PARAM_DEFS = [
  ["stepLength", "보폭", 0, 0.35, 0.005, (v) => `${(v * 100).toFixed(1)}cm`],
  ["stepHeight", "발 높이", 0, 0.15, 0.005, (v) => `${(v * 100).toFixed(1)}cm`],
  ["stepTime", "스텝 시간", 0.35, 1.2, 0.01, (v) => `${v.toFixed(2)}s`],
  ["height", "골반 높이", 0.62, 0.8, 0.005, (v) => `${(v * 100).toFixed(1)}cm`],
  ["sway", "좌우 흔들림", 0, 0.08, 0.001, (v) => `${(v * 100).toFixed(1)}cm`],
  ["doubleSupport", "양발 지지", 0, 0.4, 0.01, (v) => `${(v * 100).toFixed(0)}%`],
  ["armSwing", "팔 흔들기", 0, 1.5, 0.05, (v) => `×${v.toFixed(2)}`],
  ["speed", "재생 속도", 0.1, 1.5, 0.05, (v) => `×${v.toFixed(2)}`],
];

const sim = {
  mode: "walk",
  phase: 0, // 걷기: 누적 스텝 수
  time: 0, // 스쿼트·체중 이동용 시간
  simTime: 0,
  odo: 0, // 현재 지지발의 월드 x 위치 (트레드밀 방식 표현용)
  lastStep: 0,
  paused: false,
  acc: 0,
  hist: [], // 최근 COM 월드 좌표 3개
  accF: [0, 0, 0], // 저역통과 필터된 COM 가속도
  com: new THREE.Vector3(),
  zmp: [0, 0], // 상대 좌표 (x, z)
  pose: null,
  ik: [null, null],
  plot: [],
};

// ---------------- 씬 ----------------
const view = document.getElementById("view");
const overlay = document.getElementById("overlay");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e141b);
scene.fog = new THREE.Fog(0x0e141b, 5, 12);
const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 60);
camera.position.set(1.6, 1.2, 2.2);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 0.65, 0);
orbit.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(2, 5, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
scene.add(sun, sun.target);

const grid = new THREE.GridHelper(20, 40, 0x334155, 0x1e2733);
scene.add(grid);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ---------------- 로봇 모델 ----------------
const mBody = new THREE.MeshStandardMaterial({ color: 0xd9dde3, metalness: 0.3, roughness: 0.45 });
const mDark = new THREE.MeshStandardMaterial({ color: 0x2b313b, metalness: 0.5, roughness: 0.4 });
const mAccent = new THREE.MeshStandardMaterial({ color: 0xf5b400, metalness: 0.2, roughness: 0.5 });
const mVisor = new THREE.MeshStandardMaterial({ color: 0x3fb6ff, emissive: 0x0b3a55, metalness: 0.6, roughness: 0.2 });

const massParts = []; // { obj, m }
function mesh(geo, mat, parent, pos = [0, 0, 0], mass = 0) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(...pos);
  o.castShadow = true;
  parent.add(o);
  if (mass) massParts.push({ obj: o, m: mass });
  return o;
}
const group = (parent, pos = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(...pos);
  parent.add(g);
  return g;
};
const cyl = (r, h) => new THREE.CylinderGeometry(r, r, h, 24);
const sph = (r) => new THREE.SphereGeometry(r, 24, 16);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);

const robot = group(scene);
const pelvis = group(robot);
mesh(box(0.14, 0.1, 0.28), mDark, pelvis, [0, 0.03, 0], 8);
// 몸통과 머리
mesh(box(0.2, 0.42, 0.32), mBody, pelvis, [0, 0.33, 0], 26);
mesh(box(0.21, 0.08, 0.2), mAccent, pelvis, [0.005, 0.42, 0]);
mesh(cyl(0.04, 0.08), mDark, pelvis, [0, 0.58, 0]);
mesh(box(0.2, 0.2, 0.18), mBody, pelvis, [0, 0.71, 0], 4);
mesh(box(0.02, 0.07, 0.15), mVisor, pelvis, [0.1, 0.72, 0]);

const B = G.BODY;
const legs = [1, -1].map((side) => {
  const hipRoll = group(pelvis, [0, 0, side * B.hipW]);
  const hipPitch = group(hipRoll);
  mesh(sph(0.065), mDark, hipPitch);
  mesh(cyl(0.055, B.thigh), mBody, hipPitch, [0, -B.thigh / 2, 0], 6);
  const knee = group(hipPitch, [0, -B.thigh, 0]);
  mesh(sph(0.058), mAccent, knee);
  mesh(cyl(0.048, B.shank), mBody, knee, [0, -B.shank / 2, 0], 3);
  const ankleP = group(knee, [0, -B.shank, 0]);
  const ankleR = group(ankleP);
  mesh(sph(0.045), mDark, ankleR);
  mesh(box(B.foot.back + B.foot.front, 0.04, B.foot.half * 2), mDark, ankleR, [(B.foot.front - B.foot.back) / 2, -B.ankleH + 0.02, 0], 1);
  return { side, hipRoll, hipPitch, knee, ankleP, ankleR };
});

const arms = [1, -1].map((side) => {
  const roll = group(pelvis, [0, 0.5, side * 0.215]);
  roll.rotation.x = -side * 0.08;
  const pitch = group(roll);
  mesh(sph(0.05), mDark, pitch);
  mesh(cyl(0.04, 0.28), mBody, pitch, [0, -0.14, 0], 2);
  const elbow = group(pitch, [0, -0.28, 0]);
  mesh(sph(0.042), mAccent, elbow);
  mesh(cyl(0.035, 0.24), mBody, elbow, [0, -0.12, 0], 1.5);
  mesh(sph(0.045), mDark, elbow, [0, -0.26, 0]);
  return { side, pitch, elbow };
});
const totalMass = massParts.reduce((s, p) => s + p.m, 0);

// ---------------- 시각화 마커 ----------------
function lineLoop(color, n = 16) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const l = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color }));
  l.frustumCulled = false;
  scene.add(l);
  return l;
}
function setLoop(loop, pts2d, y = 0.004) {
  const a = loop.geometry.attributes.position;
  pts2d.forEach((p, i) => a.setXYZ(i, p[0], y, p[1]));
  loop.geometry.setDrawRange(0, pts2d.length);
  a.needsUpdate = true;
}
const supportLoop = lineLoop(0x3fb6ff);
const nextStepLoop = lineLoop(0x5b6b7d);
const supportFill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x3fb6ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
scene.add(supportFill);

const comBall = new THREE.Mesh(sph(0.03), new THREE.MeshBasicMaterial({ color: 0xf5b400, depthTest: false }));
comBall.renderOrder = 10;
const comDisc = new THREE.Mesh(new THREE.CircleGeometry(0.02, 24), new THREE.MeshBasicMaterial({ color: 0xf5b400 }));
comDisc.rotation.x = -Math.PI / 2;
const zmpMat = new THREE.MeshBasicMaterial({ color: 0x3ddc84 });
const zmpDisc = new THREE.Mesh(new THREE.RingGeometry(0.018, 0.032, 24), zmpMat);
zmpDisc.rotation.x = -Math.PI / 2;
const comLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const comLine = new THREE.Line(comLineGeo, new THREE.LineDashedMaterial({ color: 0xf5b400, dashSize: 0.03, gapSize: 0.02 }));
comLine.frustumCulled = false;
scene.add(comBall, comDisc, zmpDisc, comLine);

// ---------------- 포즈 적용 ----------------
function computePose() {
  if (sim.mode === "walk") return G.walkPose(sim.phase, P);
  if (sim.mode === "squat") return G.squatPose(sim.time, P);
  return G.shiftPose(sim.time, P);
}

function applyPose(pose) {
  pelvis.position.set(...pose.pelvis);
  legs.forEach((leg, i) => {
    const hip = [pose.pelvis[0], pose.pelvis[1], pose.pelvis[2] + leg.side * B.hipW];
    const ik = G.legIK(hip, pose.feet[i].pos);
    sim.ik[i] = ik;
    leg.hipRoll.rotation.x = ik.roll;
    leg.hipPitch.rotation.z = ik.pitch;
    leg.knee.rotation.z = -ik.knee;
    leg.ankleP.rotation.z = ik.ankleP;
    leg.ankleR.rotation.x = ik.ankleR;
  });
  // 팔은 반대쪽 다리와 함께 흔들림
  arms.forEach((arm, i) => {
    const opp = sim.ik[1 - i];
    const swing = sim.mode === "walk" ? P.armSwing * opp.pitch : 0;
    arm.pitch.rotation.z = swing;
    arm.elbow.rotation.z = 0.25 + Math.max(0, swing) * 0.6;
  });
  robot.updateMatrixWorld(true);
}

const tmpV = new THREE.Vector3();
function computeCOM(out) {
  out.set(0, 0, 0);
  for (const p of massParts) out.addScaledVector(p.obj.getWorldPosition(tmpV), p.m);
  return out.multiplyScalar(1 / totalMass);
}

function resetDynamics() {
  sim.hist = [];
  sim.accF = [0, 0, 0];
}

function simStep() {
  if (sim.mode === "walk") {
    sim.phase += SIM_DT / P.stepTime;
  } else {
    sim.time += SIM_DT;
  }
  sim.simTime += SIM_DT;
  const pose = computePose();
  if (sim.mode === "walk" && pose.step !== sim.lastStep) {
    sim.odo += P.stepLength * (pose.step - sim.lastStep);
    sim.lastStep = pose.step;
  }
  sim.pose = pose;
  applyPose(pose);

  // COM (월드 좌표로 저장해야 스텝 전환 시 좌표 이동에 영향받지 않음)
  computeCOM(sim.com);
  const cw = [sim.com.x + sim.odo, sim.com.y, sim.com.z];
  sim.hist.push(cw);
  if (sim.hist.length > 3) sim.hist.shift();
  if (sim.hist.length === 3) {
    const [a, b, c] = sim.hist;
    const k = 0.25; // 저역통과 필터 계수
    for (let j = 0; j < 3; j++) {
      const accRaw = (c[j] - 2 * b[j] + a[j]) / (SIM_DT * SIM_DT);
      sim.accF[j] += k * (accRaw - sim.accF[j]);
    }
  }
  // 카트–테이블 모델: ZMP = COM − (h / g) · COM의 수평 가속도
  const h = sim.com.y;
  sim.zmp = [sim.com.x - (h / GRAV) * sim.accF[0], sim.com.z - (h / GRAV) * sim.accF[2]];

  sim.plot.push([sim.simTime, sim.com.z, sim.zmp[1]]);
  while (sim.plot.length && sim.simTime - sim.plot[0][0] > 4) sim.plot.shift();
}

// ---------------- UI ----------------
const paramBox = document.getElementById("params");
const paramInputs = {};
PARAM_DEFS.forEach(([key, label, min, max, step, fmt]) => {
  const row = document.createElement("div");
  row.className = "ctrl";
  row.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${P[key]}"><output>${fmt(P[key])}</output>`;
  paramBox.appendChild(row);
  const input = row.querySelector("input"), out = row.querySelector("output");
  input.addEventListener("input", () => {
    P[key] = parseFloat(input.value);
    out.textContent = fmt(P[key]);
  });
  paramInputs[key] = { set(v) { P[key] = v; input.value = v; out.textContent = fmt(v); } };
});

document.querySelectorAll("[data-mode]").forEach((b) =>
  b.addEventListener("click", () => {
    sim.mode = b.dataset.mode;
    document.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("primary", x === b));
    sim.time = 0;
    resetDynamics();
  })
);
const btnPause = document.getElementById("btn-pause");
btnPause.onclick = () => {
  sim.paused = !sim.paused;
  btnPause.textContent = sim.paused ? "▶ 재생" : "⏸ 일시정지";
};
document.getElementById("btn-rec").onclick = () => {
  const v = G.recommendedSway(P, sim.com.y || 0.85);
  paramInputs.sway.set(Math.round(v * 1000) / 1000);
};
document.getElementById("btn-reset").onclick = () => {
  Object.entries(DEFAULTS).forEach(([k, v]) => paramInputs[k].set(v));
  resetDynamics();
};

// ---------------- 그래프 ----------------
const plotCanvas = document.getElementById("plot");
const pctx = plotCanvas.getContext("2d");
function drawPlot() {
  const dpr = Math.min(window.devicePixelRatio, 2);
  const W = plotCanvas.clientWidth, H = plotCanvas.clientHeight;
  if (plotCanvas.width !== W * dpr) { plotCanvas.width = W * dpr; plotCanvas.height = H * dpr; }
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pctx.clearRect(0, 0, W, H);
  const range = 0.2;
  const yOf = (z) => H / 2 - (z / range) * (H / 2 - 6);
  // 발 영역
  pctx.fillStyle = "rgba(63,182,255,0.14)";
  for (const s of [1, -1]) {
    const z0 = s * B.hipW - B.foot.half, z1 = s * B.hipW + B.foot.half;
    pctx.fillRect(0, yOf(z1), W, yOf(z0) - yOf(z1));
  }
  pctx.fillStyle = "#9aa7b5";
  pctx.font = "11px system-ui, sans-serif";
  pctx.fillText("왼발", 6, yOf(B.hipW) + 4);
  pctx.fillText("오른발", 6, yOf(-B.hipW) + 4);
  pctx.strokeStyle = "#243041";
  pctx.beginPath(); pctx.moveTo(0, H / 2); pctx.lineTo(W, H / 2); pctx.stroke();
  if (sim.plot.length < 2) return;
  const t1 = sim.plot[sim.plot.length - 1][0], t0 = t1 - 4;
  const xOf = (t) => ((t - t0) / 4) * W;
  for (const [idx, color] of [[1, "#f5b400"], [2, "#3ddc84"]]) {
    pctx.strokeStyle = color;
    pctx.lineWidth = 2;
    pctx.beginPath();
    sim.plot.forEach((d, i) => {
      const x = xOf(d[0]), y = yOf(Math.max(-range, Math.min(range, d[idx])));
      i ? pctx.lineTo(x, y) : pctx.moveTo(x, y);
    });
    pctx.stroke();
  }
}

// ---------------- 렌더 루프 ----------------
const readout = document.getElementById("readout");
const stab = document.getElementById("stab");
let prevPelvisX = 0;

function updateVisuals() {
  const pose = sim.pose;
  // 지지 다각형: 바닥에 닿은 발들의 볼록 껍질
  const corners = [];
  pose.feet.forEach((f) => f.contact && corners.push(...G.footCorners(f.pos)));
  const hull = G.convexHull(corners);
  setLoop(supportLoop, hull);
  const fillPts = [];
  for (let i = 1; i < hull.length - 1; i++) fillPts.push(hull[0], hull[i], hull[i + 1]);
  supportFill.geometry.setFromPoints(fillPts.map((p) => new THREE.Vector3(p[0], 0.003, p[1])));

  if (sim.mode === "walk") {
    const swingSide = pose.stance === 0 ? -1 : 1;
    setLoop(nextStepLoop, G.footCorners([P.stepLength, 0, swingSide * B.hipW]));
    nextStepLoop.visible = !pose.double;
  } else nextStepLoop.visible = false;

  const margin = G.signedMargin(hull, sim.zmp);
  const stable = margin >= 0;
  zmpMat.color.set(stable ? 0x3ddc84 : 0xff5d5d);
  zmpDisc.position.set(sim.zmp[0], 0.006, sim.zmp[1]);
  comBall.position.copy(sim.com);
  comDisc.position.set(sim.com.x, 0.005, sim.com.z);
  const lp = comLineGeo.attributes.position;
  lp.setXYZ(0, sim.com.x, sim.com.y, sim.com.z);
  lp.setXYZ(1, sim.com.x, 0, sim.com.z);
  lp.needsUpdate = true;
  comLine.computeLineDistances();

  // 트레드밀 표현: 바닥 격자를 이동시키고 카메라가 골반을 따라감
  grid.position.x = -(((sim.odo % 0.5) + 0.5) % 0.5);
  const dx = pose.pelvis[0] - prevPelvisX;
  prevPelvisX = pose.pelvis[0];
  camera.position.x += dx;
  orbit.target.x += dx;
  sun.position.x = pose.pelvis[0] + 2;
  sun.target.position.set(pose.pelvis[0], 0, 0);

  stab.textContent = stable ? "안정" : "불안정";
  stab.className = `status ${stable ? "ok" : "bad"}`;
  const fmt = (ik) => `${(ik.roll * DEG).toFixed(0).padStart(4)} ${(ik.pitch * DEG).toFixed(0).padStart(4)} ${(ik.knee * DEG).toFixed(0).padStart(4)} ${(ik.ankleP * DEG).toFixed(0).padStart(4)}`;
  const clamped = sim.ik.some((ik) => ik.clamped);
  readout.textContent =
    `ZMP 여유     ${(margin * 100).toFixed(1)} cm ${stable ? "(지지 다각형 안)" : "(밖 → 넘어짐 위험)"}\n` +
    `COM 높이     ${(sim.com.y * 100).toFixed(1)} cm\n` +
    `권장 흔들림  ${(G.recommendedSway(P, sim.com.y) * 100).toFixed(1)} cm\n` +
    `\n관절(°)   롤  피치  무릎  발목\n` +
    `왼다리  ${fmt(sim.ik[0])}\n` +
    `오른다리${fmt(sim.ik[1])}` +
    (clamped ? `\n\n⚠ 다리 길이 초과: 골반 높이나 보폭을 줄이세요` : "");

  const phaseLabel =
    sim.mode === "walk" ? (pose.double ? "양발 지지" : pose.stance === 0 ? "왼발 지지 · 오른발 스윙" : "오른발 지지 · 왼발 스윙") : sim.mode === "squat" ? "스쿼트" : "체중 이동";
  const speed = sim.mode === "walk" ? ` · 속도 ${(P.stepLength / P.stepTime).toFixed(2)} m/s` : "";
  overlay.innerHTML = `${phaseLabel}${speed}<br>이동 거리 ${sim.odo.toFixed(1)} m`;
}

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view);
resize();

const clock = new THREE.Clock();
function loop() {
  const frameDt = Math.min(clock.getDelta(), 0.1);
  if (!sim.paused) {
    sim.acc += frameDt * P.speed;
    let n = 0;
    while (sim.acc >= SIM_DT && n < 30) {
      simStep();
      sim.acc -= SIM_DT;
      n++;
    }
    if (n === 30) sim.acc = 0;
  }
  updateVisuals();
  drawPlot();
  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// 초기화: 몇 스텝 미리 계산해 가속도 필터를 안정화
for (let i = 0; i < 6; i++) simStep();
prevPelvisX = sim.pose.pelvis[0];
loop();
