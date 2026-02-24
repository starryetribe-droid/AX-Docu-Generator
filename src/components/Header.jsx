import { FileText, User, Hash, Tag } from 'lucide-react';

const fields = [
  { key: 'projectName', label: '프로젝트명', icon: FileText, placeholder: '프로젝트명을 입력하세요' },
  { key: 'screenId', label: '화면 ID', icon: Hash, placeholder: 'SCR-001' },
  { key: 'author', label: '작성자', icon: User, placeholder: '작성자명' },
  { key: 'version', label: '버전', icon: Tag, placeholder: '1.0' },
];

export default function Header({ meta, onUpdateField, pageName }) {
  return (
    <header className="bg-white border-b border-gray-200 px-6 py-3">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <FileText className="w-5 h-5 text-blue-600" />
          AX Docu-Generator
        </h1>
        <div className="flex items-center gap-3">
          {pageName && (
            <span className="text-sm text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
              {pageName}
            </span>
          )}
          <span className="text-xs text-gray-400">Code In, Spec Out</span>
        </div>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {fields.map(({ key, label, icon: Icon, placeholder }) => (
          <div key={key} className="flex items-center gap-1.5">
            <Icon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <label className="text-xs font-medium text-gray-500 whitespace-nowrap">{label}</label>
            <input
              type="text"
              value={meta[key]}
              onChange={(e) => onUpdateField(key, e.target.value)}
              placeholder={placeholder}
              className="flex-1 min-w-0 text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        ))}
      </div>
    </header>
  );
}
