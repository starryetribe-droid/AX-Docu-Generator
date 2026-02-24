/**
 * JSX 트리 → 넘버링 포함 정적 HTML 와이어프레임 생성.
 * Sandpack 라이브 렌더링 대신 iframe srcDoc에 주입하여 사용.
 */

import { annotatableTags } from '../constants/componentMap';

const annotatableSet = new Set(annotatableTags);

// 컨테이너로 취급할 HTML 태그
const containerTags = new Set([
  'div', 'section', 'nav', 'header', 'footer', 'main',
  'form', 'aside', 'article', 'ul', 'ol', 'li', 'fieldset',
  'figure', 'details', 'summary', 'dialog', 'table',
  'thead', 'tbody', 'tr', 'td', 'th', 'dl', 'dt', 'dd',
  'span', 'p', 'label', 'small', 'strong', 'em', 'b', 'i',
]);

// ─── 공개 API ───────────────────────────────────────────────

/**
 * JSX 트리 기반 와이어프레임 HTML 생성
 * @param {object} tree - parseJsxTree()가 반환한 트리 노드
 * @param {Array} specRows - 명세서 행 배열
 * @param {object} options
 */
export function generateStaticWireframe(tree, specRows, options = {}) {
  const { deviceWidth = 1440 } = options;

  if (!tree) return generateFallbackWireframe(specRows);

  // 넘버링 할당
  const numbered = assignNumbers(tree, specRows);

  // HTML 렌더링
  const bodyHtml = renderNode(tree, numbered);

  return wrapHtmlDocument(bodyHtml, deviceWidth);
}

/**
 * JSX 파싱 실패 시 specRows 기반 폴백 와이어프레임
 */
export function generateFallbackWireframe(specRows) {
  if (!specRows || specRows.length === 0) {
    return wrapHtmlDocument('<p style="color:#9ca3af;text-align:center;padding:40px;">명세서를 먼저 생성해주세요</p>', 1440);
  }

  const items = specRows
    .filter((r) => !r.isHidden)
    .map((r) => {
      const isConditional = r.isConditional;
      const markerStyle = isConditional
        ? 'background:rgba(217,119,6,0.85);border:1.5px dashed #fff;'
        : 'background:rgba(239,68,68,0.85);';

      return `
        <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #f3f4f6;">
          <span style="
            ${markerStyle}
            color:#fff;width:22px;height:22px;border-radius:50%;
            display:inline-flex;align-items:center;justify-content:center;
            font-size:10px;font-weight:700;flex-shrink:0;
          ">${r.noDisplay}</span>
          <span style="font-size:13px;color:#374151;">${escapeHtml(r.component)}</span>
        </div>`;
    })
    .join('\n');

  const html = `
    <div style="padding:16px;">
      <div style="
        background:#fffbeb;border:1px solid #fbbf24;border-radius:8px;
        padding:10px 14px;margin-bottom:16px;font-size:12px;color:#92400e;
      ">
        JSX 구조를 분석할 수 없어 컴포넌트 목록으로 표시합니다
      </div>
      <div style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
        ${items}
      </div>
    </div>`;

  return wrapHtmlDocument(html, 1440);
}

// ─── 넘버링 매칭 ────────────────────────────────────────────

function assignNumbers(tree, specRows) {
  // 트리를 코드 순서로 워킹하며 annotatable 노드 수집
  const annotatableNodes = [];
  collectAnnotatableNodes(tree, annotatableNodes);

  // specRows에서 정규(non-conditional, non-hidden) 행 추출
  const regularRows = specRows.filter(
    (r) => !r.isConditional && !r.isHidden && !r.isSub,
  );

  // specRows에서 조건부 행 추출
  const conditionalRows = specRows.filter((r) => r.isConditional);

  // 1:1 순서 매칭
  const numberMap = new Map(); // node codeIndex → { no, noDisplay, isConditional }

  for (let i = 0; i < annotatableNodes.length && i < regularRows.length; i++) {
    const node = annotatableNodes[i];
    const row = regularRows[i];
    numberMap.set(node, {
      no: row.no,
      noDisplay: row.noDisplay,
      isConditional: false,
    });
  }

  // 조건부 행을 conditionalVar로 매칭
  const conditionalNodes = [];
  collectConditionalNodes(tree, conditionalNodes);

  for (const condNode of conditionalNodes) {
    const matchRow = conditionalRows.find(
      (r) => r.component && r.component.includes(condNode.conditionalVar),
    );
    if (matchRow) {
      numberMap.set(condNode, {
        no: matchRow.no,
        noDisplay: matchRow.noDisplay,
        isConditional: true,
      });
    }
  }

  return numberMap;
}

