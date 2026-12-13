const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
).replace(/\/+$/, '');

function ehErroDeRede(erro: unknown): boolean {
  if (!(erro instanceof Error)) return false;
  const msg = erro.message.toLowerCase();
  return (
    erro.name === 'TypeError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('load failed') ||
    msg.includes('fetch failed')
  );
}

function aguardar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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

  const metodo = (options.method || 'GET').toUpperCase();
  const caminho = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_URL}${caminho}`;
  const maxTentativas = metodo === 'GET' ? 2 : 1;

  let response: Response | null = null;
  let ultimoErroRede: unknown = null;

  for (let tentativa = 1; tentativa <= maxTentativas; tentativa++) {
    try {
      response = await fetch(url, {
        ...options,
        headers,
      });
      ultimoErroRede = null;
      break;
    } catch (erro) {
      ultimoErroRede = erro;
      if (tentativa < maxTentativas && ehErroDeRede(erro)) {
        await aguardar(1200);
        continue;
      }
      if (ehErroDeRede(erro)) {
        throw new Error(
          'Não foi possível conectar ao servidor da API. Verifique se o backend está ativo (ou aguarde alguns segundos se o servidor estiver iniciando) e tente novamente.'
        );
      }
      throw erro;
    }
  }

  if (!response) {
    throw ultimoErroRede instanceof Error
      ? ultimoErroRede
      : new Error('Falha de comunicação com o servidor.');
  }

  const data = await response.json().catch(() => ({}));

  if (
    response.status === 401 &&
    token &&
    !caminho.startsWith('/auth/') &&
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
