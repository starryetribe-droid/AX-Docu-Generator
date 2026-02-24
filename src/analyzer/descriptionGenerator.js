/**
 * 4개 Extractor의 결과를 코드와 함께 분석하여
 * 룰 베이스(If/Given → When → Then → Exception) 형태의 SpecRow[]를 생성한다.
 * 컴포넌트에 액션이 2개 이상이면 1-1, 1-2 형태로 서브 넘버링한다.
 * 조건부 렌더링 요소(에러/로딩/성공 메시지 등)도 별도 넘버링한다.
 */
export function generateSpecRows(components, events, exceptions, conditionalElements, code) {
  const rows = [];
  let no = 1;
  const matchedHandlers = new Set();
  const matchedExceptions = new Set();
  // 정규 컴포넌트의 코드 위치 → 스펙 번호 매핑 (조건부 요소 afterNo 계산용)
  const regularPositions = [];

  // 1) UI 컴포넌트 행 (프리뷰 어노테이션 넘버링과 동기화)
  for (const comp of components) {
    const componentLabel = `${comp.label}${comp.textContent ? ` (${comp.textContent})` : ''}`;
    const currentNo = no++;
    regularPositions.push({ codeIndex: comp.codeIndex ?? 0, specNo: currentNo });

    for (const ev of comp.events) {
      matchedHandlers.add(ev.handler);
    }

    // 각 이벤트를 룰 베이스 항목으로 변환
    const ruleItems = [];

    for (const ev of comp.events) {
      const handlerBody = getHandlerBody(ev.handler, code);
      const related = findRelatedExceptions(ev, comp, exceptions, handlerBody);
      related.forEach((exc) => matchedExceptions.add(exc));

      ruleItems.push({
        condition: buildCondition(comp, ev, handlerBody, code),
        action: buildAction(comp, ev),
        result: buildResult(ev, handlerBody),
        exception:
          related.length > 0
            ? related.map((e) => e.description).join(' / ')
            : '-',
      });
    }

    // disabled 조건 별도 룰 항목
    if (comp.props.disabled) {
      const disabledExc = exceptions.find((e) => e.type === 'disabled');
      if (disabledExc) matchedExceptions.add(disabledExc);

      ruleItems.push({
        condition: getDisabledConditionText(comp, code),
        action: `${componentLabel} 비활성 상태`,
        result: '사용자 인터랙션이 차단됨',
        exception: '-',
      });
    }

    if (ruleItems.length === 0) {
      rows.push({
        no: currentNo,
        noDisplay: String(currentNo),
        component: componentLabel,
        condition: '화면 진입 시',
        action: '-',
        result: buildStaticDescription(comp),
        exception: '-',
      });
    } else if (ruleItems.length === 1) {
      rows.push({
        no: currentNo,
        noDisplay: String(currentNo),
        component: componentLabel,
        ...ruleItems[0],
      });
    } else {
      rows.push({
        no: currentNo,
        noDisplay: String(currentNo),
        component: componentLabel,
        condition: '',
        action: '',
        result: '',
        exception: '',
        isParent: true,
      });
      ruleItems.forEach((item, idx) => {
        rows.push({
          no: `${currentNo}-${idx + 1}`,
          noDisplay: `${currentNo}-${idx + 1}`,
          component: '',
          ...item,
          isSub: true,
          parentNo: currentNo,
        });
      });
    }
  }

  // 2) 조건부 렌더링 UI 요소 (에러 메시지, 로딩, 성공 메시지 등)
  for (const cond of conditionalElements) {
    // 해당 조건 변수와 관련된 conditional-render 예외를 매칭 처리
    for (const exc of exceptions) {
      if (
        exc.type === 'conditional-render' &&
        exc.condition &&
        exc.condition.includes(cond.conditionVar)
      ) {
        matchedExceptions.add(exc);
      }
    }

    // 코드 위치 기준으로 이 조건부 요소 직전의 정규 컴포넌트 번호를 계산
    let afterNo = 0;
    for (const rp of regularPositions) {
      if (rp.codeIndex < (cond.codeIndex ?? Infinity)) {
        afterNo = rp.specNo;
      }
    }

    rows.push({
      no: no++,
      noDisplay: String(no - 1),
      component: `[조건부] ${cond.label}`,
      condition: buildConditionalCondition(cond),
      action: buildConditionalAction(cond),
      result: buildConditionalResult(cond),
      exception: '-',
      isConditional: true,
      condTag: cond.tag,
      condMessages: cond.messages || [],
      condType: cond.type,
      condAfterNo: afterNo,
    });
  }

  // 3) 매칭되지 않은 이벤트 + 훅 → Hidden
  for (const ev of events) {
    if (ev.type === 'event' && matchedHandlers.has(ev.context)) continue;

    if (ev.type === 'hook') {
      rows.push({
        no: no++,
        noDisplay: String(no - 1),
        component: `[Hook] ${ev.name}`,
        condition: getHookCondition(ev, code),
        action: '-',
        result: ev.detail,
        exception: '-',
        isHidden: true,
      });
    } else {
      rows.push({
        no: no++,
        noDisplay: String(no - 1),
        component: `[Event] ${ev.name}`,
        condition: '-',
        action: ev.label,
        result: ev.detail,
        exception: '-',
        isHidden: true,
      });
    }
  }

  // 4) 매칭되지 않은 예외 → Hidden
  for (const exc of exceptions) {
    if (matchedExceptions.has(exc)) continue;

    rows.push({
      no: no++,
      noDisplay: String(no - 1),
      component: `[${getExceptionTypeLabel(exc.type)}]`,
      condition: exc.condition || '-',
      action: '-',
      result: '-',
      exception: exc.description,
      isHidden: true,
    });
  }

  return rows;
}

