const API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export async function api<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (
    response.status === 401 &&
    token &&
    !endpoint.startsWith('/auth/') &&
    typeof window !== 'undefined'
  ) {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    window.dispatchEvent(
      new CustomEvent('sessao-expirada', {
        detail: 'Sua sessão expirou. Faça login novamente.',
      })
    );
  }

  if (!response.ok) {
    throw new Error(
      data.message || data.erro || 'Erro na requisição com o servidor.'
    );
  }

  return data as T;
}