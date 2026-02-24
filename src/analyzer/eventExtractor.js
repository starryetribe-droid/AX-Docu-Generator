import { getEventLabel, getHookLabel } from '../constants/eventMap';

/**
 * JSX 코드에서 이벤트 핸들러와 React 훅을 추출한다.
 * @param {string} code
 * @returns {Array<{type: 'event'|'hook', name: string, label: string, detail: string, context: string}>}
 */
export function extractEvents(code) {
  const results = [];
  const seen = new Set();

  // 1) JSX 이벤트 핸들러: onClick={...}, onChange={...}
  const eventRe = /(\w+)=\{([^}]+)\}/g;
  const eventNames = new Set(Object.keys(
    Object.fromEntries([
      'onClick', 'onChange', 'onSubmit', 'onBlur', 'onFocus',
      'onKeyDown', 'onKeyUp', 'onKeyPress', 'onMouseEnter',
      'onMouseLeave', 'onDoubleClick', 'onScroll', 'onLoad',
      'onError', 'onInput', 'onSelect', 'onDrag', 'onDrop',
    ].map(k => [k, true]))
  ));

  let match;
  while ((match = eventRe.exec(code)) !== null) {
    const [, propName, handler] = match;
    if (!eventNames.has(propName)) continue;

    const key = `event:${propName}:${handler.trim()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // 핸들러에서 컨텍스트 추출
    const detail = describeHandler(handler.trim(), code);

    results.push({
      type: 'event',
      name: propName,
      label: getEventLabel(propName),
      detail,
      context: handler.trim(),
    });
  }

  // 2) React 훅: useState, useEffect 등
  const hookRe = /\b(useState|useEffect|useRef|useMemo|useCallback|useContext|useReducer)\b/g;
  while ((match = hookRe.exec(code)) !== null) {
    const hookName = match[1];
    if (seen.has(`hook:${hookName}`)) continue;
    seen.add(`hook:${hookName}`);

    const detail = describeHook(hookName, code);

    results.push({
      type: 'hook',
      name: hookName,
      label: getHookLabel(hookName),
      detail,
      context: '',
    });
  }

  return results;
}

function describeHandler(handler, code) {
  // 화살표 함수 언랩
  let expr = handler;
  const arrowMatch = handler.match(/^\(?[^)]*\)?\s*=>\s*(.+)$/s);
  if (arrowMatch) {
    expr = arrowMatch[1].trim();
    if (expr.startsWith('{') && expr.endsWith('}')) {
      expr = expr.slice(1, -1).trim();
    }
  }

  // setter: setSomething(value)
  const setterMatch = expr.match(/set(\w+)\(([^)]*)\)/);
  if (setterMatch) {
    const name = setterMatch[1];
    const val = setterMatch[2].trim();
    if (/^!/.test(val)) return `${name} 상태를 토글합니다.`;
    if (/e\.target\.value/.test(val)) return `사용자 입력값으로 ${name}을(를) 업데이트합니다.`;
    const strMatch = val.match(/^['"]([^'"]+)['"]$/);
    if (strMatch) return `${name}을(를) '${strMatch[1]}'(으)로 변경합니다.`;
    return `${name} 상태 값을 업데이트합니다.`;
  }

  // 콜백 호출 (문자열 인자): onTabChange('home')
  const cbMatch = expr.match(/(\w+)\(\s*['"]([^'"]+)['"]\s*\)/);
  if (cbMatch) {
    const fn = cbMatch[1]; const arg = cbMatch[2];
    if (/tab|page|screen|menu|view|navigate|route|push|go|redirect|link/i.test(fn))
      return `'${arg}' 화면으로 이동합니다.`;
    if (/select|choose/i.test(fn)) return `'${arg}' 항목을 선택합니다.`;
    if (/change|update|switch/i.test(fn)) return `'${arg}' 값으로 변경합니다.`;
    return `'${arg}' 값으로 ${fn}을(를) 실행합니다.`;
  }

  // 일반 함수 호출 (변수 인자)
  const callMatch = expr.match(/^(\w+)\s*\(/);
  if (callMatch) {
    const fn = callMatch[1];
    if (/tab|page|screen|menu|view|navigate|route|push|go|redirect|link/i.test(fn))
      return '해당 화면으로 이동합니다.';
    if (/select|choose/i.test(fn)) return '해당 항목을 선택합니다.';
    if (/toggle/i.test(fn)) return '상태를 토글합니다.';
    if (/open|show/i.test(fn)) return '화면 요소를 표시합니다.';
    if (/close|hide/i.test(fn)) return '화면 요소를 닫습니다.';
    if (/submit|save/i.test(fn)) return '데이터를 저장합니다.';
    if (/delete|remove/i.test(fn)) return '항목을 삭제합니다.';
    if (/search|find/i.test(fn)) return '검색을 실행합니다.';
  }

  // 함수명 참조: handleSubmit
  if (/^[a-zA-Z_]\w*$/.test(expr)) {
    const fnDetail = extractFunctionBody(expr, code);
    if (fnDetail) return fnDetail;
    if (/submit|save/i.test(expr)) return '데이터를 저장합니다.';
    if (/login|signIn/i.test(expr)) return '로그인을 처리합니다.';
    if (/logout|signOut/i.test(expr)) return '로그아웃을 처리합니다.';
    if (/delete|remove/i.test(expr)) return '항목을 삭제합니다.';
    if (/toggle/i.test(expr)) return '상태를 토글합니다.';
    if (/navigate|move|go/i.test(expr)) return '화면을 이동합니다.';
    if (/search|find/i.test(expr)) return '검색을 실행합니다.';
    if (/reset|clear/i.test(expr)) return '입력값을 초기화합니다.';
    return `${expr} 기능을 실행합니다.`;
  }

  if (/preventDefault/.test(expr)) return '기본 동작을 방지합니다.';
  return '사용자 인터랙션을 처리합니다.';
}

function extractFunctionBody(fnName, code) {
  // const handleSubmit = async (e) => { ... }
  const fnRe = new RegExp(
    `(?:const|let|var|function)\\s+${fnName}\\s*=?\\s*(?:async\\s*)?(?:\\([^)]*\\))?\\s*(?:=>)?\\s*\\{([\\s\\S]*?)\\n\\s*\\}`,
  );
  const match = code.match(fnRe);
  if (!match) return null;

  const body = match[1];
  const descriptions = [];

  // API 호출 감지
  if (/fetch\(|axios|api\.|API|호출|시뮬레이션/.test(body)) {
    descriptions.push('서버 API를 호출합니다.');
  }

  // 유효성 검사 감지
  if (/validate|검증|includes\(|length\s*[<>]/.test(body)) {
    descriptions.push('입력값 유효성을 검사합니다.');
  }

  // 에러 처리 감지
  if (/setError|error|에러/.test(body)) {
    descriptions.push('에러 상태를 처리합니다.');
  }

  // 로딩 상태 감지
  if (/setLoading|loading|로딩/.test(body)) {
    descriptions.push('로딩 상태를 관리합니다.');
  }

  // alert/confirm
  if (/alert\(/.test(body)) {
    descriptions.push('알림 메시지를 표시합니다.');
  }

  if (descriptions.length > 0) {
    return descriptions.join(' ');
  }

  return `${fnName} 함수를 실행합니다.`;
}

function describeHook(hookName, code) {
  if (hookName === 'useState') {
    const stateVars = [];
    const stateRe = /const\s+\[(\w+),\s*set\w+\]\s*=\s*useState\(([^)]*)\)/g;
    let m;
    while ((m = stateRe.exec(code)) !== null) {
      const name = m[1];
      const init = m[2].trim().replace(/["']/g, '');
      stateVars.push(`${name}(초기값: ${init || '없음'})`);
    }
    if (stateVars.length > 0) {
      return `상태 변수: ${stateVars.join(', ')}`;
    }
  }

  if (hookName === 'useEffect') {
    if (/useEffect\(\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*\[\s*\]\)/.test(code)) {
      return '컴포넌트 마운트 시 1회 실행됩니다.';
    }
    return '의존성 변경 시 사이드 이펙트를 실행합니다.';
  }

  return getHookLabel(hookName);
}