function collectAnnotatableNodes(node, result) {
  if (!node) return;

  if (node.type === 'element' && node.tag && annotatableSet.has(node.tag.toLowerCase())) {
    result.push(node);
  }

  if (node.children) {
    for (const child of node.children) {
      // 조건부 렌더링 내부의 요소도 수집하되, conditionalVar가 있으면 조건부로 처리
      if (!child.conditionalVar) {
        collectAnnotatableNodes(child, result);
      }
    }
  }
}

function collectConditionalNodes(node, result) {
  if (!node) return;

  if (node.conditionalVar) {
    result.push(node);
  }

  if (node.children) {
    for (const child of node.children) {
      collectConditionalNodes(child, result);
    }
  }
}

// ─── HTML 렌더링 ────────────────────────────────────────────

function renderNode(node, numberMap) {
  if (!node) return '';

  // 마커 정보
  const markerInfo = numberMap.get(node);

  switch (node.type) {
    case 'text':
      return `<span style="color:#6b7280;font-size:13px;">${escapeHtml(node.textContent || '')}</span>`;

    case 'expression':
      if (node.isMapLoop) {
        return renderMapLoop(node, numberMap);
      }
      if (node.conditionalVar) {
        return renderConditional(node, numberMap, markerInfo);
      }
      // 일반 표현식
      return `<span style="
        display:inline-block;background:#f3f4f6;border:1px solid #e5e7eb;
        border-radius:4px;padding:1px 6px;font-size:11px;color:#6b7280;
        font-family:monospace;
      ">[동적]</span>`;

    case 'fragment':
      return renderChildren(node, numberMap);

    case 'element':
      return renderElement(node, numberMap, markerInfo);

    default:
      return '';
  }
}

function renderElement(node, numberMap, markerInfo) {
  const tag = (node.tag || '').toLowerCase();

  // 조건부 래핑
  if (node.conditionalVar) {
    return renderConditional(node, numberMap, markerInfo);
  }

  // map 루프 래핑
  if (node.isMapLoop) {
    return renderMapLoop(node, numberMap);
  }

  // SVG → 회색 원형 아이콘 플레이스홀더
  if (node.isSvg) {
    return renderSvgPlaceholder();
  }

  // 커스텀 컴포넌트
  if (node.isCustomComponent) {
    return renderCustomComponent(node, numberMap);
  }

  // 마커 HTML
  const marker = markerInfo ? renderMarker(markerInfo) : '';

  // 요소별 렌더링
  if (tag === 'button') return renderButton(node, numberMap, marker);
  if (tag === 'input') return renderInput(node, marker);
  if (tag === 'select') return renderSelect(node, marker);
  if (tag === 'textarea') return renderTextarea(node, marker);
  if (tag === 'a') return renderAnchor(node, numberMap, marker);
  if (tag === 'img') return renderImage(node, marker);
  if (/^h[1-4]$/.test(tag)) return renderHeading(node, tag, numberMap, marker);

  // 컨테이너 태그
  if (containerTags.has(tag)) {
    return renderContainer(node, tag, numberMap);
  }

  // 기타 태그
  const children = renderChildren(node, numberMap);
  return children;
}

function renderButton(node, numberMap, marker) {
  const text = getNodeTextContent(node) || '버튼';
  const children = renderChildren(node, numberMap);
  const hasChildContent = node.children && node.children.some(
    (c) => c.type === 'element' && c.isSvg,
  );

  return `<div style="display:inline-flex;align-items:center;position:relative;margin:4px;">
    ${marker}
    <button style="
      display:inline-flex;align-items:center;gap:6px;
      padding:8px 16px;background:#f3f4f6;border:1px solid #d1d5db;
      border-radius:6px;font-size:13px;color:#374151;cursor:default;
      font-family:inherit;
    ">${hasChildContent ? children : escapeHtml(text)}</button>
  </div>`;
}

function renderInput(node, marker) {
  const type = node.props.type || 'text';
  const placeholder = node.props.placeholder || '';
  const width = type === 'checkbox' || type === 'radio' ? '18px' : '100%';
  const maxWidth = type === 'checkbox' || type === 'radio' ? '18px' : '280px';
  const height = type === 'checkbox' || type === 'radio' ? '18px' : '36px';

  return `<div style="display:flex;align-items:center;position:relative;margin:4px;width:100%;max-width:${maxWidth};">
    ${marker}
    <div style="
      width:${width};height:${height};
      border:1px solid #d1d5db;border-radius:6px;
      background:#fff;padding:0 10px;
      display:flex;align-items:center;
      font-size:13px;color:#9ca3af;box-sizing:border-box;
    ">${escapeHtml(placeholder)}</div>
  </div>`;
}

