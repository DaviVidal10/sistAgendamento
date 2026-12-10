import { ConfirmacaoPublica } from '@/components/ConfirmacaoPublica';

export default async function ConfirmarPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <ConfirmacaoPublica token={token} />;
}