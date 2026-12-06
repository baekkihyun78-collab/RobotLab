import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import * as K from "./kinematics.js";

const DEG = Math.PI / 180;
const HOME = [0, -90, 90, -90, -90, 0].map((d) => d * DEG);

// ---------------- 상태 ----------------
const state = {
  mode: "fk", // "fk" | "ik"
  q: [...HOME],
  target: null, // 목표 자세 (4x4 row-major)
  ikErr: 0,
  demo: null, // { t, center, radius }
  tween: null, // { from, to, t, dur }
  dirty: true,
};

// ---------------- 씬 구성 ----------------
const view = document.getElementById("view");
const overlay = document.getElementById("overlay");
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
view.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e141b);
scene.fog = new THREE.Fog(0x0e141b, 4, 9);

const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 50);
camera.position.set(1.1, 0.9, 1.3);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(-0.2, 0.3, 0);
orbit.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(2, 4, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
scene.add(sun);

const grid = new THREE.GridHelper(4, 40, 0x334155, 0x1e2733);
scene.add(grid);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShadowMaterial({ opacity: 0.35 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// 로봇 좌표계는 Z-up. Three.js(Y-up)에 맞추기 위해 루트를 X축으로 -90° 회전
const root = new THREE.Group();
root.rotation.x = -Math.PI / 2;
scene.add(root);

const matLink = new THREE.MeshStandardMaterial({ color: 0xd9dde3, metalness: 0.3, roughness: 0.45 });
const matJoint = new THREE.MeshStandardMaterial({ color: 0x2b313b, metalness: 0.5, roughness: 0.4 });
const matAccent = new THREE.MeshStandardMaterial({ color: 0xf5b400, metalness: 0.2, roughness: 0.5 });

const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 32);
const UP = new THREE.Vector3(0, 1, 0);
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpD = new THREE.Vector3();

function makeCyl(mat, radius) {
  const m = new THREE.Mesh(cylGeo, mat);
  m.userData.r = radius;
  m.castShadow = true;
  root.add(m);
  return m;
}
// 원기둥을 a→b 선분에 맞춤
function placeBetween(mesh, a, b) {
  tmpA.set(...a); tmpB.set(...b);
  tmpD.subVectors(tmpB, tmpA);
  const len = tmpD.length();
  mesh.visible = len > 1e-4;
  if (!mesh.visible) return;
  mesh.position.addVectors(tmpA, tmpB).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmpD.normalize());
  mesh.scale.set(mesh.userData.r, len, mesh.userData.r);
}
// 원기둥을 중심점 c, 축 방향 dir로 배치
function placeAxis(mesh, c, dir, len) {
  tmpD.set(...dir).normalize();
  mesh.position.set(...c);
  mesh.quaternion.setFromUnitVectors(UP, tmpD);
  mesh.scale.set(mesh.userData.r, len, mesh.userData.r);
}

// 베이스
const base = makeCyl(matJoint, 0.085);
placeBetween(base, [0, 0, 0], [0, 0, 0.04]);
const baseRing = makeCyl(matAccent, 0.088);
placeBetween(baseRing, [0, 0, 0.04], [0, 0, 0.05]);

const joints = Array.from({ length: 6 }, (_, i) => makeCyl(i % 2 ? matJoint : matJoint, 0.055));
const jointCaps = Array.from({ length: 6 }, () => makeCyl(matAccent, 0.057));
const links = Array.from({ length: 12 }, () => makeCyl(matLink, 0.042));

// 그리퍼 (말단 좌표계에 붙음, z축이 공구 방향)
const gripper = new THREE.Group();
gripper.matrixAutoUpdate = false;
root.add(gripper);
const palm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.025), matJoint);
palm.position.z = 0.012;
const f1 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.022, 0.06), matAccent);
f1.position.set(0.033, 0, 0.055);
const f2 = f1.clone();
f2.position.x = -0.033;
gripper.add(palm, f1, f2, new THREE.AxesHelper(0.12));
gripper.traverse((o) => (o.castShadow = true));

// 목표 마커
const targetObj = new THREE.Group();
targetObj.add(
  new THREE.Mesh(new THREE.SphereGeometry(0.025, 24, 16), new THREE.MeshBasicMaterial({ color: 0x3fb6ff, transparent: true, opacity: 0.5 })),
  new THREE.AxesHelper(0.1)
);
root.add(targetObj);

const tcontrols = new TransformControls(camera, renderer.domElement);
tcontrols.setSize(0.7);
tcontrols.addEventListener("dragging-changed", (e) => (orbit.enabled = !e.value));
tcontrols.addEventListener("objectChange", () => {
  const p = targetObj.position;
  setTargetPose([p.x, p.y, p.z], currentTargetRpy());
  syncTargetSliders();
});
scene.add(tcontrols);