function renderSelect(node, marker) {
  return `<div style="display:flex;align-items:center;position:relative;margin:4px;width:100%;max-width:280px;">
    ${marker}
    <div style="
      width:100%;height:36px;
      border:1px solid #d1d5db;border-radius:6px;
      background:#fff;padding:0 10px;
      display:flex;align-items:center;justify-content:space-between;
      font-size:13px;color:#9ca3af;box-sizing:border-box;
    ">
      <span>선택</span>
      <span style="font-size:10px;">&#9660;</span>
    </div>
  </div>`;
}

function renderTextarea(node, marker) {
  const placeholder = node.props.placeholder || '';
  return `<div style="display:flex;align-items:flex-start;position:relative;margin:4px;width:100%;max-width:400px;">
    ${marker}
    <div style="
      width:100%;min-height:80px;
      border:1px solid #d1d5db;border-radius:6px;
      background:#fff;padding:10px;
      font-size:13px;color:#9ca3af;box-sizing:border-box;
    ">${escapeHtml(placeholder)}</div>
  </div>`;
}

function renderAnchor(node, numberMap, marker) {
  const text = getNodeTextContent(node) || node.props.href || '링크';
  return `<span style="display:inline-flex;align-items:center;position:relative;margin:4px;">
    ${marker}
    <span style="
      text-decoration:underline;color:#374151;font-size:13px;cursor:default;
    ">${escapeHtml(text)}</span>
  </span>`;
}

function renderImage(node, marker) {
  const alt = node.props.alt || '';
  return `<div style="display:inline-flex;align-items:center;position:relative;margin:4px;">
    ${marker}
    <div style="
      width:48px;height:48px;border-radius:50%;
      background:#e5e7eb;border:1px solid #d1d5db;
      display:flex;align-items:center;justify-content:center;
      font-size:9px;color:#9ca3af;flex-shrink:0;overflow:hidden;
    ">${alt ? escapeHtml(alt) : 'IMG'}</div>
  </div>`;
}

function renderHeading(node, tag, numberMap, marker) {
  const level = parseInt(tag[1], 10);
  const sizes = { 1: 24, 2: 20, 3: 16, 4: 14 };
  const fontSize = sizes[level] || 14;
  const text = getNodeTextContent(node) || `제목 (${tag.toUpperCase()})`;

  return `<div style="display:flex;align-items:center;position:relative;margin:8px 4px;">
    ${marker}
    <${tag} style="
      font-size:${fontSize}px;font-weight:700;color:#374151;margin:0;
    ">${escapeHtml(text)}</${tag}>
  </div>`;
}

function renderSvgPlaceholder() {
  return `<div style="
    width:24px;height:24px;border-radius:50%;
    background:#e5e7eb;display:inline-flex;
    align-items:center;justify-content:center;
    flex-shrink:0;margin:2px;
  "><span style="font-size:8px;color:#9ca3af;">IC</span></div>`;
}

function renderCustomComponent(node, numberMap) {
  const name = node.tag || 'Component';
  const children = renderChildren(node, numberMap);

  return `<div style="
    border:2px dashed #d1d5db;border-radius:8px;
    padding:12px;margin:6px 4px;position:relative;
  ">
    <span style="
      position:absolute;top:-10px;left:10px;
      background:#fff;padding:0 6px;
      font-size:10px;color:#9ca3af;font-family:monospace;
    ">[${escapeHtml(name)}]</span>
    ${children}
  </div>`;
}

function renderContainer(node, tag, numberMap) {
  const className = node.props.className || node.props.class || '';
  const children = renderChildren(node, numberMap);

  // 리스트 아이템
  if (tag === 'li') {
    return `<div style="padding:4px 8px;border-bottom:1px solid #f3f4f6;">
      ${children}
    </div>`;
  }

  // 인라인 요소
  if (['span', 'label', 'small', 'strong', 'em', 'b', 'i'].includes(tag)) {
    return `<span style="color:#6b7280;font-size:13px;">${children}</span>`;
  }

  // p 태그
  if (tag === 'p') {
    return `<div style="margin:4px 0;color:#6b7280;font-size:13px;">${children}</div>`;
  }

  // 나머지 컨테이너
  const showBorder = className || ['nav', 'header', 'footer', 'aside', 'form', 'section', 'article', 'fieldset'].includes(tag);
  const borderStyle = showBorder ? 'border:1px solid #e5e7eb;border-radius:6px;' : '';
  const labelHtml = className
    ? `<span style="position:absolute;top:-8px;left:8px;background:#fff;padding:0 4px;font-size:9px;color:#d1d5db;font-family:monospace;">${escapeHtml(className.substring(0, 40))}</span>`
    : '';

  return `<div style="${borderStyle}padding:8px;margin:4px 0;position:relative;">
    ${labelHtml}
    ${children}
  </div>`;
}

