import { useState } from 'react';

const initialMeta = {
  projectName: '',
  screenId: '',
  author: '',
  version: '1.0',
};

export function useMetaInfo() {
  const [meta, setMeta] = useState(initialMeta);

  const updateField = (field, value) => {
    setMeta((prev) => ({ ...prev, [field]: value }));
  };

  return { meta, updateField };
}
