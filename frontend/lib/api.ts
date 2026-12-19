const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL;
const API_URL = (configuredApiUrl ?? 'http://localhost:3000').replace(/\/$/, '');

export type AccountUser = {
  id: string;
  email: string;
  name: string;
  countryCode: string;
};

export async function apiRequest<T>(
  path: string,
  options: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<T> {
  if (process.env.NODE_ENV === 'production' && !configuredApiUrl) {
    throw new Error('EXPO_PUBLIC_API_URL is required for production builds.');
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new Error(`Cannot reach the server at ${API_URL}. Check your connection and try again.`);
  }

  if (response.status === 204) return undefined as T;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof payload.error === 'string' ? payload.error : `Request failed (${response.status}).`);
  }
  return payload as T;
}

export const accountApi = {
  register: (email: string, password: string, countryCode: string, name?: string) =>
    apiRequest<{ token: string; user: AccountUser }>('/api/auth/register', {
      method: 'POST',
      body: { email, password, countryCode, name },
    }),
  login: (email: string, password: string) =>
    apiRequest<{ token: string; user: AccountUser }>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  googleLogin: (idToken: string) =>
    apiRequest<{ token: string; user: AccountUser }>('/api/auth/google', {
      method: 'POST',
      body: { idToken },
    }),
  logout: (token: string) =>
    apiRequest<void>('/api/auth/logout', { method: 'POST', token }),
  updateProfile: (token: string, name: string, countryCode: string) =>
    apiRequest<{ user: AccountUser }>('/api/me', { method: 'PATCH', token, body: { name, countryCode } }),
  getData: (token: string) =>
    apiRequest<{ data: Record<string, unknown>; version: number }>('/api/me/data', { token }),
  putData: (token: string, data: Record<string, unknown>, version?: number) =>
    apiRequest<{ data: Record<string, unknown>; version: number }>('/api/me/data', { method: 'PUT', token, body: { data, version } }),
  requestPasswordReset: (email: string) =>
    apiRequest<{ message: string }>('/api/auth/password-reset/request', { method: 'POST', body: { email } }),
  confirmPasswordReset: (token: string, password: string) =>
    apiRequest<{ message: string }>('/api/auth/password-reset/confirm', { method: 'POST', body: { token, password } }),
};
