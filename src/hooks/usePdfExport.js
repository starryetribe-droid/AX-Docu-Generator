import { useRef, useCallback } from 'react';
import { useReactToPrint } from 'react-to-print';

export function usePdfExport() {
  const printRef = useRef(null);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: 'AX-화면설계서',
  });

  const exportPdf = useCallback(() => {
    if (printRef.current) {
      handlePrint();
    }
  }, [handlePrint]);

  return { printRef, exportPdf };
}
