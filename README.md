# RoboLab: 로봇공학 학습·시뮬레이션 웹사이트

빌드 단계가 없는 정적 웹사이트입니다. HTML, CSS, 바닐라 JavaScript로 만들었고 3D 렌더링에는 Three.js(CDN)를 씁니다.

## 메뉴 구성

| 메뉴 | 파일 | 내용 |
|---|---|---|
| 1. 소개 | `index.html` | 사이트 소개, 메뉴 안내, 대상 사용자, 기술 구성 |
| 2. 로봇공학 | `robotics.html` | 정의, 역사, 구성 요소, 분류, 기구학, 동역학, 제어, 인지·계획, AI |
| 3. Resources | `resources.html` + `assets/resources.js` | 교재, 시뮬레이터, 논문, 학회 (분류 필터와 검색 지원) |
| 4. 6축 매니퓰레이터 | `manipulator.html` + `assets/manipulator.js` | DH 기반 FK, DLS 역기구학, 조작성 지수, 원 궤적 데모 |
| 5. 휴머노이드 | `humanoid.html` + `assets/humanoid.js` | 보행 패턴 생성, 다리 IK, COM·ZMP·지지 다각형 시각화 |

```
robotics-web/
├─ index.html, robotics.html, resources.html, manipulator.html, humanoid.html
├─ vercel.json            # cleanUrls: /robotics 처럼 .html 없이 접속
└─ assets/
   ├─ style.css           # 공통 스타일 (다크 테마)
   ├─ site.js             # 공통 헤더/푸터 (메뉴는 MENU 배열에서 수정)
   ├─ resources.js        # 자료 데이터와 필터
   ├─ kinematics.js       # 6축 로봇 기구학 (Three.js 의존성 없음)
   ├─ manipulator.js      # 6축 로봇 3D 화면과 UI
   ├─ gait.js             # 보행 패턴과 다리 IK (Three.js 의존성 없음)
   └─ humanoid.js         # 휴머노이드 3D 화면과 UI
```

## 로컬에서 실행

ES 모듈을 쓰므로 파일을 더블클릭하면 동작하지 않습니다. 간단한 로컬 서버로 여세요.

```bash
cd robotics-web
python3 -m http.server 8000     # 또는: npx serve .
# 브라우저에서 http://localhost:8000
```

## Vercel 배포

**방법 A: GitHub 연동 (권장)**
1. 이 폴더를 GitHub 저장소로 올립니다.
2. vercel.com → Add New → Project → 저장소 선택
3. Framework Preset을 **Other**로 두고 Build Command와 Output Directory는 비워 둔 채 Deploy를 누릅니다.
4. 이후 `git push`할 때마다 자동으로 다시 배포됩니다.

**방법 B: CLI**
```bash
npm i -g vercel
cd robotics-web
vercel          # 미리보기 배포
vercel --prod   # 프로덕션 배포
```

## 수정 가이드

- **메뉴 이름 변경**: `assets/site.js`의 `MENU` 배열
- **자료 추가**: `assets/resources.js`의 `RESOURCES` 배열에 `{ cat, title, by, desc, url, tags }` 추가
- **로봇팔 치수 변경**: `assets/kinematics.js`의 `UR5_DH`
- **휴머노이드 체형 변경**: `assets/gait.js`의 `BODY`
