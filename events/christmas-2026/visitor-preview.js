// Tab-local UI preview. Firebase authentication and security rules remain unchanged.
let preview = false;
const listeners = new Set();
export const isVisitorPreview = () => preview;
export function setVisitorPreview(value) {
  const next = Boolean(value);
  if (next === preview) return;
  preview = next;
  for (const listener of listeners) listener(preview);
}
export function onVisitorPreviewChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
