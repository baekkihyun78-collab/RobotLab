// 휴머노이드 보행 패턴 생성과 다리 역기구학 (Three.js 의존성 없음)
// 좌표계: x = 전방, y = 위, z = 왼쪽 (Three.js 기본 Y-up과 동일)

export const BODY = {
  thigh: 0.4, // 허벅지 길이 L1 (m)
  shank: 0.4, // 정강이 길이 L2 (m)
  ankleH: 0.07, // 발목 관절 높이 (발바닥 기준)
  hipW: 0.09, // 골반 중심에서 고관절까지 좌우 거리
  foot: { back: 0.07, front: 0.15, half: 0.05 }, // 발목 기준 발바닥 크기
};

const smooth = (s) => s - Math.sin(2 * Math.PI * s) / (2 * Math.PI); // 사이클로이드 보간 (시작·끝 속도 0)

/**
 * 보행 상태 계산. 지지발(stance) 위치를 x=0으로 두는 상대 좌표를 반환합니다.
 * phase: 누적 스텝 수 (예: 3.4 = 네 번째 스텝의 40% 지점)
 */
export function walkPose(phase, p) {
  const k = Math.floor(phase);
  const s = phase - k;
  const stance = ((k % 2) + 2) % 2; // 0 = 왼발 지지, 1 = 오른발 지지
  const swing = 1 - stance;
  const side = (i) => (i === 0 ? 1 : -1);
  const L = p.stepLength;

  const feet = [null, null];
  feet[stance] = { pos: [0, BODY.ankleH, side(stance) * BODY.hipW], contact: true };

  let sw = 0, lift = 0, contact = true;
  if (s >= p.doubleSupport) {
    sw = (s - p.doubleSupport) / (1 - p.doubleSupport);
    lift = p.stepHeight * 0.5 * (1 - Math.cos(2 * Math.PI * sw));
    contact = false;
  }
  feet[swing] = { pos: [-L + 2 * L * smooth(sw), BODY.ankleH + lift, side(swing) * BODY.hipW], contact };

  const pelvis = [-L / 2 + L * s, p.height, side(stance) * p.sway * Math.sin(Math.PI * s)];
  return { pelvis, feet, stance, step: k, s, double: contact };
}

// 스쿼트: 양발 고정, 골반 높이만 변화
export function squatPose(time, p) {
  const depth = 0.22 * 0.5 * (1 - Math.cos((2 * Math.PI * time) / (p.stepTime * 4)));
  return {
    pelvis: [-0.02, p.height - depth, 0],
    feet: [
      { pos: [0, BODY.ankleH, BODY.hipW], contact: true },
      { pos: [0, BODY.ankleH, -BODY.hipW], contact: true },
    ],
    double: true,
  };
}

// 체중 이동: 양발 고정, 골반이 좌우로 이동
export function shiftPose(time, p) {
  const amp = Math.max(p.sway, 0.01) * 2;
  return {
    pelvis: [0, p.height, amp * Math.sin((Math.PI * time) / p.stepTime)],
    feet: [
      { pos: [0, BODY.ankleH, BODY.hipW], contact: true },
      { pos: [0, BODY.ankleH, -BODY.hipW], contact: true },
    ],
    double: true,
  };
}

/**
 * 2링크 다리 해석적 역기구학.
 * hip, ankle: 월드 좌표. 반환 각도(rad):
 *  roll  - 고관절 롤 (x축 회전)
 *  pitch - 고관절 피치 (z축 회전, +면 다리가 앞으로)
 *  knee  - 무릎 굽힘량 (항상 ≥ 0)
 *  ankleP, ankleR - 발바닥을 지면과 평행하게 유지하는 발목 각도
 */
export function legIK(hip, ankle, L1 = BODY.thigh, L2 = BODY.shank) {
  const dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], dz = ankle[2] - hip[2];
  const roll = Math.atan2(-dz, -dy);
  const D = Math.hypot(dy, dz); // 다리 평면에서의 아래 방향 거리
  let r = Math.hypot(dx, D);
  const rMax = L1 + L2 - 1e-6;
  const clamped = r > rMax;
  r = Math.min(Math.max(r, Math.abs(L1 - L2) + 1e-6), rMax);
  const alpha = Math.atan2(dx, D);
  const beta = Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + r * r - L2 * L2) / (2 * L1 * r))));
  const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, (L1 * L1 + L2 * L2 - r * r) / (2 * L1 * L2))));
  const pitch = alpha + beta;
  return { roll, pitch, knee, ankleP: knee - pitch, ankleR: -roll, clamped };
}

// 검증용 순기구학: 다리 각도 → 발목 위치
export function legFK(hip, a, L1 = BODY.thigh, L2 = BODY.shank) {
  const th1 = a.pitch, th2 = a.pitch - a.knee;
  const x = L1 * Math.sin(th1) + L2 * Math.sin(th2);
  const yl = -(L1 * Math.cos(th1) + L2 * Math.cos(th2));
  // x축 회전(roll): (x, y, 0) → (x, y cosφ, y sinφ)
  return [hip[0] + x, hip[1] + yl * Math.cos(a.roll), hip[2] + yl * Math.sin(a.roll)];
}

// 발목 위치 → 발바닥 네 꼭짓점 (지면 x–z 평면)
export function footCorners(ankle) {
  const f = BODY.foot;
  return [
    [ankle[0] - f.back, ankle[2] - f.half],
    [ankle[0] + f.front, ankle[2] - f.half],
    [ankle[0] + f.front, ankle[2] + f.half],
    [ankle[0] - f.back, ankle[2] + f.half],
  ];
}

// 2D 볼록 껍질 (Andrew's monotone chain), 반시계 방향
export function convexHull(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop(); lower.pop();
  return lower.concat(upper);
}

// 점과 볼록 다각형 사이의 부호 있는 거리 (+ 내부, − 외부, 근사값)
export function signedMargin(poly, p) {
  let inside = true, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const len = Math.hypot(ex, ey) || 1e-9;
    const d = (ex * (p[1] - a[1]) - ey * (p[0] - a[0])) / len; // 반시계 다각형: 내부면 +
    if (d < 0) inside = false;
    best = Math.min(best, Math.abs(d));
  }
  if (inside) return best;
  // 외부: 가장 가까운 변까지의 거리
  let dmin = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * ex + (p[1] - a[1]) * ey) / (ex * ex + ey * ey || 1e-9)));
    dmin = Math.min(dmin, Math.hypot(p[0] - a[0] - t * ex, p[1] - a[1] - t * ey));
  }
  return -dmin;
}

// 선형 역진자(LIPM) 근사로 ZMP가 발 중앙(±hipW)에 오도록 하는 골반 좌우 흔들림 권장값
export function recommendedSway(p, comHeight) {
  const factor = 1 + (comHeight / 9.81) * Math.pow(Math.PI / p.stepTime, 2);
  return BODY.hipW / factor;
}
