/**
 * JSX return문을 파싱하여 트리 구조를 생성한다.
 * Sandpack 라이브 렌더링 대신 정적 와이어프레임 생성에 사용.
 *
 * @param {string} code - React 컴포넌트 소스 코드
 * @returns {{ tree: JsxNode | null, error: string | null }}
 */
export function parseJsxTree(code) {
  try {
    const jsx = extractReturnBlock(code);
    // DEBUG
    console.log('[parser] extractReturnBlock:', jsx ? `${jsx.length} chars, starts: ${jsx.substring(0, 60)}` : 'NULL');
    if (!jsx) return { tree: null, error: 'return 블록을 찾을 수 없습니다' };

    const tokens = tokenize(jsx);
    console.log('[parser] tokens:', tokens.length, tokens.slice(0, 5).map(t => `${t.type}:${t.tag || t.content?.substring(0, 20) || ''}`));
    if (tokens.length === 0) return { tree: null, error: '토큰이 생성되지 않았습니다' };

    const tree = buildTree(tokens);
    console.log('[parser] tree:', tree ? `tag=${tree.tag} children=${tree.children?.length}` : 'NULL');
    if (!tree) return { tree: null, error: '트리 빌드에 실패했습니다' };

    return { tree, error: null };
  } catch (e) {
    console.error('[parser] exception:', e);
    return { tree: null, error: e.message || 'JSX 파싱 오류' };
  }
}

// ─── Phase 1: return 블록 추출 ──────────────────────────────

function extractReturnBlock(code) {
  const candidates = [];
  let match;

  // 패턴 1: return (...) 또는 return <...
  const returnRe = /\breturn\s*(\(|<)/g;
  while ((match = returnRe.exec(code)) !== null) {
    const startChar = match[1];
    if (startChar === '(') {
      const openIdx = match.index + match[0].length - 1;
      const block = extractBalanced(code, openIdx, '(', ')');
      if (block) {
        const trimmed = block.trim();
        if (trimmed.includes('<')) candidates.push(trimmed);
      }
    } else {
      const jsxStart = match.index + match[0].length - 1;
      const block = extractJsxFromPosition(code, jsxStart);
      if (block) candidates.push(block.trim());
    }
  }

  // 패턴 2: 화살표 함수 => (...) 또는 => <...
  const arrowRe = /=>\s*(\(|<)/g;
  while ((match = arrowRe.exec(code)) !== null) {
    const startChar = match[1];
    if (startChar === '(') {
      const openIdx = match.index + match[0].length - 1;
      const block = extractBalanced(code, openIdx, '(', ')');
      if (block && block.includes('<')) candidates.push(block.trim());
    } else {
      const jsxStart = match.index + match[0].length - 1;
      const block = extractJsxFromPosition(code, jsxStart);
      if (block) candidates.push(block.trim());
    }
  }

  // 가장 긴 JSX 블록 = 메인 컴포넌트의 return
  if (candidates.length === 0) return null;
  return candidates.reduce((a, b) => a.length >= b.length ? a : b);
}

function extractBalanced(code, openIdx, openCh, closeCh) {
  let depth = 0;
  let i = openIdx;

  while (i < code.length) {
    const ch = code[i];

    // 한 줄 주석 건너뛰기
    if (ch === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i);
      i = nl === -1 ? code.length : nl + 1;
      continue;
    }
    // 블록 주석 건너뛰기
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }

    // 문자열 리터럴 건너뛰기
    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(code, i);
      continue;
    }

    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return code.substring(openIdx + 1, i);
    }
    i++;
  }
  return null;
}

function extractJsxFromPosition(code, startIdx) {
  // JSX 태그의 시작부터 루트 태그가 닫힐 때까지 추출
  let depth = 0;
  let i = startIdx;
  let inTag = false;

  while (i < code.length) {
    const ch = code[i];

    // 한 줄 주석 건너뛰기
    if (ch === '/' && code[i + 1] === '/') {
      const nl = code.indexOf('\n', i);
      i = nl === -1 ? code.length : nl + 1;
      continue;
    }
    // 블록 주석 건너뛰기
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end === -1 ? code.length : end + 2;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(code, i);
      continue;
    }

    if (ch === '<') {
      if (code[i + 1] === '/') {
        // 닫는 태그
        depth--;
        const closeEnd = code.indexOf('>', i);
        if (closeEnd === -1) break;
        if (depth <= 0) return code.substring(startIdx, closeEnd + 1);
        i = closeEnd + 1;
        continue;
      } else {
        depth++;
        inTag = true;
      }
    }

    if (inTag && ch === '/') {
      if (code[i + 1] === '>') {
        depth--;
        inTag = false;
        if (depth <= 0) return code.substring(startIdx, i + 2);
        i += 2;
        continue;
      }
    }

    if (inTag && ch === '>') {
      inTag = false;
    }

    i++;
  }

  return null;
}

