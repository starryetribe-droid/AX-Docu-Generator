/**
 * Sandpack에서 임의의 React/TypeScript 코드를 실행할 수 있도록 전처리한다.
 *
 * 1. 이미지 import → 회색 원형 SVG data URI 상수로 교체
 * 2. CSS import   → 빈 스텁 파일 생성
 * 3. 로컬 컴포넌트 import → 와이어프레임 스텁 컴포넌트 생성
 * 4. TypeScript  → @ts-nocheck 추가 (react-ts 템플릿 사용)
 */

const IMAGE_RE = /\.(png|jpe?g|gif|svg|webp|avif|ico|bmp)$/i;
const CSS_RE = /\.(css|scss|sass|less|styl)$/i;
const ICON_PKG_RE = /react-icons|@heroicons|lucide|@iconify|ionicons|feather|@fortawesome|@ant-design\/icons|@mui\/icons|@tabler\/icons|phosphor/i;

const CIRCLE_SVG =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80">' +
      '<circle cx="40" cy="40" r="38" fill="#e5e7eb" stroke="#d1d5db" stroke-width="1"/>' +
      '</svg>',
  );

export function preprocessForSandpack(code, options = {}) {
  const extraFiles = {};
  const isTypeScript = detectTypeScript(code);
  const skipCssPaths = options.skipCssPaths || new Set();

  const lines = code.split('\n');
  const raw = [];

  for (const line of lines) {
    raw.push(processLine(line, extraFiles, skipCssPaths));
  }

  // import 문을 const 선언보다 앞에 배치 (ES 모듈 문법 준수)
  // 이미지 import가 const로 변환되면 뒤따르는 import가 const 아래로 내려가
  // 번들러가 조용히 실패할 수 있다.
  const imports = [];
  const body = [];
  for (const line of raw) {
    if (/^\s*import\b/.test(line)) {
      imports.push(line);
    } else {
      body.push(line);
    }
  }

  const out = [];
  // TypeScript 코드면 @ts-nocheck 삽입 (타입 오류 무시, 반드시 최상단)
  if (isTypeScript) {
    out.push('// @ts-nocheck');
  }
  out.push(...imports, ...body);

  let processedCode = out.join('\n');

  // TypeScript 전용 구문을 안전하게 제거 (Sandpack 번들러 호환)
  if (isTypeScript) {
    // 'as Type' 단언 제거: } as React.CSSProperties, ) as string 등
    processedCode = processedCode.replace(/\}\s+as\s+\w+(?:\.\w+)*(?:<[^>]*>)?/g, '}');
    processedCode = processedCode.replace(/\)\s+as\s+\w+(?:\.\w+)*(?:<[^>]*>)?/g, ')');
    // interface 선언 제거 (중첩 {} 처리)
    processedCode = stripBracedDeclarations(processedCode, /\binterface\s+\w+\s*(?:extends\s+[^{]+?)?\s*\{/g);
    // type 선언 제거 (멀티라인 객체 타입 포함)
    processedCode = stripTypeAliases(processedCode);
    // React.FC<Props> 타입 어노테이션 제거
    processedCode = processedCode.replace(/:\s*React\.FC<[^>]*>\s*/g, ' ');
  }

  // 인라인 SVG → 회색 원형 플레이스홀더 (아이콘 영역 통일)
  processedCode = processedCode.replace(
    /<svg\b[^>]*>[\s\S]*?<\/svg>/g,
    '<span data-ax-icon="true" style={{display:"inline-flex",alignItems:"center",justifyContent:"center",width:24,height:24,borderRadius:"50%",background:"#e5e7eb",border:"1px solid #d1d5db",flexShrink:0,verticalAlign:"middle"}} />',
  );

  return { processedCode, extraFiles, isTypeScript };
}