// ─── Helper functions ────────────────────────────────────────

/**
 * 핸들러 이름으로 함수 본문을 추출한다.
 * 중괄호 깊이를 추적하여 중첩된 블록이 있어도 정확히 함수 끝까지 추출한다.
 */
function getHandlerBody(handler, code) {
  if (/^[a-zA-Z_]\w*$/.test(handler)) {
    const fnRe = new RegExp(
      `(?:const|let|var|function)\\s+${handler}\\s*=?\\s*(?:async\\s*)?(?:\\([^)]*\\))?\\s*(?:=>)?\\s*\\{`,
    );
    const match = fnRe.exec(code);
    if (!match) return '';

    const openIdx = match.index + match[0].length;
    let depth = 1;
    let i = openIdx;

    while (i < code.length && depth > 0) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      i++;
    }

    return code.substring(openIdx, i - 1);
  }
  return handler;
}

/**
 * If / Given — 행위가 일어나기 전의 시스템 상태
 */
function buildCondition(comp, ev, handlerBody, code) {
  if (handlerBody) {
    const stateVars = findReferencedStateVars(handlerBody, code);
    if (stateVars.length > 0) {
      const names = stateVars.map((v) => humanizeVarName(v));
      return `${names.join(', ')}이(가) 입력된 상태`;
    }
    if (/if\s*\(!|validate|검증/.test(handlerBody)) {
      return '필수 입력값이 입력된 상태';
    }
  }

  if (['input', 'textarea', 'select'].includes(comp.tag)) {
    return '사용자가 해당 화면에 접근한 상태';
  }

  return '화면 진입 시';
}

/**
 * When — 사용자나 시스템이 행하는 액션
 */
function buildAction(comp, ev) {
  // 텍스트가 없는 경우 콜백 인자에서 라벨 추출
  const directLabel = comp.textContent || comp.props.placeholder;
  const textLabel = directLabel || extractCallbackArg(ev.handler) || comp.label;

  switch (ev.name) {
    case 'onClick':
      if (comp.tag === 'button') return `[${textLabel}] 버튼을 클릭`;
      if (comp.tag === 'a') return `[${textLabel}] 링크를 클릭`;
      return `[${textLabel}]을(를) 클릭`;
    case 'onChange':
      if (comp.tag === 'select')
        return `[${textLabel}] 선택 박스에서 항목을 선택`;
      return `[${textLabel}] 입력 필드에 값을 입력`;
    case 'onSubmit':
      return '폼을 제출(Submit)';
    case 'onBlur':
      return `[${textLabel}] 필드에서 포커스 이탈`;
    case 'onFocus':
      return `[${textLabel}] 필드에 포커스 진입`;
    case 'onKeyDown':
    case 'onKeyUp':
      return `[${textLabel}] 필드에서 키 입력`;
    default:
      return ev.label;
  }
}

/**
 * Then — 액션 이후에 변하는 상태
 */
function buildResult(ev, handlerBody) {
  if (!handlerBody) return ev.detail || '-';

  // 화살표 함수 언랩
  let body = handlerBody;
  const arrowMatch = handlerBody.match(/^\(?[^)]*\)?\s*=>\s*(.+)$/s);
  if (arrowMatch) body = arrowMatch[1].trim();
  if (body.startsWith('{') && body.endsWith('}')) {
    body = body.slice(1, -1).trim();
  }

  // 복수 문장이면 각각 분석
  const statements = body.split(/;\s*/).map(s => s.trim()).filter(Boolean);
  const mainStmt = statements.length > 0 ? statements[0] : body;

  // 1) 콜백 호출 (문자열 인자): onTabChange('home')
  const cbMatch = mainStmt.match(/(\w+)\(\s*['"]([^'"]+)['"]\s*\)/);
  if (cbMatch && !/^set[A-Z]/.test(cbMatch[1])) {
    const fn = cbMatch[1];
    const arg = cbMatch[2];
    return describeCallbackResult(fn, arg);
  }

  // 2) 템플릿 리터럴: navigate(`/home`)
  const tmplMatch = mainStmt.match(/(\w+)\s*\(\s*`([^`]+)`\s*\)/);
  if (tmplMatch && !/^set[A-Z]/.test(tmplMatch[1])) {
    const fn = tmplMatch[1];
    const tmpl = tmplMatch[2].replace(/\$\{[^}]+\}/g, '…');
    if (/navigate|route|push|go|redirect|link/i.test(fn))
      return `'${tmpl}' 경로로 이동됨`;
  }

  // 3) 일반 함수 호출 (변수 인자): onTabChange(tab.id)
  const generalCall = mainStmt.match(/^(\w+)\??\.\?\(|^(\w+)\s*\(/);
  if (generalCall) {
    const fn = generalCall[1] || generalCall[2];
    if (!/^set[A-Z]/.test(fn)) {
      const result = describeCallbackResultByName(fn);
      if (result) return result;
    }
  }

  const parts = [];

  // 상태 업데이트 (에러/로딩 제외)
  const setterRe = /set([A-Z]\w*)\(/g;
  const setters = [];
  let m;
  while ((m = setterRe.exec(handlerBody)) !== null) {
    const name = m[1];
    if (!/Error|Loading|IsLoading/i.test(name)) {
      setters.push(humanizeVarName(name));
    }
  }
  if (setters.length > 0) {
    parts.push(`${setters.join(', ')} 상태 값이 업데이트됨`);
  }

  // API 호출
  if (/fetch\(|axios|api\.|API|호출|시뮬레이션/.test(handlerBody)) {
    parts.push('서버 API 호출 및 응답 처리');
  }

  // 페이지 이동
  if (/navigate|router|push/.test(handlerBody)) {
    parts.push('지정된 페이지로 이동');
  }

  // 알림
  if (/alert\(/.test(handlerBody)) {
    const alertMatch = handlerBody.match(/alert\(['"]([^'"]+)['"]\)/);
    parts.push(
      alertMatch ? `"${alertMatch[1]}" 알림 표시` : '알림 메시지 표시',
    );
  }

  // 로딩 상태
  if (
    /setLoading|loading/.test(handlerBody) &&
    !parts.some((p) => p.includes('로딩'))
  ) {
    parts.push('로딩 상태 표시');
  }

  if (parts.length > 0) return parts.join(' → ');
  return ev.detail || '-';
}

function describeCallbackResult(fn, arg) {
  if (/tab|page|screen|menu|view|navigate|route|push|go|redirect/i.test(fn))
    return `'${arg}' 화면으로 전환됨`;
  if (/select|choose/i.test(fn)) return `'${arg}' 항목이 선택됨`;
  if (/change|update|switch/i.test(fn)) return `'${arg}' 값으로 상태가 변경됨`;
  if (/filter/i.test(fn)) return `'${arg}' 조건으로 목록이 필터링됨`;
  if (/sort/i.test(fn)) return `'${arg}' 기준으로 목록이 정렬됨`;
  if (/toggle/i.test(fn)) return `'${arg}' 상태가 토글됨`;
  if (/remove|delete/i.test(fn)) return `'${arg}' 항목이 삭제됨`;
  if (/add|create/i.test(fn)) return `'${arg}' 항목이 추가됨`;
  if (/open|show/i.test(fn)) return `'${arg}' 화면 요소가 표시됨`;
  if (/close|hide/i.test(fn)) return `'${arg}' 화면 요소가 닫힘`;
  return `'${arg}' 값으로 ${fn} 처리됨`;
}

function describeCallbackResultByName(fn) {
  if (/tab|page|screen|menu|view|navigate|route|push|go|redirect|link/i.test(fn))
    return '해당 화면으로 전환됨';
  if (/select|choose|pick/i.test(fn)) return '선택한 항목으로 상태가 변경됨';
  if (/change|update|switch/i.test(fn)) return '상태 값이 변경됨';
  if (/filter/i.test(fn)) return '조건에 따라 목록이 필터링됨';
  if (/sort/i.test(fn)) return '기준에 따라 목록이 정렬됨';
  if (/toggle/i.test(fn)) return '상태가 토글됨';
  if (/remove|delete/i.test(fn)) return '항목이 삭제됨';
  if (/add|create/i.test(fn)) return '항목이 추가됨';
  if (/open|show|display|expand/i.test(fn)) return '화면 요소가 표시됨';
  if (/close|hide|collapse/i.test(fn)) return '화면 요소가 닫힘';
  if (/submit|save|register/i.test(fn)) return '데이터가 서버에 저장됨';
  if (/login|signIn/i.test(fn)) return '로그인 처리됨';
  if (/logout|signOut/i.test(fn)) return '로그아웃 처리됨';
  if (/search|find/i.test(fn)) return '검색 결과가 표시됨';
  if (/reset|clear/i.test(fn)) return '입력값이 초기화됨';
  if (/refresh|reload/i.test(fn)) return '화면이 새로고침됨';
  if (/cancel/i.test(fn)) return '작업이 취소됨';
  if (/confirm|approve/i.test(fn)) return '작업이 확인/승인됨';
  if (/copy/i.test(fn)) return '클립보드에 복사됨';
  if (/share/i.test(fn)) return '공유 기능이 실행됨';
  if (/download/i.test(fn)) return '파일 다운로드가 시작됨';
  if (/upload/i.test(fn)) return '파일 업로드가 시작됨';
  if (/like|favorite|bookmark/i.test(fn)) return '즐겨찾기/좋아요 상태가 변경됨';
  return null;
}

/**
 * Exception — 핸들러와 관련된 예외 사항 매칭
 */
function findRelatedExceptions(ev, comp, exceptions, handlerBody) {
  const related = [];
  if (!handlerBody) return related;

  for (const exc of exceptions) {
    if (exc.type === 'validation') {
      if (handlerBody.includes(exc.condition)) {
        related.push(exc);
        continue;
      }
      if (
        /email|이메일/.test(exc.condition) &&
        /email|이메일/.test(handlerBody)
      ) {
        related.push(exc);
        continue;
      }
      if (
        /password|비밀번호|length/.test(exc.condition) &&
        /password|비밀번호/.test(handlerBody)
      ) {
        related.push(exc);
        continue;
      }
      if (/!(\w+)|trim/.test(exc.condition) && /if\s*\(!/.test(handlerBody)) {
        related.push(exc);
        continue;
      }
    }

    if (exc.type === 'try-catch' && /try\s*\{/.test(handlerBody)) {
      related.push(exc);
    }
  }

  return related;
}

// ─── 조건부 렌더링 요소 ────────────────────────────────────────

function buildConditionalCondition(cond) {
  const typeCondMap = {
    error: '유효성 검사 실패 또는 API 호출 실패 시',
    loading: '비동기 작업(API 호출 등) 진행 중',
    success: '작업이 성공적으로 완료된 상태',
    warning: '주의가 필요한 상태 발생 시',
    visibility: `${cond.conditionVar} 상태가 true일 때`,
    general: `${cond.conditionVar} 값이 존재할 때`,
  };
  return typeCondMap[cond.type] || `${cond.conditionVar} 값이 존재할 때`;
}

function buildConditionalAction(cond) {
  const typeActionMap = {
    error: '에러 상태가 활성화될 때',
    loading: '로딩 상태가 활성화될 때',
    success: '성공 상태가 활성화될 때',
    warning: '경고 상태가 활성화될 때',
    visibility: `${cond.conditionVar} 상태 변경 시`,
    general: `${cond.conditionVar} 상태 변경 시`,
  };
  return typeActionMap[cond.type] || `${cond.conditionVar} 상태 변경 시`;
}

function buildConditionalResult(cond) {
  if (cond.messages && cond.messages.length > 0) {
    const msgList = cond.messages.map((m) => `"${m}"`).join(', ');
    const typeLabel = {
      error: '에러 메시지',
      loading: '로딩 인디케이터',
      success: '성공 메시지',
      warning: '경고 메시지',
    }[cond.type] || '메시지';
    return `화면에 ${typeLabel}를 표시 (${msgList})`;
  }

  const typeResultMap = {
    error: '에러 메시지를 화면에 표시',
    loading: '로딩 인디케이터를 화면에 표시',
    success: '성공 메시지를 화면에 표시',
    warning: '경고 메시지를 화면에 표시',
    visibility: '해당 요소를 화면에 표시',
    general: '해당 요소를 화면에 표시',
  };
  return typeResultMap[cond.type] || '해당 요소를 화면에 표시';
}

// ─── 공통 Helper ─────────────────────────────────────────────

function buildStaticDescription(comp) {
  const parts = [];
  if (comp.textContent) parts.push(`"${comp.textContent}" 텍스트 표시`);
  if (comp.props.src) parts.push(`이미지 표시 (src: ${comp.props.src})`);
  if (comp.props.href) parts.push(`링크 표시 (href: ${comp.props.href})`);
  if (comp.props.placeholder)
    parts.push(`placeholder: "${comp.props.placeholder}"`);
  return parts.length > 0 ? parts.join(', ') : `${comp.label} 표시`;
}

function getDisabledConditionText(comp, code) {
  const re = new RegExp(
    `<${comp.tag}[^>]*disabled=\\{([^}]+)\\}`,
  );
  const match = code.match(re);
  if (match) return `${match[1].trim()} 조건일 때`;
  return '특정 조건 충족 시';
}

function getHookCondition(ev, code) {
  if (ev.name === 'useEffect') {
    if (/useEffect\(\s*\(\)\s*=>\s*\{[\s\S]*?\},\s*\[\s*\]\)/.test(code)) {
      return '컴포넌트 최초 마운트 시';
    }
    return '의존성 값 변경 시';
  }
  if (ev.name === 'useState') return '컴포넌트 초기화 시';
  return '컴포넌트 라이프사이클';
}

function findReferencedStateVars(handlerBody, code) {
  const stateRe = /const\s+\[(\w+),\s*set\w+\]\s*=\s*useState/g;
  const vars = [];
  let m;
  while ((m = stateRe.exec(code)) !== null) {
    const varName = m[1];
    if (
      handlerBody.includes(varName) &&
      !/error|loading|isLoading/i.test(varName)
    ) {
      vars.push(varName);
    }
  }
  return vars;
}

function humanizeVarName(name) {
  const map = {
    email: '이메일',
    password: '비밀번호',
    name: '이름',
    username: '사용자명',
    phone: '전화번호',
    address: '주소',
    title: '제목',
    content: '내용',
    message: '메시지',
    search: '검색어',
    query: '검색어',
    amount: '금액',
    price: '가격',
    count: '수량',
    date: '날짜',
    description: '설명',
  };
  const lower = name.toLowerCase();
  return map[lower] || name;
}

function getExceptionTypeLabel(type) {
  const map = {
    validation: '유효성 검증',
    'try-catch': '예외 처리',
    'conditional-render': '조건부 렌더링',
    disabled: '비활성 조건',
  };
  return map[type] || type;
}

/**
 * 핸들러의 콜백 호출에서 인자 값을 추출한다.
 * "() => onTabChange('home')" → "home"
 * "() => onTabChange(tab.label)" → null (변수는 추출 불가)
 */
function extractCallbackArg(handler) {
  if (!handler) return null;
  const match = handler.match(/\(\s*['"]([^'"]+)['"]\s*\)/);
  return match ? match[1] : null;
}
