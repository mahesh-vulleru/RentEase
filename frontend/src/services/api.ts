import type { CreatePropertyPayload, Property } from '../types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('rentease_token');
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem('rentease_token');
      localStorage.removeItem('rentease_user');
      window.dispatchEvent(new Event('rentease:unauthorized'));
    }
    const error = await response.json().catch(() => ({ message: 'Request failed' }));
    throw new Error(error.message || `HTTP ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export async function createProperty(payload: CreatePropertyPayload): Promise<{ property: Property }> {
  return apiFetch<{ property: Property }>('/properties', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function uploadPropertyImages(
  files: File[],
  onProgress?: (percent: number) => void,
  signal?: AbortSignal
): Promise<{ images: string[] }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Upload cancelled', 'AbortError'));
      return;
    }

    const token = localStorage.getItem('rentease_token');
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/uploads/images`);
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    const onAbortSignal = () => xhr.abort();
    signal?.addEventListener('abort', onAbortSignal, { once: true });

    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      };
    }

    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbortSignal);
      reject(new DOMException('Upload cancelled', 'AbortError'));
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbortSignal);
      try {
        const data = JSON.parse(xhr.responseText || '{}') as { images?: string[]; message?: string };
        if (xhr.status >= 200 && xhr.status < 300 && data.images) {
          resolve({ images: data.images });
        } else {
          reject(new Error(data.message || `HTTP ${xhr.status}`));
        }
      } catch {
        reject(new Error(`HTTP ${xhr.status}`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbortSignal);
      reject(new Error('Network error during image upload'));
    };
    xhr.send(formData);
  });
}