function detectTypeScript(code) {
  return (
    /:\s*React\.\w/.test(code) ||
    /\binterface\s+\w+\s*[\{<]/.test(code) ||
    /\btype\s+\w+\s*=/.test(code) ||
    /<\w+(?:Props|State|Type)>/.test(code) ||
    /:\s*(?:string|number|boolean|any|void)\b/.test(code)
  );
}

// ─── 한 줄씩 import를 분석·치환 ──────────────────────────────

function processLine(line, extraFiles, skipCssPaths) {
  const trimmed = line.trim();

  // import type → 삭제 (런타임 불필요)
  if (/^import\s+type\s+/.test(trimmed)) return '';

  // side-effect import: import './foo.css' or import 'package'
  const side = trimmed.match(/^import\s+['"]([^'"]+)['"]\s*;?\s*$/);
  if (side) {
    const sp = side[1];
    if (CSS_RE.test(sp)) {
      const name = '/' + sp.split('/').pop();
      // 사용자가 직접 등록한 CSS는 빈 스텁으로 덮어쓰지 않음
      if (!skipCssPaths.has(name)) {
        extraFiles[name] = { code: '', hidden: true };
      }
      return `import '.${name}';`;
    }
    // side-effect npm import (e.g. import 'normalize.css') → 제거
    if (!sp.startsWith('.') && !sp.startsWith('/') && !sp.startsWith('~') && !sp.startsWith('@/')) {
      if (!isBuiltinPackage(sp)) return '';
    }
    return line;
  }

  // regular import
  const imp = trimmed.match(
    /^import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;?\s*$/,
  );
  if (!imp) return line;

  const clause = imp[1];
  const path = imp[2];

  // npm 패키지 처리
  if (!path.startsWith('.') && !path.startsWith('/') && !path.startsWith('~') && !path.startsWith('@/')) {
    if (isBuiltinPackage(path)) return line;
    return stubNpmImport(clause, path, extraFiles);
  }

  // 이미지 → placeholder 상수
  if (IMAGE_RE.test(path)) {
    const v = clause.match(/^(\w+)$/);
    if (v) return `const ${v[1]} = "${CIRCLE_SVG}";`;
    return line;
  }

  // CSS → 빈 스텁 (사용자 등록 CSS는 보존)
  if (CSS_RE.test(path)) {
    const name = '/' + path.split('/').pop();
    if (!skipCssPaths.has(name)) {
      extraFiles[name] = { code: '', hidden: true };
    }
    return `import '.${name}';`;
  }

  // 로컬 모듈 → 스텁 생성
  const baseName = path.split('/').pop().replace(/\.\w+$/, '');
  const stubPath = `/${baseName}.tsx`;

  // default import
  const def = clause.match(/^(\w+)$/);
  if (def) {
    ensureStub(extraFiles, stubPath, () => stubDefault(def[1]));
    return `import ${def[1]} from '.${stubPath}';`;
  }

  // named imports { A, B }
  const named = clause.match(/^\{([^}]+)\}$/);
  if (named) {
    ensureStub(extraFiles, stubPath, () => stubNamed(named[1]));
    return `import { ${named[1]} } from '.${stubPath}';`;
  }

  // default + named: Foo, { Bar }
  const mixed = clause.match(/^(\w+)\s*,\s*\{([^}]+)\}$/);
  if (mixed) {
    ensureStub(extraFiles, stubPath, () =>
      stubDefault(mixed[1]) + '\n' + stubNamed(mixed[2]),
    );
    return `import ${mixed[1]}, { ${mixed[2]} } from '.${stubPath}';`;
  }

  // * as namespace
  const ns = clause.match(/^\*\s+as\s+(\w+)$/);
  if (ns) {
    ensureStub(extraFiles, stubPath, () =>
      `const ${ns[1]} = {};\nexport default ${ns[1]};`,
    );
    return `import * as ${ns[1]} from '.${stubPath}';`;
  }

  return line;
}

// ─── npm 패키지 스텁 ────────────────────────────────────────

const BUILTIN_PKGS = new Set(['react', 'react-dom']);

function isBuiltinPackage(path) {
  const base = path.split('/')[0];
  return BUILTIN_PKGS.has(base);
}

function stubNpmImport(clause, path, extraFiles) {
  const safeName = path.replace(/[@/]/g, '-').replace(/^-+|-+$/g, '').replace(/-+/g, '-');
  const stubPath = `/_npm_${safeName}.tsx`;

  // default import: import Foo from 'pkg'
  const def = clause.match(/^(\w+)$/);
  if (def) {
    ensureStub(extraFiles, stubPath, () => stubDefault(def[1]));
    return `import ${def[1]} from '.${stubPath}';`;
  }

  // named imports: import { A, B } from 'pkg'
  const named = clause.match(/^\{([^}]+)\}$/);
  if (named) {
    ensureStub(extraFiles, stubPath, () => stubNpmExports(named[1], path));
    return `import { ${named[1]} } from '.${stubPath}';`;
  }

  // default + named: import Foo, { Bar } from 'pkg'
  const mixed = clause.match(/^(\w+)\s*,\s*\{([^}]+)\}$/);
  if (mixed) {
    ensureStub(extraFiles, stubPath, () =>
      stubDefault(mixed[1]) + '\n' + stubNpmExports(mixed[2], path),
    );
    return `import ${mixed[1]}, { ${mixed[2]} } from '.${stubPath}';`;
  }

  // * as namespace
  const ns = clause.match(/^\*\s+as\s+(\w+)$/);
  if (ns) {
    ensureStub(extraFiles, stubPath, () =>
      `const ${ns[1]} = {};\nexport default ${ns[1]};`,
    );
    return `import * as ${ns[1]} from '.${stubPath}';`;
  }

  return '';
}

