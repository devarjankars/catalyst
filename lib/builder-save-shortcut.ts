export function handleBuilderSave(event: KeyboardEvent, blocked: boolean, save: () => void) {
  const saveKey = event.key === "s" || event.key === "S" || (event.metaKey && event.code === "KeyS");
  if (event.defaultPrevented || !saveKey || !(event.ctrlKey || event.metaKey) ||
      event.altKey || event.shiftKey) return;

  // Suppress the browser's Save Page dialog even on key repeat or while saving.
  event.preventDefault();
  if (blocked || event.repeat || event.isComposing ||
      document.querySelector('dialog[open], [role="dialog"]:not([data-state="closed"]), [role="alertdialog"]')) return;

  save();
}

// Property controls and the rich-text editor commit pending input on blur.
// Restore focus so subsequent typing and Delete still belong to the field.
export function commitBuilderField() {
  const field = document.activeElement;
  if (!(field instanceof HTMLElement) || !(field.isContentEditable || field.matches('input, textarea, select'))) return;
  const selection = field.isContentEditable ? window.getSelection() : null;
  const range = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  field.blur();
  if (!field.isConnected || document.activeElement !== document.body) return;
  field.focus({ preventScroll: true });
  if (range && selection && field.contains(range.commonAncestorContainer)) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}
