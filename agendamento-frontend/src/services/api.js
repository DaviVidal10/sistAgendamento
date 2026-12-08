const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export async function api(endpoint, options = {}) {
  const token = localStorage.getItem('token');

  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json();

  if (response.status === 401 && token && !endpoint.startsWith('/auth/')) {
    localStorage.removeItem('token');
    localStorage.removeItem('usuario');
    window.dispatchEvent(
      new CustomEvent('sessao-expirada', {
        detail: 'Sua sessão expirou. Faça login novamente.',
      })
    );
  }

  if (!response.ok) {
    throw new Error(data.erro || 'Erro na requisição com o servidor.');
  }

  return data;
}