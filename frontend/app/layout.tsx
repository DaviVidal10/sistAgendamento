import type { Metadata, Viewport } from 'next';
import './globals.css';
import { ThemeRegistry } from '@/components/ThemeRegistry';

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1f56ff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1120' },
  ],
};

export const metadata: Metadata = {
  title: 'Atendly',
  description:
    'Atendly — agendamento de consultas, gestão de pacientes, serviços e fechamento mensal para profissionais autônomos e clínicas.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Atendly',
    statusBarStyle: 'default',
  },
  icons: {
    icon: [
      { url: '/favicon.svg?v=atendly', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: ['/favicon.svg?v=atendly'],
    apple: [
      {
        url: '/apple-touch-icon.png?v=atendly',
        sizes: '180x180',
        type: 'image/png',
      },
    ],
  },
};

const scriptTemaInicial = `
(function() {
  try {
    var tema = localStorage.getItem('tema-clinico');
    document.documentElement.dataset.theme = tema === 'dark' ? 'dark' : 'light';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: scriptTemaInicial }} />
      </head>
      <body>
        <ThemeRegistry>{children}</ThemeRegistry>
      </body>
    </html>
  );
}
