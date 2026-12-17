export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMAGE_COUNT = 10;

export interface ImageFileLike {
  name: string;
  type: string;
  size: number;
}

export interface ImageValidationResult {
  valid: ImageFileLike[];
  errors: string[];
}

export function validateImageFiles(
  files: ImageFileLike[],
  existingCount = 0
): ImageValidationResult {
  const valid: ImageFileLike[] = [];
  const errors: string[] = [];

  if (existingCount + files.length > MAX_IMAGE_COUNT) {
    errors.push(`You can upload at most ${MAX_IMAGE_COUNT} images.`);
  }

  for (const file of files) {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_TYPES)[number])) {
      errors.push(`${file.name}: unsupported format. Allowed: JPEG, PNG, WebP.`);
      continue;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      errors.push(`${file.name}: exceeds 5 MB size limit.`);
      continue;
    }
    if (existingCount + valid.length < MAX_IMAGE_COUNT) {
      valid.push(file);
    }
  }

  return { valid, errors };
}

export function moveImageItem<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function setCoverImageItem<T>(items: T[], index: number): T[] {
  if (index <= 0 || index >= items.length) {
    return items;
  }
  const next = [...items];
  const [cover] = next.splice(index, 1);
  next.unshift(cover);
  return next;
}
