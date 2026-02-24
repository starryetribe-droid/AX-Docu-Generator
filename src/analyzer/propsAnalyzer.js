/**
 * 컴포넌트의 props를 자동 분석하여 Sandpack에서 렌더링할 수 있도록
 * useState 기반 래퍼 엔트리 코드를 생성한다.
 *
 * - TypeScript interface/type 또는 destructuring에서 props 추출
 * - 콜백 props(on*)는 관련 state의 setter로 자동 연결
 * - 데이터 props는 코드 사용 패턴에서 기본값 추론
 */

/**
 * 컴포넌트 코드를 분석하여 래퍼 엔트리 코드를 반환한다.
 * props가 없으면 null (래퍼 불필요).
 */
export function generateWrapperEntry(code, relPath, options = {}) {
  const { wireframe = true, annotations = false } = options;

  const props = extractComponentProps(code);
  if (props.length === 0) return null;

  const stateDecls = [];
  const propAssignments = [];
  const stateCreated = new Set();

  // 1단계: 데이터 props → useState 생성 (콜백/setter 제외)
  for (const prop of props) {
    if (isCallbackProp(prop.name) || isSetterProp(prop.name)) continue;

    const defaultVal = findDefaultValue(prop.name, prop.typeHint, code);
    const setter = 'set' + capitalize(prop.name);
    stateDecls.push(`  const [${prop.name}, ${setter}] = useState(${defaultVal});`);
    propAssignments.push(`${prop.name}={${prop.name}}`);
    stateCreated.add(prop.name);
  }

  // 2단계: 콜백 props → 관련 state의 setter로 연결
  for (const prop of props) {
    if (!isCallbackProp(prop.name)) continue;

    const stateVar = inferStateVarForCallback(prop.name, props, code);
    if (stateVar && stateCreated.has(stateVar)) {
      propAssignments.push(buildCallbackAssignment(prop.name, stateVar));
    } else if (stateVar) {
      const defaultVal = findDefaultValue(stateVar, '', code);
      const setter = 'set' + capitalize(stateVar);
      stateDecls.push(`  const [${stateVar}, ${setter}] = useState(${defaultVal});`);
      propAssignments.push(buildCallbackAssignment(prop.name, stateVar));
      stateCreated.add(stateVar);
    } else {
      propAssignments.push(`${prop.name}={() => {}}`);
    }
  }

  // 3단계: setter props (set*) → 관련 state의 setter 직접 전달
  for (const prop of props) {
    if (!isSetterProp(prop.name)) continue;
    const stateVar = prop.name.charAt(3).toLowerCase() + prop.name.slice(4);
    if (stateCreated.has(stateVar)) {
      propAssignments.push(`${prop.name}={set${capitalize(stateVar)}}`);
    } else {
      propAssignments.push(`${prop.name}={() => {}}`);
    }
  }

  // 엔트리 코드 생성
  const imports = [
    'import { StrictMode, useState } from "react";',
    'import { createRoot } from "react-dom/client";',
    `import Component from "${relPath}";`,
  ];
  if (wireframe) imports.push('import Wireframe from "./Wireframe.js";');
  if (annotations) imports.push('import Annotations from "./Annotations.js";');

  const propsStr = propAssignments.join(' ');

  const renderItems = ['    <App />'];
  if (wireframe) renderItems.push('    <Wireframe />');
  if (annotations) renderItems.push('    <Annotations />');

  return [
    ...imports,
    '',
    'function App() {',
    ...stateDecls,
    `  return <Component ${propsStr} />;`,
    '}',
    '',
    'const root = createRoot(document.getElementById("root"));',
    'root.render(',
    '  <StrictMode>',
    ...renderItems,
    '  </StrictMode>',
    ');',
  ].join('\n');
}

// ─── Props 추출 ──────────────────────────────────────────