// 말단 궤적
const TRAIL_N = 600;
const trailPos = new Float32Array(TRAIL_N * 3);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPos, 3));
trailGeo.setDrawRange(0, 0);
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xf5b400 }));
trail.frustumCulled = false;
root.add(trail);
let trailCount = 0, lastTrail = null;
function pushTrail(p) {
  if (lastTrail && Math.hypot(p[0] - lastTrail[0], p[1] - lastTrail[1], p[2] - lastTrail[2]) < 0.004) return;
  lastTrail = p;
  if (trailCount < TRAIL_N) trailCount++;
  else trailPos.copyWithin(0, 3);
  trailPos.set(p, (trailCount - 1) * 3);
  trailGeo.setDrawRange(0, trailCount);
  trailGeo.attributes.position.needsUpdate = true;
}

// ---------------- UI ----------------
function makeSlider(container, { label, min, max, step, value, fmt = (v) => v.toFixed(0) }) {
  const row = document.createElement("div");
  row.className = "ctrl";
  row.innerHTML = `<label>${label}</label><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><output></output>`;
  container.appendChild(row);
  const input = row.querySelector("input"), out = row.querySelector("output");
  const s = {
    input,
    get value() { return parseFloat(input.value); },
    set(v) { input.value = v; out.textContent = fmt(parseFloat(input.value)); },
  };
  s.set(value);
  input.addEventListener("input", () => (out.textContent = fmt(parseFloat(input.value))));
  return s;
}

const jointSliders = HOME.map((q, i) =>
  makeSlider(document.getElementById("joint-sliders"), { label: `J${i + 1}`, min: -180, max: 180, step: 0.5, value: q / DEG, fmt: (v) => `${v.toFixed(1)}°` })
);
jointSliders.forEach((s, i) =>
  s.input.addEventListener("input", () => {
    stopMotion();
    state.q[i] = s.value * DEG;
    state.dirty = true;
  })
);

const tBox = document.getElementById("target-sliders");
const tSliders = {
  x: makeSlider(tBox, { label: "X (m)", min: -0.9, max: 0.9, step: 0.005, value: 0, fmt: (v) => v.toFixed(3) }),
  y: makeSlider(tBox, { label: "Y (m)", min: -0.9, max: 0.9, step: 0.005, value: 0, fmt: (v) => v.toFixed(3) }),
  z: makeSlider(tBox, { label: "Z (m)", min: -0.3, max: 1.0, step: 0.005, value: 0, fmt: (v) => v.toFixed(3) }),
  roll: makeSlider(tBox, { label: "Roll", min: -180, max: 180, step: 1, value: 0, fmt: (v) => `${v.toFixed(0)}°` }),
  pitch: makeSlider(tBox, { label: "Pitch", min: -89, max: 89, step: 1, value: 0, fmt: (v) => `${v.toFixed(0)}°` }),
  yaw: makeSlider(tBox, { label: "Yaw", min: -180, max: 180, step: 1, value: 0, fmt: (v) => `${v.toFixed(0)}°` }),
};
Object.values(tSliders).forEach((s) =>
  s.input.addEventListener("input", () => {
    stopMotion();
    setTargetPose([tSliders.x.value, tSliders.y.value, tSliders.z.value], [tSliders.roll.value * DEG, tSliders.pitch.value * DEG, tSliders.yaw.value * DEG]);
  })
);

function currentTargetRpy() {
  return K.matrixToRpy(state.target);
}
function setTargetPose(p, rpy) {
  state.target = K.rpyToMatrix(rpy[0], rpy[1], rpy[2], p);
  state.dirty = true;
}
function syncTargetSliders() {
  const T = state.target;
  const [r, p, y] = K.matrixToRpy(T);
  tSliders.x.set(T[3]); tSliders.y.set(T[7]); tSliders.z.set(T[11]);
  tSliders.roll.set(r / DEG); tSliders.pitch.set(p / DEG); tSliders.yaw.set(y / DEG);
}
function syncJointSliders() {
  state.q.forEach((q, i) => jointSliders[i].set(q / DEG));
}
function targetFromEE() {
  state.target = K.forward(state.q).ee.slice();
  syncTargetSliders();
}

const tabFk = document.getElementById("tab-fk"), tabIk = document.getElementById("tab-ik");
function setMode(m) {
  state.mode = m;
  tabFk.classList.toggle("primary", m === "fk");
  tabIk.classList.toggle("primary", m === "ik");
  document.getElementById("fk-box").classList.toggle("hidden", m !== "fk");
  document.getElementById("ik-box").classList.toggle("hidden", m !== "ik");
  if (m === "ik") {
    targetFromEE();
    tcontrols.attach(targetObj);
  } else {
    tcontrols.detach();
    syncJointSliders();
  }
  targetObj.visible = m === "ik";
  state.dirty = true;
}
tabFk.onclick = () => { stopMotion(); setMode("fk"); };
tabIk.onclick = () => { stopMotion(); setMode("ik"); };

