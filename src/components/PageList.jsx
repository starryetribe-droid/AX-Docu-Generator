import { useState, useRef } from 'react';
import {
  FolderPlus,
  FilePlus,
  ChevronRight,
  ChevronDown,
  FileText,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Trash2,
  Pencil,
  ArrowRight,
  GripVertical,
} from 'lucide-react';

export default function PageList({
  tree,
  activePageId,
  onSelectPage,
  onAddPage,
  onAddFolder,
  onDeleteNode,
  onRenameNode,
  onToggleFolder,
  onMoveNode,
}) {
  const [contextMenu, setContextMenu] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [dragOverId, setDragOverId] = useState(null);
  const dragNodeId = useRef(null);

  const handleContextMenu = (e, node) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const closeContextMenu = () => setContextMenu(null);

  const startRename = (node) => {
    setEditingId(node.id);
    setEditValue(node.name);
    closeContextMenu();
  };

  const commitRename = () => {
    if (editingId && editValue.trim()) {
      onRenameNode(editingId, editValue.trim());
    }
    setEditingId(null);
    setEditValue('');
  };

  const handleDragStart = (e, nodeId) => {
    dragNodeId.current = nodeId;
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e, nodeId, nodeType) => {
    e.preventDefault();
    if (nodeType === 'folder') {
      setDragOverId(nodeId);
    }
  };

  const handleDragLeave = () => {
    setDragOverId(null);
  };

  const handleDrop = (e, targetId, targetType) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverId(null);
    if (dragNodeId.current && dragNodeId.current !== targetId) {
      if (targetType === 'folder') {
        onMoveNode(dragNodeId.current, targetId);
      }
    }
    dragNodeId.current = null;
  };

  const handleRootDrop = (e) => {
    e.preventDefault();
    setDragOverId(null);
    if (dragNodeId.current) {
      onMoveNode(dragNodeId.current, null);
    }
    dragNodeId.current = null;
  };

  const renderNode = (node, depth = 0) => {
    const isActive = node.type === 'page' && node.id === activePageId;
    const isEditing = editingId === node.id;
    const isDragOver = dragOverId === node.id;

    if (node.type === 'folder') {
      return (
        <div key={node.id}>
          <div
            className={`group flex items-center gap-1 px-2 py-1.5 cursor-pointer hover:bg-gray-100 rounded-md text-sm select-none ${isDragOver ? 'bg-blue-100 ring-1 ring-blue-400' : ''}`}
            style={{ paddingLeft: `${depth * 16 + 8}px` }}
            onClick={() => onToggleFolder(node.id)}
            onContextMenu={(e) => handleContextMenu(e, node)}
            draggable
            onDragStart={(e) => handleDragStart(e, node.id)}
            onDragOver={(e) => handleDragOver(e, node.id, 'folder')}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, node.id, 'folder')}
          >
            <GripVertical className="w-3 h-3 text-gray-300 opacity-0 group-hover:opacity-100 shrink-0" />
            {node.expanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            )}
            {node.expanded ? (
              <FolderOpen className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            {isEditing ? (
              <input
                autoFocus
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') setEditingId(null);
                }}
                onClick={(e) => e.stopPropagation()}
                className="flex-1 min-w-0 text-sm bg-white border border-blue-400 rounded px-1 py-0 outline-none"
              />
            ) : (
              <span className="truncate text-gray-700 font-medium">{node.name}</span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                handleContextMenu(e, node);
              }}
              className="ml-auto opacity-0 group-hover:opacity-100 p-0.5 hover:bg-gray-200 rounded"
            >
              <MoreHorizontal className="w-3.5 h-3.5 text-gray-400" />
            </button>
          </div>
          {node.expanded && node.children && (
            <div>
              {node.children.map((child) => renderNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    // page
    return (
      <div
        key={node.id}
        className={`group flex items-center gap-1 px-2 py-1.5 cursor-pointer rounded-md text-sm select-none transition-colors ${
          isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'text-gray-600 hover:bg-gray-100'
        }`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={() => onSelectPage(node.id)}
        onContextMenu={(e) => handleContextMenu(e, node)}
        draggable
        onDragStart={(e) => handleDragStart(e, node.id)}
        onDragOver={(e) => handleDragOver(e, node.id, 'page')}
        onDrop={(e) => handleDrop(e, node.id, 'page')}
      >
        <GripVertical className="w-3 h-3 text-gray-300 opacity-0 group-hover:opacity-100 shrink-0" />
        <div className="w-3.5 shrink-0" />
        <FileText className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-500' : 'text-gray-400'}`} />
        {isEditing ? (
          <input
            autoFocus
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            onBlur={commitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitRename();
              if (e.key === 'Escape') setEditingId(null);
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-w-0 text-sm bg-white border border-blue-400 rounded px-1 py-0 outline-none"
          />
        ) : (
          <span className="truncate">{node.name}</span>
        )}
        {node.specRows && node.specRows.length > 0 && (
          <span className="ml-auto text-[10px] bg-blue-100 text-blue-600 px-1.5 rounded-full shrink-0">
            {node.specRows.length}
          </span>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleContextMenu(e, node);
          }}
          className={`${node.specRows?.length > 0 ? '' : 'ml-auto'} opacity-0 group-hover:opacity-100 p-0.5 hover:bg-gray-200 rounded shrink-0`}
        >
          <MoreHorizontal className="w-3.5 h-3.5 text-gray-400" />
        </button>
      </div>
    );
  };

  // 폴더 리스트 수집 (이동 메뉴용)
  const collectFolders = (nodes, exclude = null) => {
    const folders = [];
    for (const n of nodes) {
      if (n.type === 'folder' && n.id !== exclude) {
        folders.push(n);
        if (n.children) {
          folders.push(...collectFolders(n.children, exclude));
        }
      }
    }
    return folders;
  };

  return (
    <div
      className="h-full flex flex-col"
      onClick={closeContextMenu}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleRootDrop}
    >
      {/* 헤더 */}
      <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Pages</span>
        <div className="flex gap-1">
          <button
            onClick={() => onAddFolder('새 폴더')}
            className="p-1 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-600"
            title="폴더 추가"
          >
            <FolderPlus className="w-4 h-4" />
          </button>
          <button
            onClick={() => onAddPage('새 페이지')}
            className="p-1 hover:bg-gray-100 rounded text-gray-400 hover:text-gray-600"
            title="페이지 추가"
          >
            <FilePlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 트리 */}
      <div className="flex-1 overflow-y-auto py-1 px-1">
        {tree.map((node) => renderNode(node))}
      </div>

      {/* 컨텍스트 메뉴 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          node={contextMenu.node}
          folders={collectFolders(tree, contextMenu.node.id)}
          onRename={() => startRename(contextMenu.node)}
          onDelete={() => {
            onDeleteNode(contextMenu.node.id);
            closeContextMenu();
          }}
          onAddPage={
            contextMenu.node.type === 'folder'
              ? () => {
                  onAddPage('새 페이지', contextMenu.node.id);
                  closeContextMenu();
                }
              : null
          }
          onAddFolder={
            contextMenu.node.type === 'folder'
              ? () => {
                  onAddFolder('새 폴더', contextMenu.node.id);
                  closeContextMenu();
                }
              : null
          }
          onMove={(targetId) => {
            onMoveNode(contextMenu.node.id, targetId);
            closeContextMenu();
          }}
          onClose={closeContextMenu}
        />
      )}
    </div>
  );
}

function ContextMenu({ x, y, node, folders, onRename, onDelete, onAddPage, onAddFolder, onMove, onClose }) {
  const [showMoveMenu, setShowMoveMenu] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className="absolute bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[160px] text-sm z-50"
        style={{ left: x, top: y }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onRename}
          className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-700"
        >
          <Pencil className="w-3.5 h-3.5" />
          이름 변경
        </button>

        {onAddPage && (
          <button
            onClick={onAddPage}
            className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-700"
          >
            <FilePlus className="w-3.5 h-3.5" />
            페이지 추가
          </button>
        )}

        {onAddFolder && (
          <button
            onClick={onAddFolder}
            className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-700"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            폴더 추가
          </button>
        )}

        {folders.length > 0 && (
          <div className="relative">
            <button
              onClick={() => setShowMoveMenu(!showMoveMenu)}
              className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-700"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              폴더로 이동
              <ChevronRight className="w-3 h-3 ml-auto" />
            </button>
            {showMoveMenu && (
              <div className="absolute left-full top-0 bg-white rounded-lg shadow-lg border border-gray-200 py-1 min-w-[140px]">
                <button
                  onClick={() => onMove(null)}
                  className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-600 text-xs"
                >
                  <Folder className="w-3.5 h-3.5" />
                  루트
                </button>
                {folders.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => onMove(f.id)}
                    className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-gray-100 text-gray-600 text-xs"
                  >
                    <Folder className="w-3.5 h-3.5 text-amber-500" />
                    {f.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="border-t border-gray-100 my-1" />

        <button
          onClick={onDelete}
          className="flex items-center gap-2 px-3 py-1.5 w-full text-left hover:bg-red-50 text-red-600"
        >
          <Trash2 className="w-3.5 h-3.5" />
          삭제
        </button>
      </div>
    </div>
  );
}