function skipString(code, startIdx) {
  const quote = code[startIdx];
  let i = startIdx + 1;

  if (quote === '`') {
    // 템플릿 리터럴: ${} 내부 건너뛰기
    while (i < code.length) {
      if (code[i] === '\\') { i += 2; continue; }
      if (code[i] === '$' && code[i + 1] === '{') {
        i += 2;
        let depth = 1;
        while (i < code.length && depth > 0) {
          if (code[i] === '{') depth++;
          else if (code[i] === '}') depth--;
          if (depth > 0) i++;
        }
        i++;
        continue;
      }
      if (code[i] === '`') return i + 1;
      i++;
    }
  } else {
    // 작은따옴표/큰따옴표 — 같은 줄 안에서만 검색 (JSX 텍스트 내 아포스트로피 보호)
    while (i < code.length) {
      if (code[i] === '\\') { i += 2; continue; }
      if (code[i] === quote) return i + 1;
      if (code[i] === '\n') return startIdx + 1; // 줄바꿈 전에 닫히지 않으면 문자열이 아님
      i++;
    }
  }

  return startIdx + 1; // 닫히지 않으면 한 글자만 건너뛰기 (안전장치)
}

// ─── Phase 2: 토크나이저 ────────────────────────────────────

// 토큰 타입
const TT = {
  OPEN_TAG: 'OPEN_TAG',
  CLOSE_TAG: 'CLOSE_TAG',
  SELF_CLOSE: 'SELF_CLOSE',
  TEXT: 'TEXT',
  EXPRESSION: 'EXPRESSION',
};

function tokenize(jsx) {
  const tokens = [];
  let i = 0;
  let codeIndex = 0;

  while (i < jsx.length) {
    // 공백 건너뛰기 (텍스트는 아래에서 별도 처리)
    if (jsx[i] === '{') {
      // JSX 표현식
      const start = i;
      const content = extractBraced(jsx, i);
      if (content !== null) {
        i += content.length + 2; // { + content + }
        const trimmed = content.trim();
        if (trimmed && !trimmed.startsWith('/*')) {
          tokens.push({ type: TT.EXPRESSION, content: trimmed, codeIndex: codeIndex++ });
        }
      } else {
        i++;
      }
    } else if (jsx[i] === '<') {
      if (jsx[i + 1] === '/') {
        // 닫는 태그: </tag>
        const endIdx = jsx.indexOf('>', i);
        if (endIdx === -1) break;
        const inner = jsx.substring(i + 2, endIdx).trim();
        tokens.push({ type: TT.CLOSE_TAG, tag: inner || '', codeIndex: codeIndex++ });
        i = endIdx + 1;
      } else {
        // 여는 태그 또는 자기 닫힘
        const tagResult = parseOpenTag(jsx, i);
        if (tagResult) {
          tagResult.token.codeIndex = codeIndex++;
          tokens.push(tagResult.token);
          i = tagResult.endIdx;
        } else {
          i++;
        }
      }
    } else {
      // 텍스트 노드
      let text = '';
      const textStart = i;
      while (i < jsx.length && jsx[i] !== '<' && jsx[i] !== '{') {
        text += jsx[i];
        i++;
      }
      text = text.trim();
      if (text) {
        tokens.push({ type: TT.TEXT, content: text, codeIndex: codeIndex++ });
      }
    }
  }

  return tokens;
}

function extractBraced(str, openIdx) {
  let depth = 0;
  let i = openIdx;

  while (i < str.length) {
    const ch = str[i];

    // 한 줄 주석 건너뛰기
    if (ch === '/' && str[i + 1] === '/') {
      const nl = str.indexOf('\n', i);
      i = nl === -1 ? str.length : nl + 1;
      continue;
    }
    // 블록 주석 건너뛰기
    if (ch === '/' && str[i + 1] === '*') {
      const end = str.indexOf('*/', i + 2);
      i = end === -1 ? str.length : end + 2;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(str, i);
      continue;
    }

    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return str.substring(openIdx + 1, i);
    }
    i++;
  }
  return null;
}

