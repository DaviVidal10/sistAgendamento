'use client';

import { FormEvent, useState } from 'react';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { BrandLogo } from '@/components/BrandLogo';
import { api } from '@/lib/api';
import type { Usuario } from '@/types';

interface TrocaSenhaObrigatoriaProps {
  usuario: Usuario;
  onSenhaAtualizada: (usuarioAtualizado: Usuario) => void;
  onSair: () => void;
}

export function TrocaSenhaObrigatoria({
  usuario,
  onSenhaAtualizada,
  onSair,
}: TrocaSenhaObrigatoriaProps) {
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [confirmarSenha, setConfirmarSenha] = useState('');
  const [mostrarAtual, setMostrarAtual] = useState(false);
  const [mostrarNova, setMostrarNova] = useState(false);
  const [mostrarConfirmar, setMostrarConfirmar] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro('');

    const atualLimpa = senhaAtual.trim();
    const novaLimpa = novaSenha.trim();
    const confirmarLimpa = confirmarSenha.trim();

    if (!atualLimpa) {
      setErro('Informe a senha temporária recebida.');
      return;
    }
    if (novaLimpa.length < 6) {
      setErro('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (novaLimpa === atualLimpa) {
      setErro('A nova senha deve ser diferente da senha temporária.');
      return;
    }
    if (novaLimpa !== confirmarLimpa) {
      setErro('A confirmação de senha não confere.');
      return;
    }

    setSalvando(true);
    try {
      const res = await api<{
        message?: string;
        token?: string;
        usuario: Usuario;
      }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          nome: usuario.nome,
          email: usuario.email,
          senha_atual: atualLimpa,
          nova_senha: novaLimpa,
        }),
      });

      if (res.token) {
        localStorage.setItem('token', res.token);
      }

      const atualizado: Usuario = {
        ...usuario,
        ...res.usuario,
        precisa_trocar_senha: false,
      };
      localStorage.setItem('usuario', JSON.stringify(atualizado));
      onSenhaAtualizada(atualizado);
    } catch (err) {
      setErro(
        err instanceof Error
          ? err.message
          : 'Não foi possível atualizar sua senha.'
      );
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <BrandLogo size={20} />
          </div>
          <div>
            <strong>{usuario.tenant_nome || 'Atendly'}</strong>
            <span>Primeiro acesso • Segurança da conta</span>
          </div>
        </div>

        <div className="auth-heading">
          <h2>Defina sua nova senha</h2>
          <p>{usuario.email}</p>
        </div>

        <div className="alerta-aviso" role="status" style={{ marginBottom: '14px' }}>
          Esta é uma senha temporária. Por segurança, defina uma nova senha pessoal para continuar.
        </div>

        {erro && (
          <div className="alerta-erro" role="alert">
            {erro}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="auth-field">
            <label className="label-clean" htmlFor="troca-senha-atual">
              Senha temporária atual
            </label>
            <div className="password-input-wrap">
              <input
                id="troca-senha-atual"
                className="input-clean password-input"
                type={mostrarAtual ? 'text' : 'password'}
                required
                disabled={salvando}
                autoComplete="current-password"
                placeholder="Digite a senha temporária"
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle-btn"
                disabled={salvando}
                onClick={() => setMostrarAtual((v) => !v)}
                aria-label={mostrarAtual ? 'Ocultar senha atual' : 'Ver senha atual'}
              >
                {mostrarAtual ? (
                  <VisibilityOffOutlinedIcon fontSize="small" />
                ) : (
                  <VisibilityOutlinedIcon fontSize="small" />
                )}
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label className="label-clean" htmlFor="troca-nova-senha">
              Nova senha pessoal (mín. 6 caracteres)
            </label>
            <div className="password-input-wrap">
              <input
                id="troca-nova-senha"
                className="input-clean password-input"
                type={mostrarNova ? 'text' : 'password'}
                required
                minLength={6}
                disabled={salvando}
                autoComplete="new-password"
                placeholder="Digite sua nova senha"
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle-btn"
                disabled={salvando}
                onClick={() => setMostrarNova((v) => !v)}
                aria-label={mostrarNova ? 'Ocultar nova senha' : 'Ver nova senha'}
              >
                {mostrarNova ? (
                  <VisibilityOffOutlinedIcon fontSize="small" />
                ) : (
                  <VisibilityOutlinedIcon fontSize="small" />
                )}
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label className="label-clean" htmlFor="troca-confirmar-senha">
              Confirmar nova senha
            </label>
            <div className="password-input-wrap">
              <input
                id="troca-confirmar-senha"
                className="input-clean password-input"
                type={mostrarConfirmar ? 'text' : 'password'}
                required
                minLength={6}
                disabled={salvando}
                autoComplete="new-password"
                placeholder="Repita sua nova senha"
                value={confirmarSenha}
                onChange={(e) => setConfirmarSenha(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle-btn"
                disabled={salvando}
                onClick={() => setMostrarConfirmar((v) => !v)}
                aria-label={
                  mostrarConfirmar
                    ? 'Ocultar confirmação de senha'
                    : 'Ver confirmação de senha'
                }
              >
                {mostrarConfirmar ? (
                  <VisibilityOffOutlinedIcon fontSize="small" />
                ) : (
                  <VisibilityOutlinedIcon fontSize="small" />
                )}
              </button>
            </div>
          </div>

          <button
            className="btn-royal auth-submit"
            type="submit"
            disabled={salvando}
          >
            {salvando ? 'Salvando nova senha...' : 'Salvar nova senha e continuar'}
          </button>
        </form>

        <div className="auth-footer">
          <button
            type="button"
            className="auth-toggle-btn"
            disabled={salvando}
            onClick={onSair}
          >
            Sair desta conta
          </button>
        </div>
      </div>
    </div>
  );
}
