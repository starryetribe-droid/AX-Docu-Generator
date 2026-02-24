import { annotatableTags } from '../constants/componentMap';

/**
 * 명세서 생성 후 프리뷰에 넘버링 마커를 표시하기 위한
 * Sandpack 주입용 코드를 생성한다.
 *
 * Phase 1: annotatableTags DOM 스캔 → 정규 컴포넌트 마커 (빨간 원)
 * Phase 2: 조건부 요소 → 텍스트 매칭으로 찾거나, 없으면 고스트 마커 (호박색 점선)
 */
export function generateAnnotationFiles(specRows) {
  const selector = annotatableTags.join(', ');

  // specRows에서 조건부 요소 정보 추출
  const conditionalEntries = specRows
    .filter((r) => r.isConditional && r.condTag)
    .map((r) => ({
      no: typeof r.no === 'number' ? r.no : parseInt(r.noDisplay, 10),
      tag: r.condTag,
      messages: r.condMessages || [],
      type: r.condType || 'general',
      afterNo: r.condAfterNo ?? 0,
    }));

  const condJSON = JSON.stringify(conditionalEntries);

  const annotationCode = `
import { useEffect } from "react";

export default function Annotations() {
  useEffect(() => {
    function addMarkers() {
      document.querySelectorAll('[data-ax-marker]').forEach(m => m.remove());

      const seen = new Set();
      const elByNo = {};

      // ── Phase 1: 정규 UI 컴포넌트 마커 ──
      const elements = document.querySelectorAll('${selector}');
      let no = 1;

      elements.forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        elByNo[no] = el;
        createMarker(rect, no, 'regular');
        no++;
      });

      // ── Phase 2: 조건부 요소 마커 ──
      const conditionals = ${condJSON};

      conditionals.forEach((cond) => {
        // 먼저 DOM에서 조건부 요소를 찾아본다
        const candidates = document.querySelectorAll(cond.tag);
        let found = null;

        candidates.forEach((el) => {
          if (seen.has(el)) return;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return;

          const text = el.textContent.trim();
          if (cond.messages && cond.messages.length > 0) {
            if (cond.messages.some(msg => text.includes(msg))) {
              found = el;
            }
          } else if (!found) {
            found = el;
          }
        });

        if (found) {
          // 조건부 요소가 DOM에 있음 (에러 발생 상태 등)
          seen.add(found);
          const rect = found.getBoundingClientRect();
          createMarker(rect, cond.no, 'conditional');
        } else {
          // DOM에 없음 → 고스트 마커 (직전 정규 요소 아래에 배치)
          const afterEl = elByNo[cond.afterNo];
          if (afterEl) {
            const afterRect = afterEl.getBoundingClientRect();
            const ghostRect = {
              left: afterRect.left,
              top: afterRect.bottom + 6,
            };
            createMarker(ghostRect, cond.no, 'ghost');
          }
        }
      });
    }

    function createMarker(rect, number, type) {
      const marker = document.createElement('div');
      marker.setAttribute('data-ax-marker', 'true');
      marker.textContent = number;

      const styles = {
        position: 'fixed',
        left: (rect.left - 10) + 'px',
        top: (rect.top - 10) + 'px',
        width: '22px',
        height: '22px',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '10px',
        fontWeight: '700',
        zIndex: '9999',
        pointerEvents: 'none',
        lineHeight: '1',
        fontFamily: 'Pretendard, system-ui, sans-serif',
        textAlign: 'center',
      };

      if (type === 'regular') {
        Object.assign(styles, {
          background: 'rgba(239, 68, 68, 0.85)',
          color: '#fff',
          border: 'none',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        });
      } else if (type === 'conditional') {
        Object.assign(styles, {
          background: 'rgba(217, 119, 6, 0.85)',
          color: '#fff',
          border: '1.5px dashed #fff',
          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        });
      } else {
        // ghost
        Object.assign(styles, {
          background: 'rgba(217, 119, 6, 0.35)',
          color: 'rgba(255,255,255,0.8)',
          border: '1.5px dashed rgba(217, 119, 6, 0.7)',
          boxShadow: 'none',
        });
      }

      Object.assign(marker.style, styles);
      document.body.appendChild(marker);
    }

    const timer = setTimeout(() => {
      requestAnimationFrame(addMarkers);
    }, 600);

    window.addEventListener('resize', addMarkers);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', addMarkers);
      document.querySelectorAll('[data-ax-marker]').forEach(m => m.remove());
    };
  }, []);

  return null;
}
`;

  const entryCode = `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import Wireframe from "./Wireframe.js";
import Annotations from "./Annotations.js";

const root = createRoot(document.getElementById("root"));
root.render(
  <StrictMode>
    <App />
    <Wireframe />
    <Annotations />
  </StrictMode>
);
`;

  return { annotationCode, entryCode };
}

