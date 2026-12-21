export function handleBuilderDelete(event: KeyboardEvent, removeSelection: () => void) {
  if (event.key !== "Delete" || event.defaultPrevented || event.repeat || event.isComposing ||
      event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;

  const target = event.target;
  if (!(target instanceof HTMLElement) || target.isContentEditable ||
      target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="listbox"], [role="menu"]')) return;

  // A portal can open before focus moves away from the canvas.
  if (document.querySelector('dialog[open], [role="dialog"]:not([data-state="closed"]), [role="alertdialog"]')) return;

  event.preventDefault();
  removeSelection();
}