function parseOpenTag(jsx, startIdx) {
  // <tag ...> 또는 <tag .../> 또는 <> 또는 <tag>
  let i = startIdx + 1; // skip <

  // 프래그먼트: <>
  if (jsx[i] === '>') {
    return {
      token: { type: TT.OPEN_TAG, tag: '', props: {}, isFragment: true },
      endIdx: i + 1,
    };
  }

  // 태그명 추출
  let tag = '';
  while (i < jsx.length && /[a-zA-Z0-9._]/.test(jsx[i])) {
    tag += jsx[i];
    i++;
  }

  if (!tag) return null;

  // props 파싱
  const props = {};
  let selfClosing = false;

  while (i < jsx.length) {
    // 공백 건너뛰기
    while (i < jsx.length && /\s/.test(jsx[i])) i++;

    if (jsx[i] === '/' && jsx[i + 1] === '>') {
      selfClosing = true;
      i += 2;
      break;
    }

    if (jsx[i] === '>') {
      i++;
      break;
    }

    // prop name
    let propName = '';
    while (i < jsx.length && /[a-zA-Z0-9_-]/.test(jsx[i])) {
      propName += jsx[i];
      i++;
    }

    if (!propName) { i++; continue; }

    if (jsx[i] === '=') {
      i++; // skip =

      if (jsx[i] === '"') {
        // string prop: prop="value"
        const closeQuote = jsx.indexOf('"', i + 1);
        if (closeQuote !== -1) {
          props[propName] = jsx.substring(i + 1, closeQuote);
          i = closeQuote + 1;
        }
      } else if (jsx[i] === "'") {
        const closeQuote = jsx.indexOf("'", i + 1);
        if (closeQuote !== -1) {
          props[propName] = jsx.substring(i + 1, closeQuote);
          i = closeQuote + 1;
        }
      } else if (jsx[i] === '{') {
        // JSX expression prop: prop={...}
        const content = extractBraced(jsx, i);
        if (content !== null) {
          props[propName] = content.trim();
          i += content.length + 2;
        }
      }
    } else {
      // boolean prop: disabled, required, etc.
      props[propName] = true;
    }
  }

  const tokenType = selfClosing ? TT.SELF_CLOSE : TT.OPEN_TAG;

  return {
    token: { type: tokenType, tag, props, isFragment: false },
    endIdx: i,
  };
}

// ─── Phase 3: 트리 빌더 ────────────────────────────────────

function buildTree(tokens) {
  const root = { type: 'fragment', tag: null, props: {}, children: [], textContent: null, isSelfClosing: false, isCustomComponent: false, isSvg: false, conditionalVar: null, isMapLoop: false, codeIndex: 0 };
  const stack = [root];

  for (const token of tokens) {
    const parent = stack[stack.length - 1];

    switch (token.type) {
      case TT.OPEN_TAG: {
        const node = createNode(token);
        parent.children.push(node);
        stack.push(node);
        break;
      }

      case TT.SELF_CLOSE: {
        const node = createNode(token);
        node.isSelfClosing = true;
        parent.children.push(node);
        break;
      }

      case TT.CLOSE_TAG: {
        // 스택에서 매칭되는 태그 pop
        if (stack.length > 1) {
          stack.pop();
        }
        break;
      }

      case TT.TEXT: {
        parent.children.push({
          type: 'text',
          tag: null,
          props: {},
          children: [],
          textContent: token.content,
          isSelfClosing: false,
          isCustomComponent: false,
          isSvg: false,
          conditionalVar: null,
          isMapLoop: false,
          codeIndex: token.codeIndex,
        });
        break;
      }

      case TT.EXPRESSION: {
        const exprNode = parseExpression(token.content, token.codeIndex);
        if (exprNode) {
          parent.children.push(exprNode);
        }
        break;
      }
    }
  }

  // root에 children이 하나면 그것을 반환, 아니면 fragment 반환
  if (root.children.length === 1) return root.children[0];
  if (root.children.length === 0) return null;
  return root;
}

function createNode(token) {
  const tag = token.tag || '';
  const isCustom = tag.length > 0 && tag[0] === tag[0].toUpperCase() && /[a-zA-Z]/.test(tag[0]);

  return {
    type: token.isFragment ? 'fragment' : 'element',
    tag: token.isFragment ? null : tag,
    props: token.props || {},
    children: [],
    textContent: null,
    isSelfClosing: token.type === TT.SELF_CLOSE,
    isCustomComponent: isCustom,
    isSvg: tag === 'svg',
    conditionalVar: null,
    isMapLoop: false,
    codeIndex: token.codeIndex,
  };
}

