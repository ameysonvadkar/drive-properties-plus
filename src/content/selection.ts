import { extractFolderIdFromUrl, getSelectedDriveIds } from './driveDom';

export interface SelectionState {
  selectedIds: string[];
  currentFolderId: string | null;
}

export function watchDriveSelection(onChange: (state: SelectionState) => void): () => void {
  let lastKey = '';
  let timer: number | undefined;

  const check = () => {
    const selectedIds = getSelectedDriveIds(document);
    const currentFolderId = extractFolderIdFromUrl(window.location.href);
    const key = `${selectedIds.join(',')}|${currentFolderId ?? ''}`;
    if (key !== lastKey) {
      lastKey = key;
      onChange({ selectedIds, currentFolderId });
    }
  };

  const scheduleCheck = () => {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = window.setTimeout(check, 80);
  };

  const observer = new MutationObserver(scheduleCheck);
  if (document.body) {
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-selected', 'data-id'],
      childList: true,
    });
  }

  document.addEventListener('click', scheduleCheck, true);
  document.addEventListener('keyup', scheduleCheck, true);
  window.addEventListener('popstate', scheduleCheck);
  window.addEventListener('hashchange', scheduleCheck);

  // Initial check
  check();

  return () => {
    observer.disconnect();
    document.removeEventListener('click', scheduleCheck, true);
    document.removeEventListener('keyup', scheduleCheck, true);
    window.removeEventListener('popstate', scheduleCheck);
    window.removeEventListener('hashchange', scheduleCheck);
    if (timer !== undefined) window.clearTimeout(timer);
  };
}
