import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_IMAGE_SIZE_BYTES,
  moveImageItem,
  setCoverImageItem,
  validateImageFiles,
} from '../utils/imageUploadValidation.ts';

describe('validateImageFiles', () => {
  it('accepts valid JPEG, PNG, and WebP files under 5 MB', () => {
    const result = validateImageFiles([
      { name: 'a.jpg', type: 'image/jpeg', size: 1024 },
      { name: 'b.png', type: 'image/png', size: 2048 },
      { name: 'c.webp', type: 'image/webp', size: 4096 },
    ]);

    assert.equal(result.valid.length, 3);
    assert.equal(result.errors.length, 0);
  });

  it('rejects unsupported formats and oversized files', () => {
    const result = validateImageFiles([
      { name: 'doc.pdf', type: 'application/pdf', size: 1024 },
      { name: 'huge.jpg', type: 'image/jpeg', size: MAX_IMAGE_SIZE_BYTES + 1 },
    ]);

    assert.equal(result.valid.length, 0);
    assert.equal(result.errors.length, 2);
  });
});

describe('image ordering and cover selection', () => {
  it('moves an image to a new position', () => {
    assert.deepEqual(moveImageItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
    assert.deepEqual(moveImageItem(['a', 'b', 'c'], 2, 1), ['a', 'c', 'b']);
  });

  it('sets a selected image as the cover image (index 0)', () => {
    assert.deepEqual(setCoverImageItem(['a', 'b', 'c'], 2), ['c', 'a', 'b']);
    assert.deepEqual(setCoverImageItem(['a', 'b', 'c'], 0), ['a', 'b', 'c']);
  });
});