const btnDemo = document.getElementById("btn-demo");
function stopMotion() {
  state.demo = null;
  state.tween = null;
  btnDemo.textContent = "▶ 원 궤적 데모";
}
function tweenTo(qTo) {
  stopMotion();
  // 최단 회전 방향으로 보간
  const from = [...state.q];
  const to = qTo.map((v, i) => from[i] + Math.atan2(Math.sin(v - from[i]), Math.cos(v - from[i])));
  state.tween = { from, to, t: 0, dur: 1.2 };
}
document.getElementById("btn-home").onclick = () => tweenTo(HOME);
document.getElementById("btn-random").onclick = () =>
  tweenTo(HOME.map((h, i) => h + (Math.random() - 0.5) * (i === 0 ? 2.4 : 1.4)));
document.getElementById("btn-trail").onclick = () => { trailCount = 0; lastTrail = null; trailGeo.setDrawRange(0, 0); };
btnDemo.onclick = () => {
  if (state.demo) return stopMotion();
  stopMotion();
  if (state.mode !== "ik") setMode("ik");
  const T = state.target;
  state.demo = { t: 0, center: [T[3] - 0.15, T[7], T[11]], radius: 0.15, rpy: K.matrixToRpy(T) };
  btnDemo.textContent = "■ 데모 정지";
};

// ---------------- 업데이트 ----------------
const readout = document.getElementById("readout");
const tmpM = new THREE.Matrix4();

function updateRobot() {
  const { frames, mids, ee } = K.forward(state.q);
  for (let i = 0; i < 6; i++) {
    const p = K.pos(frames[i]), z = K.zAxis(frames[i]);
    placeAxis(joints[i], p, z, 0.13);
    placeAxis(jointCaps[i], [p[0] + z[0] * 0.066, p[1] + z[1] * 0.066, p[2] + z[2] * 0.066], z, 0.012);
    placeBetween(links[2 * i], p, mids[i]);
    placeBetween(links[2 * i + 1], mids[i], K.pos(frames[i + 1]));
  }
  gripper.matrix.copy(tmpM.set(...ee));
  gripper.matrixWorldNeedsUpdate = true;

  if (state.target) {
    const T = state.target;
    targetObj.position.set(T[3], T[7], T[11]);
    targetObj.quaternion.setFromRotationMatrix(tmpM.set(...T));
  }
  pushTrail(K.pos(ee));

  const w = K.manipulability(K.jacobian(frames));
  const [r, pch, y] = K.matrixToRpy(ee).map((v) => v / DEG);
  const P = K.pos(ee);
  readout.textContent =
    `위치  X ${P[0].toFixed(3)}  Y ${P[1].toFixed(3)}  Z ${P[2].toFixed(3)} m\n` +
    `자세  R ${r.toFixed(1)}°  P ${pch.toFixed(1)}°  Y ${y.toFixed(1)}°\n` +
    `관절  ${state.q.map((v) => (v / DEG).toFixed(0)).join(", ")}°\n` +
    `조작성 w = ${w.toFixed(4)}${w < 0.01 ? "  ⚠ 특이점 근처" : ""}`;

  const ikLine =
    state.mode === "ik"
      ? `IK 오차 ${state.ikErr.toExponential(1)} · ${state.ikErr < 1e-3 ? "✅ 도달" : "❌ 도달 불가(작업공간 밖)"}`
      : "관절 슬라이더로 직접 제어";
  overlay.innerHTML = `${state.mode === "ik" ? "역기구학 (DLS)" : "순기구학"}<br>${ikLine}`;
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
  const dt = Math.min(clock.getDelta(), 0.05);

  if (state.tween) {
    const tw = state.tween;
    tw.t += dt / tw.dur;
    const s = Math.min(1, tw.t), e = s * s * (3 - 2 * s);
    state.q = tw.from.map((f, i) => f + (tw.to[i] - f) * e);
    if (s >= 1) state.tween = null;
    if (state.mode === "ik") targetFromEE();
    else syncJointSliders();
    state.dirty = true;
  }

  if (state.demo) {
    const d = state.demo;
    d.t += dt;
    const a = (d.t / 6) * Math.PI * 2;
    setTargetPose([d.center[0] + d.radius * Math.cos(a), d.center[1] + d.radius * Math.sin(a), d.center[2] + 0.05 * Math.sin(2 * a)], d.rpy);
    syncTargetSliders();
  }

  if (state.mode === "ik" && state.dirty && !state.tween) {
    const res = K.ikDLS(state.q, state.target, { iters: 30 });
    state.q = res.q;
    state.ikErr = res.err;
  }

  if (state.dirty) {
    updateRobot();
    state.dirty = state.mode === "ik" && state.ikErr > 1e-5 && !state.tween; // 수렴할 때까지 계속 반복
  }

  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

setMode("fk");
targetFromEE();
updateRobot();
loop();
