import { useCallback, useRef, useState } from 'react';

export default function ResizeHandle({ onResize, currentWidth }) {
  const [isDragging, setIsDragging] = useState(false);
  const startRef = useRef({ x: 0, width: 0 });

  const handlePointerDown = useCallback(
    (e) => {
      e.preventDefault();
      e.target.setPointerCapture(e.pointerId);
      setIsDragging(true);
      startRef.current = { x: e.clientX, width: currentWidth };
    },
    [currentWidth],
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!isDragging) return;
      const delta = startRef.current.x - e.clientX;
      const newWidth = Math.min(Math.max(startRef.current.width + delta, 280), 800);
      onResize(newWidth);
    },
    [isDragging, onResize],
  );

  const handlePointerUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  return (
    <>
      {/* 드래그 중 전체 화면 오버레이 — iframe 이벤트 탈취 방지 */}
      {isDragging && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            cursor: 'col-resize',
          }}
        />
      )}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          width: 5,
          cursor: 'col-resize',
          background: 'transparent',
          flexShrink: 0,
          position: 'relative',
          zIndex: 10,
          touchAction: 'none',
        }}
      >
        {/* 호버 시 보이는 라인 */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 1,
            width: 3,
            borderRadius: 2,
            background: isDragging ? '#3b82f6' : 'transparent',
            transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => {
            if (!isDragging) e.currentTarget.style.background = '#3b82f6';
          }}
          onMouseLeave={(e) => {
            if (!isDragging) e.currentTarget.style.background = 'transparent';
          }}
        />
      </div>
    </>
  );
}
