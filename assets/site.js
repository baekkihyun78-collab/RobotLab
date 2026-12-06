// 공통 헤더/푸터를 모든 페이지에 삽입합니다. 메뉴를 바꾸려면 MENU 배열만 수정하세요.
const MENU = [
  { href: "index.html", label: "소개", key: "about" },
  { href: "robotics.html", label: "로봇공학", key: "robotics" },
  { href: "resources.html", label: "Resources", key: "resources" },
  { href: "manipulator.html", label: "6축 매니퓰레이터", key: "manipulator" },
  { href: "humanoid.html", label: "휴머노이드", key: "humanoid" },
];

(function renderChrome() {
  const current = document.body.dataset.page;
  const header = document.getElementById("site-header");
  if (header) {
    header.className = "site-header";
    header.innerHTML = `
      <div class="nav-wrap">
        <a class="brand" href="index.html"><span class="brand-mark">R</span>RoboLab</a>
        <button class="nav-toggle" aria-label="메뉴 열기" aria-expanded="false">☰</button>
        <ul class="nav-links">
          ${MENU.map(
            (m) => `<li><a href="${m.href}" class="${m.key === current ? "active" : ""}">${m.label}</a></li>`
          ).join("")}
        </ul>
      </div>`;
    const toggle = header.querySelector(".nav-toggle");
    const links = header.querySelector(".nav-links");
    toggle.addEventListener("click", () => {
      const open = links.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.className = "site-footer";
    footer.innerHTML = `
      <div class="container">
        <span>© ${new Date().getFullYear()} RoboLab · 로봇공학 학습과 시뮬레이션</span>
        <span>${MENU.map((m) => `<a href="${m.href}">${m.label}</a>`).join(" · ")}</span>
      </div>`;
  }
})();