function renderConditional(node, numberMap, markerInfo) {
  const condVar = node.conditionalVar || '?';
  const marker = markerInfo ? renderMarker(markerInfo) : '';
  const children = node.type === 'element' || node.type === 'fragment'
    ? renderNode({ ...node, conditionalVar: null }, numberMap)
    : '';

  return `<div style="
    border:2px dashed #f59e0b;border-radius:8px;
    padding:12px;margin:6px 4px;position:relative;
    background:rgba(245,158,11,0.04);
  ">
    ${marker}
    <span style="
      position:absolute;top:-10px;left:10px;
      background:#fffbeb;padding:0 6px;
      font-size:10px;color:#d97706;font-weight:600;
      border:1px solid #fbbf24;border-radius:4px;
    ">조건부: ${escapeHtml(condVar)}</span>
    ${children}
  </div>`;
}

function renderMapLoop(node, numberMap) {
  const children = node.type === 'element' || node.type === 'fragment'
    ? renderNode({ ...node, isMapLoop: false }, numberMap)
    : '';

  return `<div style="
    border:2px dashed #8b5cf6;border-radius:8px;
    padding:12px;margin:6px 4px;position:relative;
    background:rgba(139,92,246,0.04);
  ">
    <span style="
      position:absolute;top:-10px;left:10px;
      background:#f5f3ff;padding:0 6px;
      font-size:10px;color:#7c3aed;font-weight:600;
      border:1px solid #c4b5fd;border-radius:4px;
    ">반복</span>
    ${children}
  </div>`;
}

function renderMarker(info) {
  const isConditional = info.isConditional;

  const bg = isConditional
    ? 'rgba(217,119,6,0.85)'
    : 'rgba(239,68,68,0.85)';
  const border = isConditional
    ? 'border:1.5px dashed #fff;'
    : '';

  return `<span style="
    position:absolute;top:-8px;left:-8px;z-index:10;
    width:22px;height:22px;border-radius:50%;
    background:${bg};${border}
    color:#fff;font-size:10px;font-weight:700;
    display:flex;align-items:center;justify-content:center;
    box-shadow:0 1px 3px rgba(0,0,0,0.2);
    font-family:Pretendard,system-ui,sans-serif;
    line-height:1;pointer-events:none;
  ">${info.noDisplay}</span>`;
}

function renderChildren(node, numberMap) {
  if (!node.children || node.children.length === 0) return '';
  return node.children.map((child) => renderNode(child, numberMap)).join('\n');
}

// ─── 유틸 ───────────────────────────────────────────────────

function getNodeTextContent(node) {
  if (!node) return '';

  // 직접 텍스트 자식
  for (const child of node.children || []) {
    if (child.type === 'text' && child.textContent) {
      return child.textContent.trim();
    }
  }

  // expression 자식에서 문자열 추출 (삼항, 단순 문자열 등)
  for (const child of node.children || []) {
    if (child.type === 'expression' && child.textContent) {
      const text = extractTextFromExpression(child.textContent);
      if (text) return text;
    }
  }

  // 재귀적으로 첫 번째 텍스트 찾기
  for (const child of node.children || []) {
    if (child.type === 'element' || child.type === 'fragment') {
      const text = getNodeTextContent(child);
      if (text) return text;
    }
  }

  return '';
}

function extractTextFromExpression(expr) {
  // 삼항 연산자: cond ? "a" : "b" → 기본 상태(false 분기) 추출
  const ternaryMatch = expr.match(/\?\s*["'`].*?["'`]\s*:\s*["'`](.*?)["'`]/);
  if (ternaryMatch) return ternaryMatch[1];

  // 단순 문자열: "text"
  const strMatch = expr.match(/^["'`](.*?)["'`]$/);
  if (strMatch) return strMatch[1];

  return '';
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapHtmlDocument(bodyHtml, deviceWidth) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
    background: #fff;
    color: #374151;
    max-width: ${deviceWidth}px;
    margin: 0 auto;
    padding: 16px;
    line-height: 1.5;
  }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}
