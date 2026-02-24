/**
 * 코드에서 예외처리/검증/조건부 로직을 추출한다.
 * @param {string} code
 * @returns {Array<{type: string, description: string, condition: string}>}
 */
export function extractExceptions(code) {
  const results = [];
  const seen = new Set();

  // 1) if 조건문에서 유효성 검증 추출
  const ifRe = /if\s*\(([^)]+)\)\s*\{([^}]*)\}/g;
  let match;
  while ((match = ifRe.exec(code)) !== null) {
    const condition = match[1].trim();
    const body = match[2].trim();

    const desc = describeCondition(condition, body);
    if (desc && !seen.has(desc)) {
      seen.add(desc);
      results.push({
        type: 'validation',
        description: desc,
        condition,
      });
    }
  }

  // 2) try-catch 블록
  const tryCatchRe = /try\s*\{([\s\S]*?)\}\s*catch\s*\(\w+\)\s*\{([\s\S]*?)\}/g;
  while ((match = tryCatchRe.exec(code)) !== null) {
    const tryBody = match[1].trim();
    const catchBody = match[2].trim();

    let desc = '예외 발생 시 에러를 처리합니다.';

    // catch 블록에서 구체적인 에러 메시지 추출
    const errorMsgMatch = catchBody.match(/setError\(["']([^"']+)["']\)/);

    if (errorMsgMatch) {
      const isApi = /api|fetch|axios|호출|시뮬레이션/.test(tryBody.toLowerCase());
      desc = isApi
        ? `API 호출 실패 시 "${errorMsgMatch[1]}" 에러 메시지를 표시합니다.`
        : `예외 발생 시 "${errorMsgMatch[1]}" 에러 메시지를 표시합니다.`;
    } else if (/setError|error/.test(catchBody)) {
      desc = '예외 발생 시 에러 메시지를 표시합니다.';
    }
    if (!errorMsgMatch && /api|fetch|axios|호출|시뮬레이션/.test(tryBody.toLowerCase())) {
      desc = 'API 호출 실패 시 에러를 처리합니다.';
    }

    if (!seen.has(desc)) {
      seen.add(desc);
      results.push({
        type: 'try-catch',
        description: desc,
        condition: 'try-catch',
      });
    }
  }

  // 3) 조건부 렌더링: {condition && <Component />}
  const conditionalRenderRe = /\{(\w+)\s*&&\s*\(\s*<(\w+)/g;
  while ((match = conditionalRenderRe.exec(code)) !== null) {
    const variable = match[1];
    const tag = match[2];
    const desc = `${variable} 값이 존재할 때 ${tag} 요소를 표시합니다.`;
    if (!seen.has(desc)) {
      seen.add(desc);
      results.push({
        type: 'conditional-render',
        description: desc,
        condition: `${variable} && <${tag}>`,
      });
    }
  }

  // 4) 삼항 연산자 조건부 렌더링: {condition ? A : B}
  const ternaryRe = /\{([^?{}]+)\?\s*["'`]([^"'`]*)["'`]\s*:\s*["'`]([^"'`]*)["'`]\}/g;
  while ((match = ternaryRe.exec(code)) !== null) {
    const condition = match[1].trim();
    const trueVal = match[2];
    const falseVal = match[3];
    const desc = `${condition} 조건에 따라 "${trueVal}" 또는 "${falseVal}"을 표시합니다.`;
    if (!seen.has(desc)) {
      seen.add(desc);
      results.push({
        type: 'conditional-render',
        description: desc,
        condition,
      });
    }
  }

  // 5) disabled 속성 조건
  const disabledRe = /disabled=\{([^}]+)\}/g;
  while ((match = disabledRe.exec(code)) !== null) {
    const condition = match[1].trim();
    const desc = `${condition} 조건일 때 해당 요소를 비활성화합니다.`;
    if (!seen.has(desc)) {
      seen.add(desc);
      results.push({
        type: 'disabled',
        description: desc,
        condition,
      });
    }
  }

  return results;
}

function describeCondition(condition, body) {
  // 이메일 유효성 검사
  if (/includes\(["']@["']\)|email|이메일/.test(condition)) {
    if (/setError|error/.test(body)) {
      return '이메일 형식이 올바르지 않으면 에러 메시지를 표시합니다.';
    }
    return '이메일 형식을 검증합니다.';
  }

  // 비밀번호 길이 검사
  if (/password|비밀번호|length/.test(condition)) {
    if (/setError|error/.test(body)) {
      return '비밀번호 길이가 조건을 충족하지 않으면 에러 메시지를 표시합니다.';
    }
    return '비밀번호 유효성을 검증합니다.';
  }

  // 빈 값 검사
  if (/!(\w+)|\.length\s*===?\s*0|\.trim\(\)/.test(condition)) {
    if (/setError|error/.test(body)) {
      return '필수 입력값이 비어있으면 에러 메시지를 표시합니다.';
    }
    return '필수 입력값을 검증합니다.';
  }

  // 에러 관련
  if (/error|Error/.test(condition)) {
    return null; // 에러 표시 조건은 조건부 렌더링으로 처리
  }

  // return이 있는 early exit
  if (/return/.test(body)) {
    return `조건(${condition.substring(0, 30)}${condition.length > 30 ? '...' : ''}) 불충족 시 처리를 중단합니다.`;
  }

  return null;
}