function parseExpression(content, codeIndex) {
  // 주석 무시
  if (/^\/\*/.test(content)) return null;

  // 조건부 렌더링: var && <El...>  또는  var && (...)
  const condMatch = content.match(/^(\w+)\s*&&\s*/);
  if (condMatch) {
    const condVar = condMatch[1];
    const rest = content.substring(condMatch[0].length).trim();

    // 괄호로 감싸진 경우
    let inner = rest;
    if (inner.startsWith('(')) {
      inner = inner.slice(1);
      if (inner.endsWith(')')) inner = inner.slice(0, -1);
      inner = inner.trim();
    }

    if (inner.startsWith('<')) {
      // 내부 JSX 파싱
      const innerTokens = tokenize(inner);
      const innerTree = buildTree(innerTokens);
      if (innerTree) {
        innerTree.conditionalVar = condVar;
        innerTree.codeIndex = codeIndex;
        return innerTree;
      }
    }

    // JSX가 없는 조건부 표현식
    return {
      type: 'expression',
      tag: null,
      props: {},
      children: [],
      textContent: content,
      isSelfClosing: false,
      isCustomComponent: false,
      isSvg: false,
      conditionalVar: condVar,
      isMapLoop: false,
      codeIndex,
    };
  }

  // 삼항 연산자: cond ? <A/> : <B/> → true 분기만 렌더
  const ternaryMatch = content.match(/^.+\?\s*/);
  if (ternaryMatch && content.includes(':')) {
    const qIdx = content.indexOf('?');
    const colonIdx = findTernaryColon(content, qIdx + 1);
    if (colonIdx !== -1) {
      const trueBranch = content.substring(qIdx + 1, colonIdx).trim();
      let inner = trueBranch;
      if (inner.startsWith('(')) {
        inner = inner.slice(1);
        if (inner.endsWith(')')) inner = inner.slice(0, -1);
        inner = inner.trim();
      }
      if (inner.startsWith('<')) {
        const innerTokens = tokenize(inner);
        const innerTree = buildTree(innerTokens);
        if (innerTree) {
          innerTree.codeIndex = codeIndex;
          return innerTree;
        }
      }
    }
  }

  // map 루프: arr.map(... => <El...>)
  const mapMatch = content.match(/\.map\s*\(/);
  if (mapMatch) {
    // map 콜백 내부의 JSX 추출
    const mapStart = mapMatch.index + mapMatch[0].length;
    const arrowIdx = content.indexOf('=>', mapStart);
    if (arrowIdx !== -1) {
      let inner = content.substring(arrowIdx + 2).trim();
      // 마지막 닫는 괄호 제거 (map 호출의 )
      if (inner.endsWith(')')) inner = inner.slice(0, -1).trim();
      if (inner.startsWith('(')) {
        inner = inner.slice(1);
        if (inner.endsWith(')')) inner = inner.slice(0, -1);
        inner = inner.trim();
      }
      if (inner.startsWith('<')) {
        const innerTokens = tokenize(inner);
        const innerTree = buildTree(innerTokens);
        if (innerTree) {
          innerTree.isMapLoop = true;
          innerTree.codeIndex = codeIndex;
          return innerTree;
        }
      }
    }

    return {
      type: 'expression',
      tag: null,
      props: {},
      children: [],
      textContent: '[반복]',
      isSelfClosing: false,
      isCustomComponent: false,
      isSvg: false,
      conditionalVar: null,
      isMapLoop: true,
      codeIndex,
    };
  }

  // 일반 표현식: {variable}
  return {
    type: 'expression',
    tag: null,
    props: {},
    children: [],
    textContent: content,
    isSelfClosing: false,
    isCustomComponent: false,
    isSvg: false,
    conditionalVar: null,
    isMapLoop: false,
    codeIndex,
  };
}

/**
 * 삼항 연산자의 : 위치를 찾는다 (중첩된 삼항/괄호/JSX 고려).
 */
function findTernaryColon(str, startIdx) {
  let depth = 0;    // () 깊이
  let angleDep = 0; // <> 깊이
  let i = startIdx;

  while (i < str.length) {
    const ch = str[i];

    // 한 줄 주석 건너뛰기
    if (ch === '/' && str[i + 1] === '/') {
      const nl = str.indexOf('\n', i);
      i = nl === -1 ? str.length : nl + 1;
      continue;
    }
    // 블록 주석 건너뛰기
    if (ch === '/' && str[i + 1] === '*') {
      const end = str.indexOf('*/', i + 2);
      i = end === -1 ? str.length : end + 2;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      i = skipString(str, i);
      continue;
    }

    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === '<') angleDep++;
    else if (ch === '>') angleDep = Math.max(0, angleDep - 1);
    else if (ch === ':' && depth === 0 && angleDep === 0) return i;

    i++;
  }
  return -1;
}
