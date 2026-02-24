import { useState } from 'react';
import { TableProperties, ChevronDown, ChevronRight } from 'lucide-react';

export default function SpecTable({ specRows }) {
  const [hiddenOpen, setHiddenOpen] = useState(false);

  if (specRows.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400">
        <TableProperties className="w-12 h-12 mb-3" />
        <p className="text-sm font-medium">명세서가 비어 있습니다</p>
        <p className="text-xs mt-1">좌측 에디터에서 코드를 작성한 후</p>
        <p className="text-xs">"명세서 생성" 버튼을 클릭하세요</p>
      </div>
    );
  }

  const visibleRows = specRows.filter((r) => !r.isHidden);
  const hiddenRows = specRows.filter((r) => r.isHidden);

  return (
    <div className="h-full overflow-auto">
      <table className="w-full text-xs border-collapse table-fixed">
        <thead className="sticky top-0 z-10">
          <tr className="bg-gray-800 text-white">
            <th className="px-2 py-2 text-center font-medium border border-gray-700" style={{ width: 40 }}>
              No
            </th>
            <th className="px-2 py-2 text-left font-medium border border-gray-700" style={{ width: 100 }}>
              UI 컴포넌트
            </th>
            <th className="px-2 py-2 text-left font-medium border border-gray-700">
              If / Given
            </th>
            <th className="px-2 py-2 text-left font-medium border border-gray-700">
              When
            </th>
            <th className="px-2 py-2 text-left font-medium border border-gray-700">
              Then
            </th>
            <th className="px-2 py-2 text-left font-medium border border-gray-700">
              Exception
            </th>
          </tr>
        </thead>
        <tbody>
          {visibleRows.map((row) => (
            <tr
              key={row.noDisplay}
              className={`transition-colors ${
                row.isSub
                  ? 'bg-gray-50 hover:bg-blue-50'
                  : row.isConditional
                    ? 'bg-amber-50 hover:bg-amber-100'
                    : 'hover:bg-blue-50'
              }`}
            >
              <td
                className={`px-2 py-1.5 text-center border border-gray-200 ${
                  row.isSub
                    ? 'text-blue-500 text-[10px]'
                    : row.isConditional
                      ? 'text-amber-600'
                      : 'text-gray-500'
                }`}
              >
                {row.noDisplay}
              </td>
              <td
                className={`px-2 py-1.5 font-medium border border-gray-200 ${
                  row.isParent ? 'border-b-0' : ''
                } ${row.isSub ? 'border-t-0' : ''} ${
                  row.isConditional ? 'text-amber-700' : 'text-gray-800'
                }`}
              >
                {row.component}
              </td>
              <td
                className={`px-2 py-1.5 text-gray-600 border border-gray-200 ${
                  row.isParent ? 'border-b-0' : ''
                } ${row.isSub ? 'border-t-0' : ''}`}
              >
                {row.condition}
              </td>
              <td
                className={`px-2 py-1.5 text-gray-600 border border-gray-200 ${
                  row.isParent ? 'border-b-0' : ''
                } ${row.isSub ? 'border-t-0' : ''}`}
              >
                {row.action}
              </td>
              <td
                className={`px-2 py-1.5 text-gray-600 border border-gray-200 ${
                  row.isParent ? 'border-b-0' : ''
                } ${row.isSub ? 'border-t-0' : ''}`}
              >
                {row.result}
              </td>
              <td
                className={`px-2 py-1.5 text-gray-600 border border-gray-200 ${
                  row.isParent ? 'border-b-0' : ''
                } ${row.isSub ? 'border-t-0' : ''}`}
              >
                {row.exception}
              </td>
            </tr>
          ))}

          {hiddenRows.length > 0 && (
            <>
              <tr
                className="bg-gray-100 cursor-pointer select-none hover:bg-gray-200 transition-colors"
                onClick={() => setHiddenOpen((v) => !v)}
              >
                <td colSpan={6} className="px-3 py-2 border border-gray-200">
                  <div className="flex items-center gap-1.5 text-gray-500 font-medium">
                    {hiddenOpen ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                    <span>Hidden</span>
                    <span className="text-[10px] text-gray-400 font-normal ml-1">
                      ({hiddenRows.length})
                    </span>
                  </div>
                </td>
              </tr>
              {hiddenOpen &&
                hiddenRows.map((row) => (
                  <tr
                    key={row.noDisplay}
                    className="bg-gray-50/50 hover:bg-gray-100 transition-colors"
                  >
                    <td className="px-2 py-1.5 text-center border border-gray-200 text-gray-400">
                      {row.noDisplay}
                    </td>
                    <td className="px-2 py-1.5 font-medium border border-gray-200 text-gray-500">
                      {row.component}
                    </td>
                    <td className="px-2 py-1.5 text-gray-400 border border-gray-200">
                      {row.condition}
                    </td>
                    <td className="px-2 py-1.5 text-gray-400 border border-gray-200">
                      {row.action}
                    </td>
                    <td className="px-2 py-1.5 text-gray-400 border border-gray-200">
                      {row.result}
                    </td>
                    <td className="px-2 py-1.5 text-gray-400 border border-gray-200">
                      {row.exception}
                    </td>
                  </tr>
                ))}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
