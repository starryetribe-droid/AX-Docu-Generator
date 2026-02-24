import { useState, useEffect, useRef, useMemo } from 'react';
import {
  SandpackProvider,
  SandpackLayout,
  SandpackCodeEditor,
  useSandpack,
} from '@codesandbox/sandpack-react';
import { Play, Loader2, Code, Eye, Monitor, Smartphone } from 'lucide-react';
import { parseJsxTree } from '../analyzer/jsxTreeParser';
import { generateStaticWireframe, generateFallbackWireframe } from '../analyzer/staticWireframeGenerator';

// ─── 디바이스 설정 ──────────────────────────────────────────

const DEVICES = {
  pc: { width: 1440, label: 'PC · 1440px' },
  mo: { width: 390, label: 'MO · 390px' },
};

// ─── Sandpack 내부 브릿지: 코드 추출 + 명세서 생성 버튼 ────────

function CodeExtractorBridge({ onAnalyze, onCodeChange, loading }) {
  const { sandpack } = useSandpack();

  const handleGenerate = () => {
    const code = sandpack.files[sandpack.activeFile]?.code || '';
    onAnalyze(code);
  };

  const currentCode = sandpack.files[sandpack.activeFile]?.code || '';
  if (onCodeChange) {
    onCodeChange.current = () => currentCode;
  }

  return (
    <button
      onClick={handleGenerate}
      disabled={loading}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '6px 14px',
        background: loading ? '#9ca3af' : '#2563eb',
        color: '#fff', fontSize: 12, fontWeight: 600,
        border: 'none', borderRadius: 6,
        cursor: loading ? 'not-allowed' : 'pointer',
      }}
    >
      {loading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
      {loading ? '분석 중...' : '명세서 생성'}
    </button>
  );
}

// ─── 커스텀 파일 탭 ─────────────────────────────────────────

