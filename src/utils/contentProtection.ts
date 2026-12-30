const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA']);

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (EDITABLE_TAGS.has(target.tagName)) {
    return true;
  }
  return target.isContentEditable || Boolean(target.closest('[contenteditable="true"]'));
}

export function installContentProtection(): () => void {
  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
  };

  const onCopyOrCut = (event: ClipboardEvent) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  };

  const onSelectStart = (event: Event) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  };

  const onDragStart = (event: DragEvent) => {
    if (!isEditableTarget(event.target)) {
      event.preventDefault();
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    const ctrlOrMeta = event.ctrlKey || event.metaKey;
    const isInspectShortcut =
      event.key === 'F12' ||
      (ctrlOrMeta && event.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) ||
      (event.metaKey && event.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'u')) ||
      (ctrlOrMeta && (key === 'u' || key === 's' || key === 'p'));

    if (isInspectShortcut) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (
      ctrlOrMeta &&
      !isEditableTarget(event.target) &&
      (key === 'c' || key === 'x' || key === 'a')
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('copy', onCopyOrCut, true);
  document.addEventListener('cut', onCopyOrCut, true);
  document.addEventListener('selectstart', onSelectStart, true);
  document.addEventListener('dragstart', onDragStart, true);
  window.addEventListener('keydown', onKeyDown, true);

  return () => {
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('copy', onCopyOrCut, true);
    document.removeEventListener('cut', onCopyOrCut, true);
    document.removeEventListener('selectstart', onSelectStart, true);
    document.removeEventListener('dragstart', onDragStart, true);
    window.removeEventListener('keydown', onKeyDown, true);
  };
}
