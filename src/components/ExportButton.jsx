import { FileDown } from 'lucide-react';

export default function ExportButton({ disabled, onExport }) {
  return (
    <button
      onClick={onExport}
      disabled={disabled}
      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-md hover:bg-emerald-700 disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed transition-colors"
    >
      <FileDown className="w-4 h-4" />
      PDF 내보내기
    </button>
  );
}
