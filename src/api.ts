let currentToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  currentToken = token;
}

export function getAuthToken(): string | null {
  return currentToken;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (currentToken) {
    headers.set('Authorization', `Bearer ${currentToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as {error?: string};
      if (data?.error) message = data.error;
    } catch {
      // Keep default status message
    }
    if (
      res.status === 401 &&
      currentToken &&
      !path.startsWith('/api/auth/login') &&
      !path.startsWith('/api/auth/setup')
    ) {
      unauthorizedHandler?.();
    }
    throw new ApiError(message, res.status);
  }

  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function downloadProtectedFile(fileId: string, filename: string): Promise<void> {
  const headers = new Headers();
  if (currentToken) {
    headers.set('Authorization', `Bearer ${currentToken}`);
  }
  const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/download`, {headers});
  if (!res.ok) {
    let message = 'Unable to download file';
    try {
      const data = (await res.json()) as {error?: string};
      if (data?.error) message = data.error;
    } catch {
      // Ignore parse errors
    }
    throw new ApiError(message, res.status);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