function stubNpmExports(clauseStr, pkgPath) {
  const names = clauseStr
    .split(',')
    .map((n) => n.trim().split(/\s+as\s+/)[0].trim())
    .filter(Boolean);

  const isIconPkg = ICON_PKG_RE.test(pkgPath || '');

  return names
    .map((name) => {
      if (/^[A-Z]/.test(name)) {
        // 아이콘 패키지이거나 이름이 아이콘 패턴이면 회색 원형
        if (isIconPkg || /Icon$/i.test(name) || /^(Io|Fa|Md|Hi|Bi|Ai|Fi|Si|Ri|Ti|Bs|Cg|Ci|Di|Gi|Go|Gr|Im|Lu|Rx|Sl|Tb|Tfi|Vsc|Wi)[A-Z]/.test(name)) {
          return `export const ${name} = (props) => (\n  <span data-ax-icon="true" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',width:24,height:24,borderRadius:'50%',background:'#e5e7eb',border:'1px solid #d1d5db',flexShrink:0,verticalAlign:'middle'}} />\n);`;
        }
        return `export const ${name} = (props) => (\n  <span data-ax-icon="true" style={{display:'inline-block',width:'1em',height:'1em',background:'#d1d5db',borderRadius:2}} />\n);`;
      }
      return `export const ${name} = () => null;`;
    })
    .join('\n\n');
}

// ─── 스텁 생성 ──────────────────────────────────────────

function ensureStub(files, path, generator) {
  if (!files[path]) {
    files[path] = { code: '// @ts-nocheck\n' + generator(), hidden: true };
  }
}

function stubDefault(name) {
  return `const ${name} = ({ children, ...props }) => (
  <div style={{border:'1px dashed #d1d5db',borderRadius:8,padding:12,margin:4,background:'#f9fafb',color:'#9ca3af',fontSize:11,textAlign:'center'}}>
    [${name}]
    {children && <div style={{marginTop:4}}>{children}</div>}
  </div>
);
export default ${name};
`;
}

// ─── TypeScript 구문 제거 ─────────────────────────────────

/**
 * 중괄호 깊이 추적으로 interface/enum 등 블록 선언을 제거한다.
 * startRe는 여는 '{' 까지를 포함하는 global 정규식이어야 한다.
 */
function stripBracedDeclarations(code, startRe) {
  let result = '';
  let lastEnd = 0;
  let match;

  // global 플래그로 반복 탐색
  startRe.lastIndex = 0;
  while ((match = startRe.exec(code)) !== null) {
    result += code.substring(lastEnd, match.index);

    // 여는 { 이후부터 깊이 추적
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < code.length && depth > 0) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      i++;
    }
    lastEnd = i;
    startRe.lastIndex = i;
  }

  result += code.substring(lastEnd);
  return result;
}

/**
 * type 별칭 선언을 제거한다.
 * 단순 타입(type Foo = string;)과 객체 타입(type Foo = { ... };) 모두 처리.
 */
function stripTypeAliases(code) {
  const re = /\btype\s+\w+\s*=\s*/g;
  let result = '';
  let lastEnd = 0;
  let match;

  while ((match = re.exec(code)) !== null) {
    result += code.substring(lastEnd, match.index);

    let i = match.index + match[0].length;

    // 공백 스킵
    while (i < code.length && /\s/.test(code[i])) i++;

    if (i < code.length && code[i] === '{') {
      // 객체 타입: 깊이 추적으로 닫는 } 찾기
      let depth = 1;
      i++;
      while (i < code.length && depth > 0) {
        if (code[i] === '{') depth++;
        else if (code[i] === '}') depth--;
        i++;
      }
      // 뒤따르는 ; 제거
      if (i < code.length && code[i] === ';') i++;
    } else {
      // 단순 타입: 다음 ; 까지
      while (i < code.length && code[i] !== ';') i++;
      if (i < code.length) i++; // ; 소비
    }

    lastEnd = i;
    re.lastIndex = i;
  }

  result += code.substring(lastEnd);
  return result;
}

function stubNamed(clauseStr) {
  const names = clauseStr
    .split(',')
    .map((n) => n.trim().split(/\s+as\s+/)[0].trim())
    .filter(Boolean);

  return names
    .map((name) => {
      if (/^[A-Z]/.test(name)) {
        return `export const ${name} = ({ children, ...props }) => (
  <div style={{border:'1px dashed #d1d5db',borderRadius:8,padding:12,margin:4,background:'#f9fafb',color:'#9ca3af',fontSize:11,textAlign:'center'}}>
    [${name}]
    {children && <div style={{marginTop:4}}>{children}</div>}
  </div>
);`;
      }
      return `export const ${name} = () => null;`;
    })
    .join('\n\n');
}
