export const TOKEN_STORAGE_KEYS = {
  ACCESS_TOKEN: 'rewearx_access_token',
  REFRESH_TOKEN: 'rewearx_refresh_token',
} as const;

export const LEGACY_ASYNC_STORAGE_TOKEN_KEYS = [
  '@rewearx_access_token',
  '@rewearx_refresh_token',
] as const;

export interface TokenStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
}

export class ApiHttpError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly details?: unknown;
  public readonly isUnauthorized: boolean;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = 'ApiHttpError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.isUnauthorized = status === 401;
  }
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
  retryOnUnauthorized?: boolean;
  signal?: AbortSignal;
}

export type UnauthorizedHandler = (reason: string) => void | Promise<void>;

export interface CreateApiClientDeps {
  baseUrl: string;
  storage: TokenStorage;
  fetchImpl?: typeof fetch;
  onLegacyPurge?: () => Promise<void>;
}

function extractErrorDetails(json: any, status: number): { message: string; code?: string; details?: unknown } {
  let detailMsg = '';
  if (Array.isArray(json?.details) && json.details[0]?.message) {
    detailMsg = json.details[0].message;
  } else if (Array.isArray(json?.errors) && json.errors[0]?.message) {
    detailMsg = json.errors[0].message;
  } else if (typeof json?.details === 'string') {
    detailMsg = json.details;
  }

  const message =
    detailMsg ||
    json?.message ||
    json?.error ||
    `Request failed with status ${status}`;

  return {
    message,
    code: typeof json?.code === 'string' ? json.code : undefined,
    details: json?.details ?? json?.errors,
  };
}

