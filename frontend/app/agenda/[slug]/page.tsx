import { AppMain } from '@/components/AppMain';

export default async function AgendaEspacoPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <AppMain tenantSlugInicial={slug} />;
}
