import { generatePath } from "react-router-dom";

const generateSelectionPath = (path: string, [uid, ...selection]: string[]) => {
  // The types omit repeated parameters.
  const params = { uid, selection } as unknown as Record<string, string>;
  return generatePath(path, params);
};

export { generateSelectionPath };
