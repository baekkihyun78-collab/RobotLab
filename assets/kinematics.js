// 순수 기구학 라이브러리 (Three.js 의존성 없음)
// 행렬은 길이 16의 배열(행 우선, row-major)로 표현합니다.

export const UR5_DH = {
  // 표준 DH 파라미터 (UR5와 같은 치수)
  d: [0.089159, 0, 0, 0.10915, 0.09465, 0.0823],
  a: [0, -0.425, -0.39225, 0, 0, 0],
  alpha: [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0],
};

export function identity() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mul(A, B) {
  const C = new Array(16).fill(0);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += A[r * 4 + k] * B[k * 4 + c];
      C[r * 4 + c] = s;
    }
  return C;
}

// T = Rz(theta) * Tz(d) * Tx(a) * Rx(alpha)
export function dhMatrix(theta, d, a, alpha) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  return [
    ct, -st * ca, st * sa, a * ct,
    st, ct * ca, -ct * sa, a * st,
    0, sa, ca, d,
    0, 0, 0, 1,
  ];
}

export const pos = (T) => [T[3], T[7], T[11]];
export const zAxis = (T) => [T[2], T[6], T[10]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 순기구학: 각 프레임 T0..T6과, 링크를 그리기 위한 중간점(z축으로 d만큼 이동한 점)을 반환
export function forward(q, dh = UR5_DH) {
  const frames = [identity()];
  const mids = [];
  let T = identity();
  for (let i = 0; i < 6; i++) {
    const zi = zAxis(T), pi = pos(T);
    mids.push([pi[0] + zi[0] * dh.d[i], pi[1] + zi[1] * dh.d[i], pi[2] + zi[2] * dh.d[i]]);
    T = mul(T, dhMatrix(q[i], dh.d[i], dh.a[i], dh.alpha[i]));
    frames.push(T);
  }
  return { frames, mids, ee: T };
}

// 기하학적 자코비안 (6x6, 행 우선 2차원 배열)
export function jacobian(frames) {
  const pe = pos(frames[6]);
  const J = Array.from({ length: 6 }, () => new Array(6).fill(0));
  for (let i = 0; i < 6; i++) {
    const z = zAxis(frames[i]);
    const v = cross(z, sub(pe, pos(frames[i])));
    for (let r = 0; r < 3; r++) {
      J[r][i] = v[r];
      J[r + 3][i] = z[r];
    }
  }
  return J;
}

// 회전 행렬(4x4의 좌상단 3x3) → 쿼터니언 [w, x, y, z]
export function rotToQuat(T) {
  const m00 = T[0], m01 = T[1], m02 = T[2], m10 = T[4], m11 = T[5], m12 = T[6], m20 = T[8], m21 = T[9], m22 = T[10];
  const tr = m00 + m11 + m22;
  let w, x, y, z;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = 0.25 * s; x = (m21 - m12) / s; y = (m02 - m20) / s; z = (m10 - m01) / s;
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    w = (m21 - m12) / s; x = 0.25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s;
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    w = (m02 - m20) / s; x = (m01 + m10) / s; y = 0.25 * s; z = (m12 + m21) / s;
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = 0.25 * s;
  }
  return [w, x, y, z];
}

// ZYX 오일러 (roll=X, pitch=Y, yaw=Z, 라디안) ↔ 회전 행렬
export function rpyToMatrix(roll, pitch, yaw, p = [0, 0, 0]) {
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  return [
    cy * cp, cy * sp * sr - sy * cr, cy * sp * cr + sy * sr, p[0],
    sy * cp, sy * sp * sr + cy * cr, sy * sp * cr - cy * sr, p[1],
    -sp, cp * sr, cp * cr, p[2],
    0, 0, 0, 1,
  ];
}

export function matrixToRpy(T) {
  const pitch = Math.asin(Math.max(-1, Math.min(1, -T[8])));
  let roll, yaw;
  if (Math.abs(T[8]) < 0.99999) {
    roll = Math.atan2(T[9], T[10]);
    yaw = Math.atan2(T[4], T[0]);
  } else {
    // 짐벌락: yaw를 0으로 두고 roll로 표현
    roll = Math.atan2(-T[6], T[5]);
    yaw = 0;
  }
  return [roll, pitch, yaw];
}

// 현재 자세와 목표 자세 사이의 6차원 오차 [위치 3, 회전 3] (월드 좌표)
export function poseError(Tc, Tt) {
  const ep = sub(pos(Tt), pos(Tc));
  const qc = rotToQuat(Tc), qt = rotToQuat(Tt);
  // qe = qt * conj(qc)
  const [w1, x1, y1, z1] = qt;
  const [w2, x2, y2, z2] = [qc[0], -qc[1], -qc[2], -qc[3]];
  let w = w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2;
  let x = w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2;
  let y = w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2;
  let z = w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2;
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; }
  return [ep[0], ep[1], ep[2], 2 * x, 2 * y, 2 * z];
}

// n x n 선형 방정식 A x = b (부분 피벗 가우스 소거)
export function solve(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const piv = M[c][c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / piv;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / (M[r][r] || 1e-12);
  }
  return x;
}

export function determinant(A) {
  const n = A.length;
  const M = A.map((r) => [...r]);
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return 0;
    if (p !== c) { [M[c], M[p]] = [M[p], M[c]]; det = -det; }
    det *= M[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k < n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return det;
}

// 조작성 지수 w = sqrt(det(J J^T)). 0에 가까울수록 특이점에 가까움
export function manipulability(J) {
  const JJt = J.map((ri) => J.map((rj) => ri.reduce((s, v, k) => s + v * rj[k], 0)));
  return Math.sqrt(Math.max(0, determinant(JJt)));
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// 감쇠 최소제곱(Damped Least Squares) 역기구학
// dq = J^T (J J^T + λ² I)^-1 e
export function ikDLS(q0, Ttarget, { iters = 40, lambda = 0.05, maxStep = 0.2, tol = 1e-5, dh = UR5_DH } = {}) {
  let q = [...q0];
  let err = Infinity;
  for (let it = 0; it < iters; it++) {
    const { frames, ee } = forward(q, dh);
    const e = poseError(ee, Ttarget);
    err = Math.hypot(...e);
    if (err < tol) break;
    const J = jacobian(frames);
    const A = J.map((ri, i) => J.map((rj, j) => ri.reduce((s, v, k) => s + v * rj[k], 0) + (i === j ? lambda * lambda : 0)));
    const y = solve(A, e);
    const dq = new Array(6).fill(0);
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) dq[j] += J[i][j] * y[i];
    const n = Math.hypot(...dq);
    const s = n > maxStep ? maxStep / n : 1;
    q = q.map((v, j) => wrap(v + dq[j] * s));
  }
  const { ee } = forward(q, dh);
  err = Math.hypot(...poseError(ee, Ttarget));
  return { q, err };
}