/**
 * 어노테이션 없이 Wireframe만 포함하는 기본 엔트리 코드
 */
export function generateBaseEntryCode(appPath = './_compiled.tsx') {
  return `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "${appPath}";
import Wireframe from "./Wireframe.js";

const root = createRoot(document.getElementById("root"));
root.render(
  <StrictMode>
    <App />
    <Wireframe />
  </StrictMode>
);
`;
}

/**
 * Wireframe 모드 컴포넌트 코드를 생성한다.
 * - 프리뷰에서 색상/배경/그림자를 제거하여 구조만 표시
 * - 로드 실패 이미지를 연한 회색 원형으로 대체
 */
export function generateWireframeCode() {
  return `import { useEffect } from "react";

const CSS = \`
/* ── Wireframe Mode ── */
/* 넘버링 마커([data-ax-marker])와 아이콘 플레이스홀더([data-ax-icon])는 모든 규칙에서 제외 */
*:not([data-ax-marker]):not([data-ax-icon]) {
  color: #374151 !important;
  border-color: #d1d5db !important;
  box-shadow: none !important;
  text-shadow: none !important;
}
body {
  background: #fff !important;
  font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', system-ui, sans-serif !important;
}
*:not(body):not(html):not(script):not(style):not(#root):not([data-ax-marker]):not([data-ax-icon]) {
  background-color: transparent !important;
  background-image: none !important;
}
button, [role="button"], input[type="submit"], input[type="button"] {
  background-color: #f3f4f6 !important;
  border: 1px solid #d1d5db !important;
}
input, textarea, select {
  background-color: #fff !important;
  border: 1px solid #d1d5db !important;
}
a { text-decoration: underline !important; }
svg:not([data-ax-marker]) { opacity: 0.15 !important; }
*:not([data-ax-marker]) > path,
*:not([data-ax-marker]) > rect,
*:not([data-ax-marker]) > circle,
*:not([data-ax-marker]) > ellipse,
*:not([data-ax-marker]) > polygon,
*:not([data-ax-marker]) > polyline,
*:not([data-ax-marker]) > line {
  fill: #d1d5db !important;
  stroke: #9ca3af !important;
}
img {
  filter: grayscale(1) brightness(1.4) opacity(0.25) !important;
  object-fit: contain !important;
}
\`;

export default function Wireframe() {
  useEffect(() => {
    const style = document.createElement("style");
    style.setAttribute("data-wireframe", "true");
    style.textContent = CSS;
    document.head.appendChild(style);

    // 로드 실패 이미지를 연한 회색 원형으로 교체
    function onImgError(e) {
      if (!e.target || e.target.tagName !== "IMG" || e.target.dataset.wf) return;
      e.target.dataset.wf = "1";
      var w = e.target.width || e.target.offsetWidth || 60;
      var h = e.target.height || e.target.offsetHeight || 60;
      var sz = Math.max(w, h, 48);
      var d = document.createElement("div");
      d.style.cssText =
        "width:" + sz + "px;height:" + sz + "px;" +
        "border-radius:50%;background:#e5e7eb;border:1px solid #d1d5db;" +
        "display:inline-flex;align-items:center;justify-content:center;" +
        "flex-shrink:0;font-size:9px;color:#9ca3af;overflow:hidden;";
      if (e.target.alt) d.textContent = e.target.alt;
      e.target.replaceWith(d);
    }
    document.addEventListener("error", onImgError, true);

    return () => {
      style.remove();
      document.removeEventListener("error", onImgError, true);
    };
  }, []);

  return null;
}
`;
}
