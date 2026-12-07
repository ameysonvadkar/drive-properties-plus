import { describe, expect, it } from 'vitest';
import {
  extractFolderIdFromUrl,
  getSelectedDriveIds,
  runSelectorSelfTest,
} from '../../src/content/driveDom';

describe('extractFolderIdFromUrl', () => {
  it('extracts folder ID from standard and multi-user URLs', () => {
    expect(extractFolderIdFromUrl('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQr')).toBe(
      '1AbCdEfGhIjKlMnOpQr'
    );
    expect(
      extractFolderIdFromUrl('https://drive.google.com/drive/u/1/folders/1AbCdEfGhIjKlMnOpQr?usp=sharing')
    ).toBe('1AbCdEfGhIjKlMnOpQr');
  });

  it('returns root for my-drive', () => {
    expect(extractFolderIdFromUrl('https://drive.google.com/drive/my-drive')).toBe('root');
    expect(extractFolderIdFromUrl('https://drive.google.com/drive/u/0/my-drive')).toBe('root');
  });

  it('extracts file ID from /file/d/<id>', () => {
    expect(extractFolderIdFromUrl('https://drive.google.com/file/d/1XyZ9876543210abcd/view')).toBe(
      '1XyZ9876543210abcd'
    );
  });
});

describe('getSelectedDriveIds & runSelectorSelfTest', () => {
  it('detects selected items using data-id + aria-selected', () => {
    document.body.innerHTML = `
      <div role="row" data-id="1AbCdEfGhIjKlMnOp01" aria-selected="true"></div>
      <div role="row" data-id="1AbCdEfGhIjKlMnOp02" aria-selected="false"></div>
      <div role="row" data-id="1AbCdEfGhIjKlMnOp03" aria-selected="true"></div>
    `;
    expect(getSelectedDriveIds(document)).toEqual([
      '1AbCdEfGhIjKlMnOp01',
      '1AbCdEfGhIjKlMnOp03',
    ]);
    const health = runSelectorSelfTest(document);
    expect(health.ok).toBe(true);
    expect(health.matchedCount).toBe(3);
  });

  it('reports broken selectors when no Drive items exist', () => {
    document.body.innerHTML = '<div>Empty</div>';
    expect(getSelectedDriveIds(document)).toEqual([]);
    expect(runSelectorSelfTest(document).ok).toBe(false);
  });
});
