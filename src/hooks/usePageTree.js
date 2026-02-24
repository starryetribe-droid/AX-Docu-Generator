import { useState, useCallback } from 'react';
import { defaultCode } from '../constants/defaultCode';

const emptyCode = `export default function App() {
  return (
    <div>
      <h1>새 페이지</h1>
    </div>
  );
}`;

let nextId = 2;
function genId() {
  return `node-${nextId++}`;
}

/**
 * 페이지 트리 관리 훅
 * 각 노드는 folder 또는 page 타입을 가진다.
 * page는 자체 code, specRows, meta를 보유한다.
 */
function createPage(name) {
  return {
    id: genId(),
    type: 'page',
    name,
    code: emptyCode,
    specRows: [],
    meta: { projectName: '', screenId: '', author: '', version: '1.0' },
  };
}

function createFolder(name) {
  return {
    id: genId(),
    type: 'folder',
    name,
    expanded: true,
    children: [],
  };
}

const initialTree = [
  {
    id: 'node-1',
    type: 'page',
    name: '로그인',
    code: defaultCode,
    specRows: [],
    meta: { projectName: '', screenId: 'SCR-001', author: '', version: '1.0' },
  },
];

export function usePageTree() {
  const [tree, setTree] = useState(initialTree);
  const [activePageId, setActivePageId] = useState('node-1');

  // 깊은 트리에서 노드 찾기
  const findNode = useCallback((nodes, id) => {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.type === 'folder' && node.children) {
        const found = findNode(node.children, id);
        if (found) return found;
      }
    }
    return null;
  }, []);

  // 현재 활성 페이지
  const activePage = findNode(tree, activePageId);

  // 트리에서 노드 업데이트 (immutable)
  const updateNode = useCallback((nodes, id, updater) => {
    return nodes.map((node) => {
      if (node.id === id) {
        return typeof updater === 'function' ? updater(node) : { ...node, ...updater };
      }
      if (node.type === 'folder' && node.children) {
        return { ...node, children: updateNode(node.children, id, updater) };
      }
      return node;
    });
  }, []);

  // 트리에서 노드 제거 (immutable)
  const removeNode = useCallback((nodes, id) => {
    return nodes
      .filter((node) => node.id !== id)
      .map((node) => {
        if (node.type === 'folder' && node.children) {
          return { ...node, children: removeNode(node.children, id) };
        }
        return node;
      });
  }, []);

  // 페이지 추가 (parentId가 있으면 해당 폴더 안에, 없으면 루트에)
  const addPage = useCallback((name, parentId = null) => {
    const page = createPage(name);
    setTree((prev) => {
      if (parentId) {
        return updateNode(prev, parentId, (folder) => ({
          ...folder,
          children: [...folder.children, page],
          expanded: true,
        }));
      }
      return [...prev, page];
    });
    setActivePageId(page.id);
    return page.id;
  }, [updateNode]);

  // 폴더 추가
  const addFolder = useCallback((name, parentId = null) => {
    const folder = createFolder(name);
    setTree((prev) => {
      if (parentId) {
        return updateNode(prev, parentId, (parent) => ({
          ...parent,
          children: [...parent.children, folder],
          expanded: true,
        }));
      }
      return [...prev, folder];
    });
    return folder.id;
  }, [updateNode]);

  // 노드 삭제
  const deleteNode = useCallback((id) => {
    setTree((prev) => removeNode(prev, id));
    if (activePageId === id) {
      // 다른 페이지로 전환
      const findFirstPage = (nodes) => {
        for (const n of nodes) {
          if (n.id !== id && n.type === 'page') return n.id;
          if (n.type === 'folder' && n.children) {
            const found = findFirstPage(n.children);
            if (found) return found;
          }
        }
        return null;
      };
      setTree((prev) => {
        const nextPage = findFirstPage(prev);
        if (nextPage) setActivePageId(nextPage);
        return prev;
      });
    }
  }, [activePageId, removeNode]);

  // 노드 이름 변경
  const renameNode = useCallback((id, name) => {
    setTree((prev) => updateNode(prev, id, { name }));
  }, [updateNode]);

  // 폴더 토글
  const toggleFolder = useCallback((id) => {
    setTree((prev) =>
      updateNode(prev, id, (node) => ({ ...node, expanded: !node.expanded })),
    );
  }, [updateNode]);

  // 페이지 데이터 업데이트 (code, specRows, meta)
  const updatePageData = useCallback((id, data) => {
    setTree((prev) => updateNode(prev, id, data));
  }, [updateNode]);

  // 노드를 다른 폴더로 이동
  const moveNode = useCallback((nodeId, targetFolderId) => {
    setTree((prev) => {
      const node = findNode(prev, nodeId);
      if (!node) return prev;
      // 자기 자신 안으로 이동 방지
      if (nodeId === targetFolderId) return prev;

      const removed = removeNode(prev, nodeId);

      if (targetFolderId === null) {
        // 루트로 이동
        return [...removed, node];
      }

      return updateNode(removed, targetFolderId, (folder) => ({
        ...folder,
        children: [...folder.children, node],
        expanded: true,
      }));
    });
  }, [findNode, removeNode, updateNode]);

  return {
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
  };
}
