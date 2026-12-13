'use client';

import * as React from 'react';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';

export type ModoTema = 'light' | 'dark';

interface TemaContextValue {
  modo: ModoTema;
  alternarTema: () => void;
  definirTema: (novoModo: ModoTema) => void;
}

const TemaContext = React.createContext<TemaContextValue>({
  modo: 'light',
  alternarTema: () => {},
  definirTema: () => {},
});

const STORAGE_KEY = 'tema-clinico';

export function useTema() {
  return React.useContext(TemaContext);
}

export function ThemeRegistry({ children }: { children: React.ReactNode }) {
  const [modo, setModo] = React.useState<ModoTema>('light');
  const [montado, setMontado] = React.useState(false);

  React.useEffect(() => {
    try {
      const salvo = localStorage.getItem(STORAGE_KEY);
      if (salvo === 'dark' || salvo === 'light') {
        setModo(salvo);
        document.documentElement.dataset.theme = salvo;
      } else {
        document.documentElement.dataset.theme = 'light';
      }
    } catch {
      document.documentElement.dataset.theme = 'light';
    } finally {
      setMontado(true);
    }
  }, []);

  React.useEffect(() => {
    if (!montado) return;
    document.documentElement.dataset.theme = modo;
    try {
      localStorage.setItem(STORAGE_KEY, modo);
    } catch {
      // ignora restrições de storage privado
    }
  }, [modo, montado]);

  const alternarTema = React.useCallback(() => {
    setModo((atual) => (atual === 'dark' ? 'light' : 'dark'));
  }, []);

  const definirTema = React.useCallback((novoModo: ModoTema) => {
    setModo(novoModo);
  }, []);

  const temaClinico = React.useMemo(
    () =>
      createTheme({
        palette: {
          mode: modo,
          primary: {
            main: modo === 'dark' ? '#4f82ff' : '#1f56ff',
            dark: modo === 'dark' ? '#3b6ef5' : '#1744d6',
          },
          success: {
            main: modo === 'dark' ? '#10b981' : '#059669',
          },
          warning: {
            main: modo === 'dark' ? '#f59e0b' : '#d97706',
          },
          error: {
            main: modo === 'dark' ? '#f87171' : '#dc2626',
          },
          background: {
            default: modo === 'dark' ? '#0b1120' : '#f6f7f9',
            paper: modo === 'dark' ? '#111827' : '#ffffff',
          },
        },
        typography: {
          fontFamily: "'Manrope', system-ui, -apple-system, sans-serif",
        },
        shape: {
          borderRadius: 12,
        },
      }),
    [modo]
  );

  const valorContexto = React.useMemo(
    () => ({ modo, alternarTema, definirTema }),
    [modo, alternarTema, definirTema]
  );

  return (
    <AppRouterCacheProvider options={{ key: 'mui' }}>
      <TemaContext.Provider value={valorContexto}>
        <ThemeProvider theme={temaClinico}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </TemaContext.Provider>
    </AppRouterCacheProvider>
  );
}