function extractComponentProps(code) {
  // 1. TypeScript interface: interface XxxProps { ... }
  const ifBody = extractBracedBody(code, /interface\s+\w*Props\w*\s*(?:extends\s+[^{]+)?\s*\{/);
  if (ifBody) return parsePropsBody(ifBody);

  // 2. Type alias: type XxxProps = { ... }
  const typeBody = extractBracedBody(code, /type\s+\w*Props\w*\s*=\s*\{/);
  if (typeBody) return parsePropsBody(typeBody);

  // 3. Destructured props (arrow function)
  const arrowDestruct = code.match(/=\s*\(?\s*\{([^}]+)\}\s*(?::\s*\w+)?\s*\)?\s*=>/);
  if (arrowDestruct) return parseDestructured(arrowDestruct[1]);

  // 4. Destructured props (function declaration)
  const fnDestruct = code.match(/function\s+\w+\s*\(\s*\{([^}]+)\}/);
  if (fnDestruct) return parseDestructured(fnDestruct[1]);

  return [];
}

function extractBracedBody(code, startRe) {
  const match = startRe.exec(code);
  if (!match) return null;

  const startIdx = match.index + match[0].length;
  let depth = 1;
  let i = startIdx;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  return code.substring(startIdx, i - 1);
}

function parsePropsBody(body) {
  const props = [];
  let current = '';
  let depth = 0;

  for (const ch of body) {
    if (ch === '(' || ch === '<' || ch === '{') depth++;
    else if (ch === ')' || ch === '>' || ch === '}') depth--;

    if ((ch === ';' || ch === '\n') && depth <= 0) {
      const trimmed = current.trim();
      if (trimmed) {
        const m = trimmed.match(/^(\w+)(\??):\s*(.+)$/s);
        if (m) props.push({ name: m[1], optional: m[2] === '?', typeHint: m[3].trim() });
      }
      current = '';
      depth = 0;
    } else {
      current += ch;
    }
  }
  const trimmed = current.trim();
  if (trimmed) {
    const m = trimmed.match(/^(\w+)(\??):\s*(.+)$/s);
    if (m) props.push({ name: m[1], optional: m[2] === '?', typeHint: m[3].trim() });
  }

  return props.filter((p) => p.name !== 'children' && p.name !== 'className' && p.name !== 'style');
}

function parseDestructured(str) {
  return str
    .split(',')
    .map((s) => s.trim().split(/\s*[=:]/)[0].trim())
    .filter((n) => n && n !== 'children' && n !== 'className' && n !== 'style' && !n.startsWith('...'))
    .map((name) => ({ name, typeHint: '', optional: false }));
}

// ─── 콜백 / 상태 추론 ────────────────────────────────────

function isCallbackProp(name) {
  return /^on[A-Z]/.test(name);
}

function isSetterProp(name) {
  return /^set[A-Z]/.test(name);
}

function inferStateVarForCallback(callbackName, allProps, code) {
  const propNames = allProps.map((p) => p.name);

  // 특수 케이스
  if (callbackName === 'onChange') {
    for (const c of ['value', 'checked', 'selected']) {
      if (propNames.includes(c)) return c;
    }
    return null;
  }
  if (callbackName === 'onClick') return null;

  if (/close|hide|dismiss/i.test(callbackName)) {
    for (const c of ['isOpen', 'open', 'visible', 'show', 'isVisible', 'isShow']) {
      if (propNames.includes(c)) return c;
    }
    return null;
  }

  // 일반 패턴: on{Stem}{Suffix} → stem 추출
  let stem = callbackName.slice(2); // onTabChange → TabChange
  const suffixes = ['Change', 'Click', 'Press', 'Select', 'Toggle', 'Update', 'Set', 'Handler'];
  for (const suffix of suffixes) {
    if (stem.endsWith(suffix) && stem.length > suffix.length) {
      stem = stem.slice(0, -suffix.length);
      break;
    }
  }

  const lower = stem.charAt(0).toLowerCase() + stem.slice(1);

  const candidates = [
    lower,
    'active' + stem,
    'selected' + stem,
    'current' + stem,
    'is' + stem,
  ];

  for (const c of candidates) {
    if (propNames.includes(c)) return c;
  }

  // 코드 비교 연산에서 찾기
  for (const c of candidates) {
    if (code.includes(`${c} ===`) || code.includes(`${c} !==`)) return c;
  }

  return null;
}

function buildCallbackAssignment(callbackName, stateVar) {
  const setter = 'set' + capitalize(stateVar);
  if (/close|hide|dismiss|cancel/i.test(callbackName)) {
    return `${callbackName}={() => ${setter}(false)}`;
  }
  if (/open|show|expand/i.test(callbackName)) {
    return `${callbackName}={() => ${setter}(true)}`;
  }
  if (/toggle/i.test(callbackName)) {
    return `${callbackName}={() => ${setter}(v => !v)}`;
  }
  return `${callbackName}={${setter}}`;
}

// ─── 기본값 추론 ──────────────────────────────────────────

function findDefaultValue(propName, typeHint, code) {
  // 타입 기반
  if (/boolean/i.test(typeHint)) return 'false';
  if (/number/i.test(typeHint)) return '0';
  if (/\[\]|Array/i.test(typeHint)) return '[]';

  // 이름 기반 (boolean)
  if (/^(is|has|show|can|should|enable|visible|open|checked|selected|loading|disabled)/i.test(propName)) {
    return 'false';
  }

  // 이름 기반 (number)
  if (/^(count|index|total|size|width|height|page|limit|offset|step|min|max)/i.test(propName)) {
    return '0';
  }

  // 이름 기반 (array)
  if (/^(items|list|data|options|results|rows|columns|tabs|categories|tags|menus|entries)/i.test(propName)) {
    return '[]';
  }

  // 코드에서 비교값 추출: propName === 'value'
  const compRe = new RegExp(`${escapeRegex(propName)}\\s*===?\\s*['"]([^'"]+)['"]`, 'g');
  const values = [];
  let m;
  while ((m = compRe.exec(code)) !== null) {
    if (!values.includes(m[1])) values.push(m[1]);
  }
  if (values.length > 0) return `'${values[0]}'`;

  // 콜백 함수의 문자열 인자에서 추출: onPropChange('value')
  const cbRe = new RegExp(`on\\w*${escapeRegex(propName.replace(/^active|^selected|^current/i, ''))}\\w*\\(\\s*['"]([^'"]+)['"]`, 'ig');
  while ((m = cbRe.exec(code)) !== null) {
    if (!values.includes(m[1])) values.push(m[1]);
  }
  if (values.length > 0) return `'${values[0]}'`;

  // 선택형 prop(active*, selected*, current*)이면 배열의 첫 id 값 사용
  if (/^(active|selected|current)/i.test(propName)) {
    const idMatch = code.match(/\{\s*id:\s*['"]([^'"]+)['"]/);
    if (idMatch) return `'${idMatch[1]}'`;
  }

  // string 타입 기본
  if (/string/i.test(typeHint)) return "''";

  return "''";
}

// ─── 유틸 ─────────────────────────────────────────────────

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
