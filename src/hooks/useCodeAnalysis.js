import { useState, useCallback } from 'react';
import { analyzeCode } from '../analyzer/codeAnalyzer';

export function useCodeAnalysis() {
  const [specRows, setSpecRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const analyze = useCallback(async (code) => {
    setLoading(true);
    setError(null);
    try {
      const result = await analyzeCode(code);
      setSpecRows(result.rows);
    } catch (err) {
      setError(err.message);
      setSpecRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const clearResults = useCallback(() => {
    setSpecRows([]);
    setError(null);
  }, []);

  return { specRows, loading, error, analyze, clearResults };
}