function FileTabs() {
  const { sandpack } = useSandpack();
  const { visibleFiles, activeFile } = sandpack;

  const handleClose = (path, e) => {
    e.stopPropagation();
    if (visibleFiles.length <= 1) return;
    if (path === activeFile) {
      const nextFile = visibleFiles.find((f) => f !== path);
      if (nextFile) sandpack.setActiveFile(nextFile);
    }
    sandpack.deleteFile(path);
  };

  if (visibleFiles.length <= 1) return null;

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center',
        borderBottom: '1px solid #e5e7eb',
        background: '#f9fafb',
        overflowX: 'auto', flexShrink: 0,
      }}
    >
      {visibleFiles.map((path) => {
        const isActive = path === activeFile;
        const fileName = path.split('/').pop();
        return (
          <div
            key={path}
            onClick={() => sandpack.setActiveFile(path)}
            style={{
              display: 'flex', alignItems: 'center', gap: 4,
              padding: '5px 10px', fontSize: 11, fontWeight: isActive ? 600 : 400,
              color: isActive ? '#111' : '#6b7280',
              background: isActive ? '#fff' : 'transparent',
              borderBottom: isActive ? '2px solid #2563eb' : '2px solid transparent',
              cursor: 'pointer', whiteSpace: 'nowrap', marginBottom: -1,
            }}
          >
            {fileName}
            {visibleFiles.length > 1 && (
              <button
                onClick={(e) => handleClose(path, e)}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 16, height: 16, marginLeft: 2,
                  background: 'none', border: 'none', borderRadius: 3,
                  cursor: 'pointer', color: '#9ca3af', padding: 0,
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e5e7eb'; e.currentTarget.style.color = '#ef4444'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = '#9ca3af'; }}
              >
                <span style={{ fontSize: 11, lineHeight: 1 }}>&times;</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── 메인 컴포넌트 ─────────────────────────────────────────

export default function CodeEditor({ code, onAnalyze, onCodeChange, loading, specRows, activePageId }) {
  const [activeTab, setActiveTab] = useState('code');
  const [deviceMode, setDeviceMode] = useState('pc');

  useEffect(() => {
    if (specRows && specRows.length > 0) setActiveTab('preview');
  }, [specRows]);

  const initialFiles = useMemo(() => ({
    '/App.tsx': { code: code, active: true },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [activePageId]);

  const wireframeHtml = useMemo(() => {
    if (!specRows || specRows.length === 0) return null;
    try {
      const { tree, error } = parseJsxTree(code);
      // DEBUG
      console.log('[wireframe]', { error, tag: tree?.tag, children: tree?.children?.length, codeLen: code?.length });
      if (!tree || error) return generateFallbackWireframe(specRows);
      if (!tree.children || tree.children.length === 0) return generateFallbackWireframe(specRows);
      return generateStaticWireframe(tree, specRows, {
        deviceWidth: DEVICES[deviceMode].width,
      });
    } catch (e) {
      console.error('[wireframe] catch:', e);
      return generateFallbackWireframe(specRows);
    }
  }, [code, specRows, deviceMode]);

  const showEditor = activeTab === 'code';
  const showPreview = activeTab === 'preview';

  const tabBtn = (id, label, Icon) => (
    <button
      key={id}
      onClick={() => setActiveTab(id)}
      style={{
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '8px 12px', fontSize: 12, fontWeight: 500,
        color: activeTab === id ? '#2563eb' : '#6b7280',
        background: 'none', border: 'none', cursor: 'pointer',
        borderBottom: activeTab === id ? '2px solid #2563eb' : '2px solid transparent',
        marginBottom: -1,
      }}
    >
      <Icon size={14} /> {label}
    </button>
  );

  const deviceBtn = (id, Icon) => (
    <button
      key={id}
      onClick={() => setDeviceMode(id)}
      title={DEVICES[id].label}
      style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 28, height: 24,
        border: 'none', borderRadius: 4, cursor: 'pointer',
        background: deviceMode === id ? '#fff' : 'transparent',
        color: deviceMode === id ? '#111' : '#9ca3af',
        boxShadow: deviceMode === id ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
        transition: 'all 0.15s',
      }}
    >
      <Icon size={14} />
    </button>
  );

  // 툴바 ref — 프리뷰 오버레이 top 위치 계산용
  const toolbarRef = useRef(null);
  const [toolbarH, setToolbarH] = useState(42);
  useEffect(() => {
    if (toolbarRef.current) setToolbarH(toolbarRef.current.offsetHeight);
  });

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <SandpackProvider
        key={activePageId}
        template="react-ts"
        files={initialFiles}
        theme="light"
      >
        {/* 툴바 */}
        <div
          ref={toolbarRef}
          style={{
            display: 'flex', alignItems: 'center',
            borderBottom: '1px solid #e5e7eb',
            background: '#f9fafb', padding: '0 8px',
            flexShrink: 0, zIndex: 20, position: 'relative',
          }}
        >
          {tabBtn('code', '소스 코드', Code)}
          {tabBtn('preview', '미리보기', Eye)}

          {showPreview && (
            <div style={{ display: 'flex', gap: 2, marginLeft: 12, background: '#e5e7eb', borderRadius: 6, padding: 2 }}>
              {deviceBtn('pc', Monitor)}
              {deviceBtn('mo', Smartphone)}
            </div>
          )}

          <div style={{ marginLeft: 'auto', padding: '4px 8px' }}>
            <CodeExtractorBridge onAnalyze={onAnalyze} onCodeChange={onCodeChange} loading={loading} />
          </div>
        </div>

        {/* 코드 에디터 */}
        <SandpackLayout
          style={{
            flex: 1, border: 'none', borderRadius: 0, minHeight: 0,
          }}
        >
          <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <FileTabs />
            <SandpackCodeEditor
              showLineNumbers
              showInlineErrors
              style={{ flex: 1, minHeight: 0, overflow: 'auto' }}
            />
          </div>
        </SandpackLayout>
      </SandpackProvider>

      {/* 와이어프레임 프리뷰 — 절대 위치로 에디터 위에 오버레이 */}
      {showPreview && (
        <div style={{
          position: 'absolute',
          top: toolbarH,
          left: 0, right: 0, bottom: 0,
          overflow: 'auto',
          background: '#f9fafb',
          zIndex: 10,
        }}>
          <WireframeView
            wireframeHtml={wireframeHtml}
            deviceMode={deviceMode}
            deviceWidth={DEVICES[deviceMode].width}
          />
        </div>
      )}
    </div>
  );
}

// ─── 와이어프레임 뷰 ─────────────────────────────────────────

function WireframeView({ wireframeHtml, deviceMode, deviceWidth }) {
  const isMo = deviceMode === 'mo';
  const iframeRef = useRef(null);

  // iframe 높이 자동 조절
  const handleIframeLoad = () => {
    try {
      const iframe = iframeRef.current;
      if (iframe?.contentDocument?.body) {
        const h = iframe.contentDocument.body.scrollHeight;
        iframe.style.height = Math.max(h + 32, 400) + 'px';
      }
    } catch (e) { /* sandbox 제한 무시 */ }
  };

  if (!wireframeHtml) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 60, color: '#9ca3af', fontSize: 13,
      }}>
        "명세서 생성" 버튼을 눌러 와이어프레임을 확인하세요
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      padding: isMo ? 20 : 0, minHeight: '100%',
    }}>
      {/* 디바이스 뱃지 */}
      <div style={{
        alignSelf: 'flex-end', marginRight: 12, marginBottom: 4,
        fontSize: 10, color: '#9ca3af', fontFamily: 'monospace',
        padding: '2px 6px', background: 'rgba(255,255,255,0.85)', borderRadius: 4,
      }}>
        {DEVICES[deviceMode].label}
      </div>

      {/* 와이어프레임 iframe */}
      <div style={{
        width: deviceWidth, maxWidth: '100%',
        background: '#fff', margin: '0 auto',
        boxShadow: isMo ? '0 4px 24px rgba(0,0,0,0.12)' : 'none',
        borderRadius: isMo ? 20 : 0,
        overflow: 'hidden',
      }}>
        <iframe
          ref={iframeRef}
          srcDoc={wireframeHtml}
          onLoad={handleIframeLoad}
          style={{ width: '100%', minHeight: 400, border: 'none', display: 'block' }}
          title="와이어프레임 미리보기"
        />
      </div>
    </div>
  );
}
