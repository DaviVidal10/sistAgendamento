'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { Usuario } from '@/types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              error?: string;
            }) => void;
            error_callback?: () => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

interface GoogleLoginButtonProps {
  tenantSlug?: string;
  textoBotao?: 'continue_with' | 'signin_with' | 'signup_with';
  onSucesso: (usuario: Usuario) => void;
  onErro: (mensagem: string) => void;
}

const GOOGLE_CLIENT_ID = (
  process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
).trim();

export function GoogleLoginButton({
  tenantSlug,
  textoBotao = 'continue_with',
  onSucesso,
  onErro,
}: GoogleLoginButtonProps) {
  const [scriptPronto, setScriptPronto] = useState(false);
  const [autenticando, setAutenticando] = useState(false);

  const onSucessoRef = useRef(onSucesso);
  onSucessoRef.current = onSucesso;
  const onErroRef = useRef(onErro);
  onErroRef.current = onErro;
  const tenantSlugRef = useRef(tenantSlug);
  tenantSlugRef.current = tenantSlug;

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;

    if (window.google?.accounts?.oauth2) {
      setScriptPronto(true);
      return;
    }

    const scriptExistente = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    const onLoad = () => setScriptPronto(true);

    if (scriptExistente) {
      scriptExistente.addEventListener('load', onLoad);
      return () => scriptExistente.removeEventListener('load', onLoad);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = onLoad;
    document.head.appendChild(script);
  }, []);

  if (!GOOGLE_CLIENT_ID) {
    return null;
  }

  function handleClickGoogle() {
    if (!window.google?.accounts?.oauth2) {
      onErroRef.current(
        'Carregando autenticação do Google. Tente novamente em 1 segundo.'
      );
      return;
    }

    setAutenticando(true);
    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      callback: async (response) => {
        if (response.error || !response.access_token) {
          setAutenticando(false);
          if (response.error && response.error !== 'access_denied') {
            onErroRef.current('Não foi possível autenticar com o Google.');
          }
          return;
        }

        try {
          const dados = await api<{ token: string; usuario: Usuario }>(
            '/auth/google',
            {
              method: 'POST',
              body: JSON.stringify({
                access_token: response.access_token,
                ...(tenantSlugRef.current
                  ? { tenant_slug: tenantSlugRef.current }
                  : {}),
              }),
            }
          );
          localStorage.setItem('token', dados.token);
          localStorage.setItem('usuario', JSON.stringify(dados.usuario));
          onSucessoRef.current(dados.usuario);
        } catch (err) {
          onErroRef.current(
            err instanceof Error
              ? err.message
              : 'Erro ao autenticar com o Google.'
          );
        } finally {
          setAutenticando(false);
        }
      },
      error_callback: () => {
        setAutenticando(false);
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  }

  const label =
    textoBotao === 'signup_with'
      ? 'Cadastrar com o Google'
      : 'Continuar com o Google';

  return (
    <div className="google-login-wrap">
      <button
        type="button"
        className="btn-google-custom"
        disabled={autenticando || !scriptPronto}
        onClick={handleClickGoogle}
      >
        <span className="btn-google-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
          </svg>
        </span>
        <span className="btn-google-text">
          {autenticando ? 'Conectando com o Google...' : label}
        </span>
      </button>

      <div className="auth-divider" aria-hidden="true">
        <span>ou continue com e-mail</span>
      </div>
    </div>
  );
}
