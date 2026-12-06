// Resources 데이터. 항목을 추가하려면 RESOURCES 배열에 객체를 하나 더 넣으세요.
// cat: "course" | "software" | "paper" | "community"
const RESOURCES = [
  // ---------- 교재·강의 ----------
  { cat: "course", title: "Modern Robotics: Mechanics, Planning, and Control", by: "Kevin Lynch, Frank Park (Northwestern / 서울대)", desc: "스크루 이론 기반 기구학·동역학·제어 교재. 무료 PDF와 강의 영상, Coursera 과정이 함께 제공됩니다.", url: "https://hades.mech.northwestern.edu/index.php/Modern_Robotics", tags: ["기구학", "동역학", "무료"] },
  { cat: "course", title: "Underactuated Robotics", by: "Russ Tedrake (MIT)", desc: "보행 로봇, 최적 제어, 궤적 최적화를 다루는 MIT 강의 온라인 교재. 실행 가능한 노트북 포함.", url: "https://underactuated.mit.edu/", tags: ["보행", "최적제어", "무료"] },
  { cat: "course", title: "Robotic Manipulation", by: "Russ Tedrake (MIT)", desc: "인지·계획·제어를 아우르는 조작(manipulation) 강의 온라인 교재.", url: "https://manipulation.mit.edu/", tags: ["매니퓰레이션", "인지", "무료"] },
  { cat: "course", title: "Probabilistic Robotics", by: "Thrun, Burgard, Fox", desc: "칼만 필터, 파티클 필터, SLAM 등 확률적 상태 추정의 고전 교재.", url: "http://www.probabilistic-robotics.org/", tags: ["SLAM", "상태추정"] },

  // ---------- 소프트웨어·시뮬레이터 ----------
  { cat: "software", title: "ROS 2 Documentation", by: "Open Robotics", desc: "로봇 소프트웨어 표준 미들웨어 ROS 2의 공식 문서와 튜토리얼.", url: "https://docs.ros.org/", tags: ["미들웨어", "오픈소스"] },
  { cat: "software", title: "MoveIt", by: "PickNik 외 커뮤니티", desc: "ROS 기반 매니퓰레이터 모션 플래닝 프레임워크. IK, 충돌 검사, 궤적 생성 제공.", url: "https://moveit.ai/", tags: ["모션플래닝", "매니퓰레이터"] },
  { cat: "software", title: "MuJoCo", by: "Google DeepMind", desc: "접촉 동역학에 강한 오픈소스 물리 엔진. 강화학습과 보행 연구에서 널리 사용됩니다.", url: "https://mujoco.org/", tags: ["시뮬레이터", "강화학습"] },
  { cat: "software", title: "Gazebo", by: "Open Robotics", desc: "ROS와 긴밀하게 연동되는 3D 로봇 시뮬레이터.", url: "https://gazebosim.org/", tags: ["시뮬레이터", "ROS"] },
  { cat: "software", title: "NVIDIA Isaac Sim", by: "NVIDIA", desc: "GPU 기반 사실적 렌더링과 물리 시뮬레이션, 합성 데이터 생성 플랫폼.", url: "https://developer.nvidia.com/isaac/sim", tags: ["시뮬레이터", "GPU"] },
  { cat: "software", title: "Isaac Lab", by: "NVIDIA", desc: "Isaac Sim 위에서 대규모 병렬 로봇 학습을 위한 오픈소스 프레임워크.", url: "https://github.com/isaac-sim/IsaacLab", tags: ["강화학습", "보행"] },
  { cat: "software", title: "PyBullet", by: "Erwin Coumans 외", desc: "파이썬에서 쉽게 쓸 수 있는 물리 시뮬레이터. 입문용 실습에 적합합니다.", url: "https://pybullet.org/", tags: ["시뮬레이터", "Python"] },
  { cat: "software", title: "Drake", by: "MIT / Toyota Research Institute", desc: "모델 기반 설계·최적화·시뮬레이션 도구 모음. 궤적 최적화에 강합니다.", url: "https://drake.mit.edu/", tags: ["최적화", "동역학"] },
  { cat: "software", title: "Pinocchio", by: "LAAS-CNRS / INRIA", desc: "RNEA, ABA 등 빠른 강체 동역학 알고리즘 C++/Python 라이브러리. 휴머노이드 제어에 널리 사용.", url: "https://github.com/stack-of-tasks/pinocchio", tags: ["동역학", "휴머노이드"] },
  { cat: "software", title: "Robotics Toolbox for Python", by: "Peter Corke", desc: "DH 파라미터, FK/IK, 자코비안을 쉽게 다루는 교육·연구용 파이썬 툴박스.", url: "https://github.com/petercorke/robotics-toolbox-python", tags: ["기구학", "Python"] },
  { cat: "software", title: "LeRobot", by: "Hugging Face", desc: "모방 학습 데이터셋, 사전학습 정책, 저가형 로봇팔 하드웨어 레시피를 제공하는 오픈소스 프로젝트.", url: "https://github.com/huggingface/lerobot", tags: ["모방학습", "데이터셋"] },

  // ---------- 논문 ----------
  { cat: "paper", title: "Biped Walking Pattern Generation by Using Preview Control of Zero-Moment Point", by: "Kajita et al., ICRA 2003", desc: "선형 역진자 모델(LIPM)과 ZMP 프리뷰 제어로 이족 보행 패턴을 생성하는 고전 논문.", url: "https://scholar.google.com/scholar?q=Biped+walking+pattern+generation+by+using+preview+control+of+zero-moment+point", tags: ["휴머노이드", "ZMP"] },
  { cat: "paper", title: "Learning Agile and Dynamic Motor Skills for Legged Robots", by: "Hwangbo et al., Science Robotics 2019", desc: "시뮬레이션에서 학습한 신경망 정책을 실제 사족 로봇에 적용한 Sim-to-Real 대표 연구.", url: "https://arxiv.org/abs/1901.08652", tags: ["강화학습", "보행"] },
  { cat: "paper", title: "Learning to Walk in Minutes Using Massively Parallel Deep RL", by: "Rudin et al., CoRL 2021", desc: "GPU 병렬 시뮬레이션으로 보행 정책을 수 분 만에 학습하는 방법.", url: "https://arxiv.org/abs/2109.11978", tags: ["강화학습", "GPU"] },
  { cat: "paper", title: "Diffusion Policy: Visuomotor Policy Learning via Action Diffusion", by: "Chi et al., RSS 2023", desc: "확산 모델로 로봇 행동을 생성하는 모방 학습 기법.", url: "https://arxiv.org/abs/2303.04137", tags: ["모방학습", "매니퓰레이션"] },
  { cat: "paper", title: "Learning Fine-Grained Bimanual Manipulation with Low-Cost Hardware (ALOHA/ACT)", by: "Zhao et al., RSS 2023", desc: "저가형 양팔 원격조종 시스템과 Action Chunking Transformer.", url: "https://arxiv.org/abs/2304.13705", tags: ["모방학습", "양팔"] },
  { cat: "paper", title: "RT-2: Vision-Language-Action Models", by: "Brohan et al., 2023", desc: "웹 규모의 비전–언어 지식을 로봇 행동 제어로 옮긴 VLA 모델.", url: "https://arxiv.org/abs/2307.15818", tags: ["VLA", "파운데이션모델"] },
  { cat: "paper", title: "Open X-Embodiment: Robotic Learning Datasets and RT-X Models", by: "Open X-Embodiment Collaboration, 2023", desc: "여러 기관의 다양한 로봇 데이터를 통합한 대규모 데이터셋과 범용 정책.", url: "https://arxiv.org/abs/2310.08864", tags: ["데이터셋", "범용로봇"] },

  // ---------- 학회·저널·커뮤니티 ----------
  { cat: "community", title: "arXiv cs.RO (Robotics)", by: "arXiv", desc: "로봇공학 분야 최신 프리프린트 논문 목록. 매일 업데이트됩니다.", url: "https://arxiv.org/list/cs.RO/recent", tags: ["논문", "최신"] },
  { cat: "community", title: "IEEE Robotics and Automation Society", by: "IEEE RAS", desc: "ICRA, IROS 등 주요 학회와 T-RO, RA-L 저널을 운영하는 대표 학회.", url: "https://www.ieee-ras.org/", tags: ["학회", "저널"] },
  { cat: "community", title: "Robotics: Science and Systems (RSS)", by: "RSS Foundation", desc: "단일 트랙으로 운영되는 로봇공학 최상위 학회.", url: "https://roboticsconference.org/", tags: ["학회"] },
  { cat: "community", title: "Science Robotics", by: "AAAS", desc: "Science 자매지로 출간되는 로봇공학 전문 저널.", url: "https://www.science.org/journal/scirobotics", tags: ["저널"] },
];

