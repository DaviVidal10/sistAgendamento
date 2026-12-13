import type { Metadata } from 'next';
import './globals.css';
import { ThemeRegistry } from '@/components/ThemeRegistry';

export const metadata: Metadata = {
  title: 'sistAgendamento | Agenda Profissional',
  description:
    'Sistema de agendamento de consultas, gestão de pacientes, serviços e financeiro para profissionais autônomos e clínicas.',
  icons: {
    icon: '/favicon.svg',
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