export function createApiClient({
  baseUrl,
  storage,
  fetchImpl = fetch,
  onLegacyPurge,
}: CreateApiClientDeps) {
  const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
  let refreshPromise: Promise<string> | null = null;
  let unauthorizedHandler: UnauthorizedHandler | null = null;

  const setUnauthorizedHandler = (handler: UnauthorizedHandler | null) => {
    unauthorizedHandler = handler;
  };

  const getAccessToken = (): Promise<string | null> => {
    return storage.getItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN);
  };

  const getRefreshToken = (): Promise<string | null> => {
    return storage.getItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN);
  };

  const setTokens = async (accessToken: string, refreshToken?: string | null): Promise<void> => {
    await storage.setItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    if (refreshToken !== undefined && refreshToken !== null) {
      await storage.setItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
    }
  };

  const clearTokens = async (): Promise<void> => {
    await Promise.all([
      storage.deleteItem(TOKEN_STORAGE_KEYS.ACCESS_TOKEN),
      storage.deleteItem(TOKEN_STORAGE_KEYS.REFRESH_TOKEN),
      onLegacyPurge ? onLegacyPurge().catch(() => {}) : Promise.resolve(),
    ]);
  };

  const notifyUnauthorized = async (reason: string) => {
    if (unauthorizedHandler) {
      try {
        await unauthorizedHandler(reason);
      } catch {
        // Ignore handler errors to ensure request still rejects cleanly
      }
    }
  };

  const parseJsonSafely = async (response: Response): Promise<any> => {
    try {
      const text = await response.text();
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  };

  const executeFetch = async (
    path: string,
    options: ApiRequestOptions,
    overrideToken?: string | null
  ): Promise<{ response: Response; json: any; tokenUsed: string | null }> => {
    const url = path.startsWith('http')
      ? path
      : `${normalizedBaseUrl}${path.startsWith('/') ? '' : '/'}${path}`;

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };

    let tokenUsed: string | null = null;
    if (!options.skipAuth) {
      tokenUsed = overrideToken !== undefined ? overrideToken : await getAccessToken();
      if (tokenUsed) {
        headers['Authorization'] = `Bearer ${tokenUsed}`;
      }
    }

    let bodyToSend: BodyInit | undefined;
    if (options.body !== undefined && options.body !== null) {
      if (isFormData || typeof options.body === 'string') {
        bodyToSend = options.body as BodyInit;
      } else {
        bodyToSend = JSON.stringify(options.body);
      }
    }

    if (isFormData && typeof XMLHttpRequest !== 'undefined') {
      const xhrResult = await new Promise<{ status: number; text: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(options.method || 'GET', url, true);
        Object.entries(headers).forEach(([k, v]) => {
          if (k.toLowerCase() !== 'content-type') {
            xhr.setRequestHeader(k, v);
          }
        });
        xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText || '' });
        xhr.onerror = () => reject(new Error('Network request failed while uploading form data.'));
        xhr.ontimeout = () => reject(new Error('Upload request timed out.'));
        if (options.signal) {
          if (options.signal.aborted) {
            xhr.abort();
            reject(new Error('Aborted'));
            return;
          }
          options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
        }
        xhr.send(bodyToSend as any);
      });

      let json: any = null;
      try {
        json = xhrResult.text ? JSON.parse(xhrResult.text) : null;
      } catch {
        json = null;
      }
      const response = {
        ok: xhrResult.status >= 200 && xhrResult.status < 300,
        status: xhrResult.status,
      } as Response;
      return { response, json, tokenUsed };
    }

    const response = await fetchImpl(url, {
      method: options.method || 'GET',
      headers,
      body: bodyToSend,
      signal: options.signal,
    });

    const json = await parseJsonSafely(response);
    return { response, json, tokenUsed };
  };

  const refreshAccessToken = async (failedWithToken: string | null): Promise<string> => {
    if (refreshPromise) {
      return refreshPromise;
    }

    refreshPromise = (async () => {
      try {
        // If another concurrent request already rotated tokens after our 401 response was in flight,
        // reuse the newer access token instead of double-submitting an already-rotated refresh token.
        const currentAccess = await getAccessToken();
        if (currentAccess && failedWithToken && currentAccess !== failedWithToken) {
          return currentAccess;
        }

        const refreshToken = await getRefreshToken();
        if (!refreshToken) {
          await clearTokens();
          await notifyUnauthorized('missing_refresh_token');
          throw new ApiHttpError('Session expired. Please sign in again.', 401, 'SESSION_EXPIRED');
        }

        const { response, json } = await executeFetch(
          '/auth/refresh',
          {
            method: 'POST',
            body: { refreshToken },
            skipAuth: true,
            retryOnUnauthorized: false,
          },
          null
        );

        const payload = json?.data !== undefined ? json.data : json;
        if (!response.ok || !payload?.accessToken) {
          await clearTokens();
          await notifyUnauthorized('refresh_failed');
          const errInfo = extractErrorDetails(json, response.status || 401);
          throw new ApiHttpError(errInfo.message, response.status || 401, errInfo.code, errInfo.details);
        }

        await setTokens(payload.accessToken, payload.refreshToken ?? refreshToken);
        return payload.accessToken as string;
      } finally {
        refreshPromise = null;
      }
    })();

    return refreshPromise;
  };

  const requestRaw = async <T = any>(
    path: string,
    options: ApiRequestOptions = {},
    _isRetry = false
  ): Promise<T> => {
    const canRetryUnauthorized =
      !options.skipAuth && options.retryOnUnauthorized !== false && !_isRetry;

    const { response, json, tokenUsed } = await executeFetch(path, options);

    if (response.status === 401) {
      if (canRetryUnauthorized && tokenUsed) {
        const freshAccessToken = await refreshAccessToken(tokenUsed);
        const retryResult = await executeFetch(
          path,
          { ...options, retryOnUnauthorized: false },
          freshAccessToken
        );

        if (retryResult.response.status === 401) {
          await clearTokens();
          await notifyUnauthorized('unauthorized_after_refresh');
          const errInfo = extractErrorDetails(retryResult.json, 401);
          throw new ApiHttpError(errInfo.message, 401, errInfo.code, errInfo.details);
        }

        if (!retryResult.response.ok) {
          const errInfo = extractErrorDetails(retryResult.json, retryResult.response.status);
          throw new ApiHttpError(
            errInfo.message,
            retryResult.response.status,
            errInfo.code,
            errInfo.details
          );
        }

        return retryResult.json as T;
      }

      if (!options.skipAuth && _isRetry) {
        await clearTokens();
        await notifyUnauthorized('unauthorized_after_refresh');
      }
    }

    if (!response.ok) {
      const errInfo = extractErrorDetails(json, response.status);
      throw new ApiHttpError(errInfo.message, response.status, errInfo.code, errInfo.details);
    }

    return json as T;
  };

  const request = async <T = any>(path: string, options: ApiRequestOptions = {}): Promise<T> => {
    const json = await requestRaw<any>(path, options, false);
    if (json && typeof json === 'object' && 'data' in json && json.data !== undefined) {
      return json.data as T;
    }
    return json as T;
  };

  return {
    getAccessToken,
    getRefreshToken,
    setTokens,
    clearTokens,
    setUnauthorizedHandler,
    refreshAccessToken: () => refreshAccessToken(null),
    requestRaw,
    request,
    get: <T = any>(path: string, options: Omit<ApiRequestOptions, 'method'> = {}) =>
      request<T>(path, { ...options, method: 'GET' }),
    post: <T = any>(
      path: string,
      body?: unknown,
      options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
    ) => request<T>(path, { ...options, method: 'POST', body }),
    put: <T = any>(
      path: string,
      body?: unknown,
      options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
    ) => request<T>(path, { ...options, method: 'PUT', body }),
    patch: <T = any>(
      path: string,
      body?: unknown,
      options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
    ) => request<T>(path, { ...options, method: 'PATCH', body }),
    delete: <T = any>(path: string, options: Omit<ApiRequestOptions, 'method'> = {}) =>
      request<T>(path, { ...options, method: 'DELETE' }),
  };
}
