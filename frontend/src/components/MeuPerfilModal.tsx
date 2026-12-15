'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { api } from '@/lib/api';
import type { Usuario } from '@/types';

interface MeuPerfilModalProps {
  aberto: boolean;
  usuario: Usuario;
  onFechar: () => void;
  onPerfilAtualizado: (usuarioAtualizado: Usuario) => void;
}

export function MeuPerfilModal({
  aberto,
  usuario,
  onFechar,
  onPerfilAtualizado,
}: MeuPerfilModalProps) {
  const [nome, setNome] = useState(usuario.nome || '');
  const [email, setEmail] = useState(usuario.email || '');
  const [telefone, setTelefone] = useState(usuario.telefone || '');
  const [alterarSenha, setAlterarSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [mostrarSenhaAtual, setMostrarSenhaAtual] = useState(false);
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [toast, setToast] = useState<{ texto: string; tipo: 'ok' | 'erro' } | null>(null);
  const usuarioRef = useRef(usuario);
  usuarioRef.current = usuario;

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!aberto) return;

    const u = usuarioRef.current;
    setNome(u.nome || '');
    setEmail(u.email || '');
    setTelefone(u.telefone || '');
    setAlterarSenha(false);
    setSenhaAtual('');
    setNovaSenha('');
    setMostrarSenhaAtual(false);
    setMostrarNovaSenha(false);
    setErro('');
    setSucesso('');
    setToast(null);

    let ativo = true;
    setCarregando(true);
    api<{ usuario: Usuario }>('/auth/me')
      .then((res) => {
        if (!ativo || !res?.usuario) return;
        setNome(res.usuario.nome || '');
        setEmail(res.usuario.email || '');
        setTelefone(res.usuario.telefone || '');
      })
      .catch(() => {
        // Mantém os dados em memória caso a consulta complementar falhe
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !salvando) {
        onFechar();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [aberto, salvando, onFechar]);

  if (!aberto) return null;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro('');
    setSucesso('');

    const nomeLimpo = nome.trim();
    const emailLimpo = email.trim().toLowerCase();

    if (!nomeLimpo || !emailLimpo) {
      setErro('Nome e e-mail são obrigatórios.');
      return;
    }

    if (alterarSenha) {
      if (!senhaAtual.trim()) {
        setErro('Informe sua senha atual para alterar a senha.');
        return;
      }
      if (novaSenha.trim().length < 6) {
        setErro('A nova senha deve ter pelo menos 6 caracteres.');
        return;
      }
    }

    const trocouSenha = alterarSenha;
    setSalvando(true);
    try {
      const res = await api<{
        message?: string;
        token?: string;
        usuario: Usuario;
      }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          nome: nomeLimpo,
          email: emailLimpo,
          telefone: telefone.trim() || null,
          ...(trocouSenha
            ? {
                senha_atual: senhaAtual.trim(),
                nova_senha: novaSenha.trim(),
              }
            : {}),
        }),
      });

      if (res.token) {
        localStorage.setItem('token', res.token);
      }
      if (res.usuario) {
        localStorage.setItem('usuario', JSON.stringify(res.usuario));
        onPerfilAtualizado(res.usuario);
      }

      const msgSucesso = trocouSenha
        ? 'Senha alterada com sucesso!'
        : res.message || 'Alterações salvas com sucesso!';

      setSucesso(msgSucesso);
      setToast({ texto: msgSucesso, tipo: 'ok' });
      setAlterarSenha(false);
      setSenhaAtual('');
      setNovaSenha('');
      setMostrarSenhaAtual(false);
      setMostrarNovaSenha(false);
    } catch (err) {
      const msgErro =
        err instanceof Error ? err.message : 'Erro ao salvar dados da conta.';
      setErro(msgErro);
      setToast({ texto: msgErro, tipo: 'erro' });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      onClick={() => !salvando && onFechar()}
      role="dialog"
      aria-modal="true"
      aria-label="Minha conta"
    >
      {toast && (
        <div
          className={`toast-flutuante ${toast.tipo === 'erro' ? 'toast-erro' : 'toast-ok'}`}
          style={{ zIndex: 1200 }}
          onClick={(e) => e.stopPropagation()}
        >
          <span>{toast.texto}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="toast-close"
            aria-label="Fechar notificação"
          >
            ✕
          </button>
        </div>
      )}

      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h3 className="section-title" style={{ marginBottom: '4px' }}>
              Minha conta
            </h3>
            <p className="section-subtitle" style={{ margin: 0 }}>
              Atualize seus dados de acesso e senha.
            </p>
          </div>
          <button
            type="button"
            className="toast-close"
            disabled={salvando}
            onClick={onFechar}
            aria-label="Fechar modal"
          >
            ✕
          </button>
        </div>

        {erro && (
          <div className="alerta-erro" role="alert">
            {erro}
          </div>
        )}
        {sucesso && (
          <div className="alerta-ok" role="status">
            {sucesso}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <label className="label-clean" htmlFor="perfil-nome">
            Nome
          </label>
          <input
            id="perfil-nome"
            name="nome"
            className="input-clean"
            type="text"
            required
            disabled={carregando || salvando}
            placeholder="Ex: Eliane Arruda"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />

          <label className="label-clean" htmlFor="perfil-email">
            E-mail de acesso
          </label>
          <input
            id="perfil-email"
            name="email"
            className="input-clean"
            type="email"
            required
            disabled={carregando || salvando}
            placeholder="nome@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <label className="label-clean" htmlFor="perfil-telefone">
            Telefone / WhatsApp (opcional)
          </label>
          <input
            id="perfil-telefone"
            name="telefone"
            className="input-clean"
            type="tel"
            disabled={carregando || salvando}
            placeholder="Ex: (81) 99999-9999"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
          />

          <div
            style={{
              marginTop: '6px',
              marginBottom: '14px',
              paddingTop: '12px',
              borderTop: '1px solid var(--borda-suave)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                marginBottom: alterarSenha ? '10px' : 0,
              }}
            >
              <span className="label-clean">Segurança</span>
              <button
                type="button"
                className="private-note-add-btn"
                disabled={carregando || salvando}
                onClick={() => {
                  setAlterarSenha((atual) => !atual);
                  setSenhaAtual('');
                  setNovaSenha('');
                  setErro('');
                }}
              >
                {alterarSenha ? 'Cancelar troca de senha' : 'Alterar minha senha'}
              </button>
            </div>

            {alterarSenha && (
              <>
                <label className="label-clean" htmlFor="perfil-senha-atual">
                  Senha atual
                </label>
                <div className="password-input-wrap">
                  <input
                    id="perfil-senha-atual"
                    name="senhaAtual"
                    className="input-clean password-input"
                    type={mostrarSenhaAtual ? 'text' : 'password'}
                    required
                    disabled={salvando}
                    autoComplete="current-password"
                    placeholder="Digite sua senha atual"
                    value={senhaAtual}
                    onChange={(e) => setSenhaAtual(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    disabled={salvando}
                    onClick={() => setMostrarSenhaAtual((v) => !v)}
                    aria-label={
                      mostrarSenhaAtual ? 'Ocultar senha atual' : 'Ver senha atual'
                    }
                  >
                    {mostrarSenhaAtual ? (
                      <VisibilityOffOutlinedIcon fontSize="small" />
                    ) : (
                      <VisibilityOutlinedIcon fontSize="small" />
                    )}
                  </button>
                </div>

                <label className="label-clean" htmlFor="perfil-nova-senha">
                  Nova senha (mín. 6 caracteres)
                </label>
                <div className="password-input-wrap">
                  <input
                    id="perfil-nova-senha"
                    name="novaSenha"
                    className="input-clean password-input"
                    type={mostrarNovaSenha ? 'text' : 'password'}
                    required
                    minLength={6}
                    disabled={salvando}
                    autoComplete="new-password"
                    placeholder="Digite a nova senha"
                    value={novaSenha}
                    onChange={(e) => setNovaSenha(e.target.value)}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    disabled={salvando}
                    onClick={() => setMostrarNovaSenha((v) => !v)}
                    aria-label={
                      mostrarNovaSenha ? 'Ocultar nova senha' : 'Ver nova senha'
                    }
                  >
                    {mostrarNovaSenha ? (
                      <VisibilityOffOutlinedIcon fontSize="small" />
                    ) : (
                      <VisibilityOutlinedIcon fontSize="small" />
                    )}
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="modal-actions-row">
            <button
              type="button"
              className="btn-neutro"
              disabled={salvando}
              onClick={onFechar}
            >
              Fechar
            </button>
            <button
              type="submit"
              className="btn-royal"
              style={{ flex: 1 }}
              disabled={carregando || salvando}
            >
              {salvando
                ? alterarSenha
                  ? 'Alterando senha...'
                  : 'Salvando...'
                : 'Salvar alterações'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
