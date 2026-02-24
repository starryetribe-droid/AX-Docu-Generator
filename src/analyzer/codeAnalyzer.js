import { extractComponents, extractConditionalElements } from './componentExtractor';
import { extractEvents } from './eventExtractor';
import { extractExceptions } from './exceptionExtractor';
import { generateSpecRows } from './descriptionGenerator';

/**
 * 코드 분석 전략 패턴 — mock/claude 모드를 쉽게 전환할 수 있는 구조
 */
const strategies = {
  mock: {
    async analyze(code) {
      const components = extractComponents(code);
      const conditionalElements = extractConditionalElements(code);
      const events = extractEvents(code);
      const exceptions = extractExceptions(code);
      const rows = generateSpecRows(components, events, exceptions, conditionalElements, code);
      return { components, events, exceptions, rows };
    },
  },

  // 향후 Claude API 연동 대비 구조
  // claude: {
  //   async analyze(code) {
  //     const response = await fetch('/api/analyze', {
  //       method: 'POST',
  //       headers: { 'Content-Type': 'application/json' },
  //       body: JSON.stringify({ code }),
  //     });
  //     return response.json();
  //   },
  // },
};

const DEFAULT_STRATEGY = 'mock';

/**
 * 코드를 분석하여 명세서 행(SpecRow[])을 반환한다.
 * @param {string} code - 분석 대상 JSX 코드
 * @param {string} [strategyName='mock'] - 분석 전략
 * @returns {Promise<{rows: Array, components: Array, events: Array, exceptions: Array}>}
 */
export async function analyzeCode(code, strategyName = DEFAULT_STRATEGY) {
  const strategy = strategies[strategyName];
  if (!strategy) {
    throw new Error(`Unknown analysis strategy: ${strategyName}`);
  }
  return strategy.analyze(code);
}
