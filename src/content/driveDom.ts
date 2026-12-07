import type { SelectorHealth } from '../shared/types';

interface SelectorStrategy {
  name: string;
  findSelectedIds: (doc: Document) => string[];
  findAnyItemCount: (doc: Document) => number;
}

const STRATEGIES: SelectorStrategy[] = [
  {
    name: 'data-id + aria-selected',
    findSelectedIds: (doc) => {
      const nodes = doc.querySelectorAll('[data-id][aria-selected="true"]');
      return extractValidIds(nodes, 'data-id');
    },
    findAnyItemCount: (doc) => doc.querySelectorAll('[data-id]').length,
  },
  {
    name: 'role=row/option + aria-selected + data-id',
    findSelectedIds: (doc) => {
      const selected = doc.querySelectorAll(
        '[role="row"][aria-selected="true"], [role="option"][aria-selected="true"], [role="gridcell"][aria-selected="true"]'
      );
      const ids: string[] = [];
      for (const el of selected) {
        const idEl = el.closest('[data-id]') ?? el.querySelector('[data-id]');
        const id = idEl?.getAttribute('data-id');
        if (isLikelyDriveId(id) && !ids.includes(id)) {
          ids.push(id);
        }
      }
      return ids;
    },
    findAnyItemCount: (doc) =>
      doc.querySelectorAll('[role="row"][data-id], [role="option"][data-id]').length,
  },
  {
    name: 'data-target-id fallback',
    findSelectedIds: (doc) => {
      const nodes = doc.querySelectorAll('[data-target-id][aria-selected="true"]');
      return extractValidIds(nodes, 'data-target-id');
    },
    findAnyItemCount: (doc) => doc.querySelectorAll('[data-target-id]').length,
  },
];

export function isLikelyDriveId(value: string | null | undefined): value is string {
  if (!value) return false;
  // Drive IDs are typically 10-64 chars of [a-zA-Z0-9_-] or 'root'
  return value === 'root' || /^[a-zA-Z0-9_-]{10,80}$/.test(value);
}

function extractValidIds(nodes: NodeListOf<Element>, attr: string): string[] {
  const ids: string[] = [];
  for (const el of nodes) {
    const id = el.getAttribute(attr);
    if (isLikelyDriveId(id) && !ids.includes(id)) {
      ids.push(id);
    }
  }
  return ids;
}

export function getSelectedDriveIds(doc: Document = document): string[] {
  for (const strategy of STRATEGIES) {
    const ids = strategy.findSelectedIds(doc);
    if (ids.length > 0) return ids;
  }
  return [];
}

export function extractFolderIdFromUrl(href: string): string | null {
  try {
    const url = new URL(href);
    // /drive/folders/<ID> or /drive/u/0/folders/<ID>
    const folderMatch = url.pathname.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch?.[1] && isLikelyDriveId(folderMatch[1])) {
      return folderMatch[1];
    }
    // /drive/my-drive or /drive/u/0/my-drive
    if (/\/my-drive\/?$/.test(url.pathname)) {
      return 'root';
    }
    // /file/d/<ID>/view
    const fileMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch?.[1] && isLikelyDriveId(fileMatch[1])) {
      return fileMatch[1];
    }
    // ?id=<ID>
    const idParam = url.searchParams.get('id');
    if (isLikelyDriveId(idParam)) {
      return idParam;
    }
  } catch {
    // Invalid URL
  }
  return null;
}

export function runSelectorSelfTest(doc: Document = document): SelectorHealth {
  for (const strategy of STRATEGIES) {
    const count = strategy.findAnyItemCount(doc);
    if (count > 0) {
      return { ok: true, strategy: strategy.name, matchedCount: count };
    }
  }
  return { ok: false, strategy: 'none', matchedCount: 0 };
}
