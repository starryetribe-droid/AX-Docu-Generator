export const eventMap = {
  onClick: '클릭 시',
  onChange: '값 변경 시',
  onSubmit: '폼 제출 시',
  onBlur: '포커스 해제 시',
  onFocus: '포커스 시',
  onKeyDown: '키 입력 시',
  onKeyUp: '키 떼기 시',
  onKeyPress: '키 누름 시',
  onMouseEnter: '마우스 진입 시',
  onMouseLeave: '마우스 이탈 시',
  onDoubleClick: '더블 클릭 시',
  onScroll: '스크롤 시',
  onLoad: '로드 완료 시',
  onError: '에러 발생 시',
  onInput: '입력 시',
  onSelect: '선택 시',
  onDrag: '드래그 시',
  onDrop: '드롭 시',
};

export const hookMap = {
  useState: '상태 관리',
  useEffect: '사이드 이펙트 처리',
  useRef: 'DOM 참조',
  useMemo: '메모이제이션(계산 최적화)',
  useCallback: '콜백 메모이제이션',
  useContext: '컨텍스트 사용',
  useReducer: '리듀서 상태 관리',
};

export function getEventLabel(eventName) {
  return eventMap[eventName] || eventName;
}

export function getHookLabel(hookName) {
  return hookMap[hookName] || hookName;
}
