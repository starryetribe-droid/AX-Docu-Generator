import { useRef, useCallback, useState } from 'react';
import Header from './components/Header';
import PageList from './components/PageList';
import CodeEditor from './components/CodeEditor';
import SpecTable from './components/SpecTable';
import ExportButton from './components/ExportButton';
import PrintLayout from './components/PrintLayout';
import ResizeHandle from './components/ResizeHandle';
import { usePageTree } from './hooks/usePageTree';
import { useCodeAnalysis } from './hooks/useCodeAnalysis';
import { usePdfExport } from './hooks/usePdfExport';
import { analyzeCode } from './analyzer/codeAnalyzer';

export default function App() {
  const {
    tree,
    activePageId,
    activePage,
    setActivePageId,
    addPage,
    addFolder,
    deleteNode,
    renameNode,
    toggleFolder,
    updatePageData,
    moveNode,
  } = usePageTree();

  const { loading, error, analyze } = useCodeAnalysis();
  const { printRef, exportPdf } = usePdfExport();
  const codeGetterRef = useRef(null);
  const [specWidth, setSpecWidth] = useState(420);

  const handleUpdateField = useCallback(
    (field, value) => {
      if (!activePage) return;
      updatePageData(activePage.id, {
        meta: { ...activePage.meta, [field]: value },
      });
    },
    [activePage, updatePageData],
  );

  const handleAnalyze = useCallback(
    async (code) => {
      if (!activePage) return;
      const result = await analyzeCode(code);
      updatePageData(activePage.id, { code, specRows: result.rows });
    },
    [activePage, updatePageData],
  );

  const handleSelectPage = useCallback(
    (id) => {
      if (activePage && codeGetterRef.current) {
        const currentCode = codeGetterRef.current();
        if (currentCode !== activePage.code) {
          updatePageData(activePage.id, { code: currentCode });
        }
      }
      setActivePageId(id);
    },
    [activePage, setActivePageId, updatePageData],
  );

  const meta = activePage?.meta || { projectName: '', screenId: '', author: '', version: '1.0' };
  const specRows = activePage?.specRows || [];
  const code = activePage?.code || '';

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <Header
        meta={meta}
        onUpdateField={handleUpdateField}
        pageName={activePage?.name}
      />

      <main className="flex-1 min-h-0 flex">
        {/* Left: Page List */}
        <div className="w-56 bg-white border-r border-gray-200 shrink-0">
          <PageList
            tree={tree}
            activePageId={activePageId}
            onSelectPage={handleSelectPage}
            onAddPage={addPage}
            onAddFolder={addFolder}
            onDeleteNode={deleteNode}
            onRenameNode={renameNode}
            onToggleFolder={toggleFolder}
            onMoveNode={moveNode}
          />
        </div>

        {/* Center: Editor + Preview */}
        <div className="flex-1 min-w-0 bg-white flex flex-col">
          {activePage ? (
            <CodeEditor
              code={code}
              onAnalyze={handleAnalyze}
              onCodeChange={codeGetterRef}
              loading={loading}
              specRows={specRows}
              activePageId={activePageId}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
              페이지를 선택하세요
            </div>
          )}
        </div>

        {/* Resize Handle */}
        <ResizeHandle onResize={setSpecWidth} currentWidth={specWidth} />

        {/* Right: Spec Table */}
        <div className="shrink-0 flex flex-col" style={{ width: specWidth }}>
          <div className="px-4 py-2.5 bg-white border-b border-gray-200 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-gray-700">화면 명세서</h2>
            <div className="flex items-center gap-2">
              {specRows.length > 0 && (
                <span className="text-[10px] text-gray-400">{specRows.length}개 항목</span>
              )}
              <ExportButton disabled={specRows.length === 0} onExport={exportPdf} />
            </div>
          </div>
          <div className="flex-1 min-h-0 bg-white">
            {error ? (
              <div className="p-4 text-red-500 text-sm">분석 오류: {error}</div>
            ) : (
              <SpecTable specRows={specRows} />
            )}
          </div>
        </div>
      </main>

      <div className="hidden-print-source">
        <PrintLayout ref={printRef} meta={meta} specRows={specRows} />
      </div>
    </div>
  );
}
