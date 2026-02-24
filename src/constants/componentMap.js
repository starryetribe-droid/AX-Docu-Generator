export const componentMap = {
  button: '버튼',
  input: '입력 필드',
  select: '선택 박스(드롭다운)',
  textarea: '텍스트 영역',
  a: '링크',
  img: '이미지',
  h1: '제목(H1)',
  h2: '제목(H2)',
  h3: '제목(H3)',
  h4: '제목(H4)',
};

// 스토리보드에 넘버링할 UI 태그 (프리뷰 어노테이션과 동일해야 함)
export const annotatableTags = [
  'h1', 'h2', 'h3', 'h4',
  'input', 'select', 'textarea',
  'button',
  'a',
  'img',
];

export function getComponentLabel(tagName) {
  const lower = tagName.toLowerCase();
  return componentMap[lower] || tagName;
}
