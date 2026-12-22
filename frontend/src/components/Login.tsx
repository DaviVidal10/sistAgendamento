'use client';

import { FormEvent, useState } from 'react';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { api } from '@/lib/api';
import { BrandLogo } from '@/components/BrandLogo';
import { GoogleLoginButton } from '@/components/GoogleLoginButton';
import type { EspacoPublico, Usuario } from '@/types';

interface LoginProps {
  onLoginSucesso: (usuario: Usuario) => void;
  avisoInicial?: string;
  espacoPublico?: EspacoPublico | null;
}

export function Login({
  onLoginSucesso,
  avisoInicial = '',
  espacoPublico = null,
}: LoginProps) {
  const [modoCadastro, setModoCadastro] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [aceitouLgpd, setAceitouLgpd] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro('');
    setAviso('');
    if (modoCadastro) {
      if (senha.trim().length < 6) {
        setErro('A senha deve ter pelo menos 6 caracteres.');
        return;
      }
      if (!aceitouLgpd) {
        setErro('Confirme o aceite de privacidade (LGPD) para criar sua conta.');
        return;
      }
    }

    setCarregando(true);

    try {
      if (modoCadastro) {
        await api('/auth/cadastro', {
          method: 'POST',
          body: JSON.stringify({
            nome: nome.trim(),
            email: email.trim().toLowerCase(),
            senha: senha.trim(),
            ...(espacoPublico?.slug
              ? { tenant_slug: espacoPublico.slug }
              : {}),
          }),
        });
        setAviso('Conta de paciente criada! Faça login abaixo.');
        setModoCadastro(false);
        setSenha('');
        setMostrarSenha(false);
        setAceitouLgpd(false);
      } else {
        const dados = await api<{ token: string; usuario: Usuario }>(
          '/auth/login',
          {
            method: 'POST',
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              senha: senha.trim(),
              ...(espacoPublico?.slug
                ? { tenant_slug: espacoPublico.slug }
                : {}),
            }),
          }
        );
        localStorage.setItem('token', dados.token);
        localStorage.setItem('usuario', JSON.stringify(dados.usuario));
        onLoginSucesso(dados.usuario);
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Erro ao autenticar.');
    } finally {
      setCarregando(false);
    }
  }

  function alternarModo() {
    setModoCadastro((atual) => !atual);
    setMostrarSenha(false);
    setAceitouLgpd(false);
    setErro('');
    setAviso('');
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <BrandLogo size={20} />
          </div>
          <div>
            <h1>{espacoPublico?.nome || 'Atendly'}</h1>
            <span>
              {espacoPublico ? 'Agendamento online' : 'Gestão de Atendimentos'}
            </span>
          </div>
        </div>

        <div className="auth-heading">
          <h2>
            {modoCadastro ? 'Criar conta de paciente' : 'Entrar na sua conta'}
          </h2>
          <p>
            {modoCadastro
              ? 'Cadastro exclusivo para pacientes agendarem consultas.'
              : 'Use seu e-mail e senha para acessar sua agenda.'}
          </p>
        </div>

        {avisoInicial && !erro && !aviso && (
          <div className="alerta-aviso" role="status">
            {avisoInicial}
          </div>
        )}
        {erro && (
          <div className="alerta-erro" role="alert">
            {erro}
          </div>
        )}
        {aviso && (
          <div className="alerta-ok" role="status">
            {aviso}
          </div>
        )}

        <GoogleLoginButton
          tenantSlug={espacoPublico?.slug}
          textoBotao={modoCadastro ? 'signup_with' : 'continue_with'}
          onSucesso={onLoginSucesso}
          onErro={(msg) => setErro(msg)}
        />

        <form onSubmit={handleSubmit} className="auth-form">
          {modoCadastro && (
            <div className="auth-field">
              <label className="label-clean" htmlFor="auth-nome">
                Nome completo
              </label>
              <input
                id="auth-nome"
                className="input-clean"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Maria Oliveira"
              />
            </div>
          )}

          <div className="auth-field">
            <label className="label-clean" htmlFor="auth-email">
              E-mail
            </label>
            <input
              id="auth-email"
              className="input-clean"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nome@exemplo.com"
            />
          </div>

          <div className="auth-field">
            <label className="label-clean" htmlFor="auth-senha">
              Senha
            </label>
            <div className="password-input-wrap">
              <input
                id="auth-senha"
                className="input-clean password-input"
                type={mostrarSenha ? 'text' : 'password'}
                required
                minLength={modoCadastro ? 6 : undefined}
                autoComplete={
                  modoCadastro ? 'new-password' : 'current-password'
                }
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder={
                  modoCadastro
                    ? 'Mínimo de 6 caracteres'
                    : 'Digite sua senha'
                }
              />
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => setMostrarSenha((atual) => !atual)}
                aria-label={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
                aria-pressed={mostrarSenha}
                title={mostrarSenha ? 'Ocultar senha' : 'Visualizar senha'}
              >
                {mostrarSenha ? (
                  <VisibilityOffOutlinedIcon fontSize="small" />
                ) : (
                  <VisibilityOutlinedIcon fontSize="small" />
                )}
              </button>
            </div>
          </div>

          {modoCadastro && (
            <label
              className="config-checkbox-row"
              htmlFor="auth-lgpd"
              style={{ marginBottom: '14px', fontSize: '0.8rem', alignItems: 'flex-start' }}
            >
              <input
                id="auth-lgpd"
                type="checkbox"
                checked={aceitouLgpd}
                onChange={(e) => setAceitouLgpd(e.target.checked)}
                required
                style={{ marginTop: '2px' }}
              />
              <span>
                Concordo com o tratamento dos meus dados cadastrais (nome, e-mail e agendamentos) exclusivamente para gestão das minhas consultas, conforme a LGPD.
              </span>
            </label>
          )}

          <button
            className="btn-royal auth-submit"
            type="submit"
            disabled={carregando}
          >
            {carregando
              ? 'Aguarde...'
              : modoCadastro
                ? 'Criar conta de paciente'
                : 'Entrar'}
          </button>
        </form>

        <div className="auth-footer">
          <span>
            {modoCadastro
              ? 'Já possui uma conta?'
              : 'É paciente e é seu primeiro acesso?'}
          </span>
          <button
            type="button"
            className="auth-toggle-btn"
            onClick={alternarModo}
          >
            {modoCadastro ? 'Voltar para o login' : 'Criar conta de paciente'}
          </button>
        </div>
      </div>
    </div>
  );
}