const CATS = { all: "전체", course: "교재·강의", software: "소프트웨어·시뮬레이터", paper: "핵심 논문", community: "학회·저널" };

(function initResources() {
  const list = document.getElementById("res-list");
  const search = document.getElementById("res-search");
  const chips = document.getElementById("res-chips");
  const count = document.getElementById("res-count");
  let active = "all";

  chips.innerHTML = Object.entries(CATS)
    .map(([k, v]) => `<button class="chip ${k === active ? "active" : ""}" data-cat="${k}">${v}</button>`)
    .join("");
  chips.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-cat]");
    if (!b) return;
    active = b.dataset.cat;
    chips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === b));
    render();
  });
  search.addEventListener("input", render);

  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function render() {
    const q = search.value.trim().toLowerCase();
    const items = RESOURCES.filter((r) => {
      if (active !== "all" && r.cat !== active) return false;
      if (!q) return true;
      return [r.title, r.by, r.desc, ...r.tags].join(" ").toLowerCase().includes(q);
    });
    count.textContent = `${items.length}개 자료`;
    list.innerHTML = items.length
      ? items
          .map(
            (r) => `
        <article class="card res-card">
          <span class="tag" style="color: var(--accent);">${CATS[r.cat]}</span>
          <h3 style="margin-top: 10px;"><a href="${r.url}" target="_blank" rel="noopener">${esc(r.title)} ↗</a></h3>
          <div class="meta note">${esc(r.by)}</div>
          <p>${esc(r.desc)}</p>
          <div style="margin-top: 12px;">${r.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join("")}</div>
        </article>`
          )
          .join("")
      : `<div class="empty">검색 결과가 없습니다.</div>`;
  }
  render();
})();
