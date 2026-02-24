import { getComponentLabel, annotatableTags } from '../constants/componentMap';
import { getEventLabel } from '../constants/eventMap';

const annotatableSet = new Set(annotatableTags);

/**
 * 조건부 렌더링 UI 요소를 추출한다.
 * {error && (<p>...</p>)}, {loading && <div>...} 등의 패턴을 감지하고,
 * setter 호출에서 실제 메시지 문자열까지 추출한다.
 */
export function extractConditionalElements(code) {
  const results = [];
  const seen = new Set();

  // {condVar && ( <tag   또는   {condVar && <tag
  const condRe = /\{(\w+)\s*&&\s*(?:\(\s*)?<(\w+)\b/g;
  let match;

  while ((match = condRe.exec(code)) !== null) {
    const condVar = match[1];
    const tag = match[2].toLowerCase();

    const key = `${condVar}:${tag}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const type = inferConditionalType(condVar);
    const label = buildConditionalLabel(condVar, tag, type);
    const messages = findSetterMessages(condVar, code);

    results.push({ conditionVar: condVar, tag, type, label, messages, codeIndex: match.index });
  }

  return results;
}

function inferConditionalType(condVar) {
  if (/error|err|Error/i.test(condVar)) return 'error';
  if (/loading|isLoading/i.test(condVar)) return 'loading';
  if (/success|isSuccess|done|complete/i.test(condVar)) return 'success';
  if (/warning|warn/i.test(condVar)) return 'warning';
  if (/show|visible|isOpen|open|modal/i.test(condVar)) return 'visibility';
  return 'general';
}

function buildConditionalLabel(condVar, tag, type) {
  const labelMap = {
    error: '에러 메시지 영역',
    loading: '로딩 표시 영역',
    success: '성공 메시지 영역',
    warning: '경고 메시지 영역',
    visibility: `조건부 표시 영역 (${condVar})`,
    general: `조건부 영역 (${condVar})`,
  };
  return labelMap[type] || `조건부 영역 (${condVar})`;
}

/**
 * 코드에서 setter 호출의 문자열 인자를 추출한다.
 * setError("메시지") → ["메시지"]
 */
function findSetterMessages(condVar, code) {
  const setter = `set${condVar.charAt(0).toUpperCase() + condVar.slice(1)}`;
  const re = new RegExp(`${setter}\\(["']([^"']+)["']\\)`, 'g');
  const messages = [];
  let m;
  while ((m = re.exec(code)) !== null) {
    if (m[1].trim()) messages.push(m[1]);
  }
  return messages;
}

/**
 * JSX 코드에서 UI 컴포넌트를 **코드 등장 순서대로** 추출한다.
 * (DOM 순서 = 프리뷰 어노테이션 순서와 일치)
 */
export function extractComponents(code) {
  const results = [];
  const seen = new Set();

  // 코드를 순서대로 스캔하며 <tagName 을 찾는다
  const tagStartRe = /<([a-zA-Z]\w*)(?=[\s>\/])/g;
  let match;

  while ((match = tagStartRe.exec(code)) !== null) {
    const tag = match[1].toLowerCase();
    if (!annotatableSet.has(tag)) continue;

    const startIdx = match.index + match[0].length;

    // props 문자열 추출 (중괄호 깊이 추적으로 JSX 표현식 처리)
    const propsStr = extractPropsString(code, startIdx);
    const props = extractProps(propsStr);
    const events = extractEventProps(propsStr, code);

    // 텍스트 콘텐츠 추출 (단순 텍스트 또는 삼항 표현식)
    const textContent = extractTextContent(code, tag, match.index);

    // 중복 제거 키
    const key = `${tag}:${props.type || ''}:${props.placeholder || ''}:${textContent}`;
    if (seen.has(key)) continue;
    seen.add(key);

    // form의 onSubmit을 submit 버튼에 연결
    if (tag === 'button' && (props.type === 'submit' || !props.type)) {
      const formEvent = findFormSubmitHandler(code, match.index);
      if (formEvent) events.push(formEvent);
    }

    results.push({
      tag,
      label: getComponentLabel(tag),
      props,
      events,
      textContent,
      codeIndex: match.index,
    });
  }

  return results;
}

/**
 * 주어진 인덱스부터 > 또는 /> 까지의 props 문자열을 추출한다.
 * JSX의 중괄호 중첩 ({{}}, {() => {}}) 을 올바르게 처리한다.
 */
function extractPropsString(code, startIdx) {
  let depth = 0;
  let i = startIdx;
  let result = '';

  while (i < code.length) {
    const ch = code[i];
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
    } else if (depth === 0) {
      if (ch === '>' || (ch === '/' && i + 1 < code.length && code[i + 1] === '>')) {
        break;
      }
    }
    result += ch;
    i++;
  }

  return result;
}

/**
 * 태그 바로 뒤의 단순 텍스트 콘텐츠를 추출한다.
 */
function extractTextContent(code, tag, tagStartIdx) {
  // 태그의 닫는 > 찾기
  let depth = 0;
  let i = tagStartIdx;
  while (i < code.length) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    else if (code[i] === '/' && code[i + 1] === '>' && depth === 0) return ''; // 자기 닫힘
    else if (code[i] === '>' && depth === 0) break;
    i++;
  }
  i++; // > 다음

  // > 이후의 텍스트 추출
  let text = '';
  while (i < code.length && code[i] !== '<') {
    text += code[i];
    i++;
  }

  text = text.trim();

  // JSX 삼항 표현식에서 텍스트 추출: {cond ? "A" : "B"}
  const ternaryMatch = text.match(/\{[^?]+\?\s*["']([^"']*)["']\s*:\s*["']([^"']*)["']\s*\}/);
  if (ternaryMatch) {
    return ternaryMatch[2]; // 기본값(else) 사용
  }

  // 순수 텍스트
  if (text && !text.startsWith('{')) return text;

  // 직접 텍스트가 없으면 자식 <span>, <label> 등에서 추출
  const closeTag = `</${tag}>`;
  const closeIdx = code.indexOf(closeTag, tagStartIdx);
  if (closeIdx > -1) {
    const inner = code.substring(i, closeIdx);
    const childMatch = inner.match(/<(?:span|label|p|em|strong|b|small)\b[^>]*>([^<{]+)<\//);
    if (childMatch) {
      const childText = childMatch[1].trim();
      if (childText) return childText;
    }
  }

  // {variable} 형태는 무시
  return '';
}

function extractProps(propsStr) {
  const props = {};
  let m;

  const strPropRe = /(\w+)="([^"]*)"/g;
  while ((m = strPropRe.exec(propsStr)) !== null) {
    props[m[1]] = m[2];
  }

  const jsxStrPropRe = /(\w+)=\{["']([^"']*)["']\}/g;
  while ((m = jsxStrPropRe.exec(propsStr)) !== null) {
    props[m[1]] = m[2];
  }

  const boolPropRe = /\b(disabled|required|checked|readOnly|autoFocus)\b/g;
  while ((m = boolPropRe.exec(propsStr)) !== null) {
    props[m[1]] = true;
  }

  return props;
}

const eventPropNames = new Set([
  'onClick', 'onChange', 'onSubmit', 'onBlur', 'onFocus',
  'onKeyDown', 'onKeyUp', 'onInput', 'onSelect',
]);

function extractEventProps(propsStr, fullCode) {
  const events = [];
  // 이벤트 prop 매칭 (중괄호 안의 핸들러 추출)
  const eventRe = /(on[A-Z]\w*)=\{/g;
  let m;

  while ((m = eventRe.exec(propsStr)) !== null) {
    const eventName = m[1];
    if (!eventPropNames.has(eventName)) continue;

    // 핸들러 추출: 여는 { 부터 매칭되는 닫는 } 까지
    const handlerStart = m.index + m[0].length;
    const handler = extractBracedContent(propsStr, handlerStart - 1);

    const detail = describeHandler(handler, fullCode);
    events.push({
      name: eventName,
      label: getEventLabel(eventName),
      handler,
      detail,
    });
  }

  return events;
}

function extractBracedContent(str, openBraceIdx) {
  let depth = 0;
  let i = openBraceIdx;
  let result = '';

  while (i < str.length) {
    if (str[i] === '{') depth++;
    else if (str[i] === '}') {
      depth--;
      if (depth === 0) break;
    }
    if (depth > 0 && i > openBraceIdx) result += str[i];
    i++;
  }

  return result.trim();
}

/**
 * submit 버튼이 속한 form 태그의 onSubmit 핸들러를 찾는다.
 */
function findFormSubmitHandler(code, buttonIdx) {
  // 버튼 위치 이전에서 가장 가까운 <form 을 찾기
  const before = code.substring(0, buttonIdx);
  const formMatch = before.match(/<form[\s\S]*?onSubmit=\{([^}]+)\}/);
  if (!formMatch) return null;

  const handler = formMatch[1].trim();
  const detail = describeHandler(handler, code);

  return {
    name: 'onSubmit',
    label: getEventLabel('onSubmit'),
    handler,
    detail,
  };
}

function describeHandler(handler, code) {
  // 화살표 함수 언랩: () => expr, (e) => expr
  let expr = handler;
  const arrowMatch = handler.match(/^\(?[^)]*\)?\s*=>\s*(.+)$/s);
  if (arrowMatch) {
    expr = arrowMatch[1].trim();
    if (expr.startsWith('{') && expr.endsWith('}')) {
      expr = expr.slice(1, -1).trim();
    }
  }

  // 복수 문장이면 첫 의미 있는 문장 분석
  const statements = expr.split(/;\s*/).map(s => s.trim()).filter(Boolean);
  if (statements.length > 1) {
    for (const stmt of statements) {
      const d = describeSingleExpr(stmt, code);
      if (d && d !== '사용자 인터랙션 처리') return d;
    }
  }

  return describeSingleExpr(expr, code);
}

function describeSingleExpr(expr, code) {
  // setter: setSomething(value)
  const setterMatch = expr.match(/set(\w+)\(([^)]*)\)/);
  if (setterMatch) {
    return describeSetterCall(setterMatch[1], setterMatch[2].trim());
  }

  // 콜백 호출 (문자열 인자): onTabChange('home')
  const cbStrMatch = expr.match(/(\w+)\??\.\?\(\s*['"]([^'"]+)['"]\s*\)|(\w+)\(\s*['"]([^'"]+)['"]\s*\)/);
  if (cbStrMatch) {
    const fn = cbStrMatch[1] || cbStrMatch[3];
    const arg = cbStrMatch[2] || cbStrMatch[4];
    return describeCallbackAction(fn, arg);
  }

  // 콜백 호출 (템플릿 리터럴): navigate(`/home`)
  const tmplMatch = expr.match(/(\w+)\??\(?\s*`([^`]+)`\s*\)?/);
  if (tmplMatch) {
    const fn = tmplMatch[1];
    const tmpl = tmplMatch[2].replace(/\$\{[^}]+\}/g, '…');
    if (/navigate|route|push|go|redirect|link|href/i.test(fn)) {
      return `'${tmpl}' 경로로 이동`;
    }
  }

  // 일반 함수 호출 (변수 인자): onTabChange(tab.id), handlePress(item)
  const callMatch = expr.match(/^(\w+)\??\.\?\(|^(\w+)\s*\(/);
  if (callMatch) {
    const fn = callMatch[1] || callMatch[2];
    if (!/^set[A-Z]/.test(fn)) {
      return describeCallbackByFnName(fn);
    }
  }

  // 함수명 참조: handleSubmit
  if (/^[a-zA-Z_]\w*$/.test(expr)) {
    const detail = describeFunctionBody(expr, code);
    if (detail) return detail;
    return describeByFunctionName(expr);
  }

  if (/preventDefault/.test(expr)) return '기본 동작 방지';
  return '사용자 인터랙션 처리';
}

/**
 * 함수명만으로 콜백 동작을 추론한다 (인자가 변수일 때).
 */
function describeCallbackByFnName(fnName) {
  if (/tab|page|screen|menu|view|navigate|route|push|go|redirect|link/i.test(fnName))
    return '해당 화면으로 이동';
  if (/select|choose|pick/i.test(fnName)) return '해당 항목 선택';
  if (/filter/i.test(fnName)) return '목록 필터링';
  if (/sort/i.test(fnName)) return '목록 정렬 변경';
  if (/change|update|switch/i.test(fnName)) return '상태 값 변경';
  if (/toggle/i.test(fnName)) return '상태 토글';
  if (/remove|delete/i.test(fnName)) return '항목 삭제';
  if (/add|create/i.test(fnName)) return '항목 추가';
  if (/open|show|display|expand/i.test(fnName)) return '화면 요소 표시';
  if (/close|hide|collapse/i.test(fnName)) return '화면 요소 닫기';
  if (/scroll/i.test(fnName)) return '해당 위치로 스크롤';
  if (/focus/i.test(fnName)) return '해당 요소에 포커스';
  if (/play|start|resume/i.test(fnName)) return '재생 시작';
  if (/pause|stop/i.test(fnName)) return '재생 중지';
  return describeByFunctionName(fnName);
}

function describeSetterCall(varName, value) {
  if (/^!/.test(value)) return `${varName} 상태 토글`;
  if (value === 'true') return `${varName} 활성화`;
  if (value === 'false') return `${varName} 비활성화`;
  if (/e\.target\.value/.test(value)) return `사용자 입력값으로 ${varName} 업데이트`;
  const strMatch = value.match(/^['"]([^'"]+)['"]$/);
  if (strMatch) return `${varName}을(를) '${strMatch[1]}'(으)로 변경`;
  return `${varName} 상태 값 업데이트`;
}

function describeCallbackAction(fnName, arg) {
  if (/tab|page|screen|menu|view|navigate|route|push|go|redirect|link/i.test(fnName)) {
    return `'${arg}' 화면으로 이동`;
  }
  if (/select|choose|pick/i.test(fnName)) return `'${arg}' 항목 선택`;
  if (/filter/i.test(fnName)) return `'${arg}' 조건으로 필터링`;
  if (/sort/i.test(fnName)) return `'${arg}' 기준으로 정렬`;
  if (/change|set|update|switch/i.test(fnName)) return `'${arg}' 값으로 변경`;
  if (/toggle/i.test(fnName)) return `'${arg}' 상태 토글`;
  if (/remove|delete/i.test(fnName)) return `'${arg}' 항목 삭제`;
  if (/add|create/i.test(fnName)) return `'${arg}' 항목 추가`;
  return `'${arg}' 값으로 ${fnName} 실행`;
}

function describeByFunctionName(fnName) {
  if (/submit|save|register/i.test(fnName)) return '데이터 저장 요청';
  if (/delete|remove/i.test(fnName)) return '항목 삭제 처리';
  if (/edit|update|modify/i.test(fnName)) return '항목 수정 처리';
  if (/login|signIn/i.test(fnName)) return '로그인 처리';
  if (/logout|signOut/i.test(fnName)) return '로그아웃 처리';
  if (/search|find/i.test(fnName)) return '검색 실행';
  if (/toggle/i.test(fnName)) return '상태 토글(열기/닫기)';
  if (/open|show|display/i.test(fnName)) return '화면 요소 표시';
  if (/close|hide/i.test(fnName)) return '화면 요소 닫기';
  if (/reset|clear/i.test(fnName)) return '입력값 초기화';
  if (/refresh|reload/i.test(fnName)) return '화면 새로고침';
  if (/cancel/i.test(fnName)) return '작업 취소';
  if (/confirm|approve/i.test(fnName)) return '작업 확인/승인';
  if (/copy/i.test(fnName)) return '클립보드에 복사';
  if (/share/i.test(fnName)) return '공유하기';
  if (/download/i.test(fnName)) return '파일 다운로드';
  if (/upload/i.test(fnName)) return '파일 업로드';
  if (/navigate|move|go/i.test(fnName)) return '화면 이동';
  if (/select|choose/i.test(fnName)) return '항목 선택';
  if (/add|create/i.test(fnName)) return '항목 추가';
  if (/like|favorite|bookmark/i.test(fnName)) return '즐겨찾기/좋아요';
  if (/sort/i.test(fnName)) return '정렬 변경';
  if (/filter/i.test(fnName)) return '필터 적용';
  return `${fnName} 기능 실행`;
}

function describeFunctionBody(fnName, code) {
  // 중괄호 깊이 추적으로 함수 본문 전체를 정확히 추출
  const fnRe = new RegExp(
    `(?:const|let|var|function)\\s+${fnName}\\s*=?\\s*(?:async\\s*)?(?:\\([^)]*\\))?\\s*(?:=>)?\\s*\\{`,
  );
  const match = fnRe.exec(code);
  if (!match) return null;

  const openIdx = match.index + match[0].length;
  let depth = 1;
  let i = openIdx;
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }

  const body = code.substring(openIdx, i - 1);
  const parts = [];

  if (/validate|검증|includes\(|length\s*[<>]/.test(body)) parts.push('입력값 유효성 검사');
  if (/fetch\(|axios|api\.|API|호출|시뮬레이션/.test(body)) parts.push('서버 API 호출');
  if (/setError|error|에러/.test(body)) parts.push('에러 처리');
  if (/setLoading|loading|로딩/.test(body)) parts.push('로딩 상태 관리');
  if (/alert\(/.test(body)) parts.push('알림 표시');
  if (/navigate|router|push/.test(body)) parts.push('페이지 이동');

  return parts.length > 0 ? parts.join(', ') : null;
}
