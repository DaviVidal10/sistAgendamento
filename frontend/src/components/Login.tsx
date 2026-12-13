'use client';

import { FormEvent, useState } from 'react';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { api } from '@/lib/api';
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
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro('');
    setAviso('');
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
    setErro('');
    setAviso('');
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>
          <div>
            <h1>{espacoPublico?.nome || 'sistAgendamento'}</h1>
            <span>
              {espacoPublico
                ? espacoPublico.tipo === 'clinica'
                  ? 'Agenda da Clínica'
                  : 'Agenda Profissional'
                : 'Gestão de Atendimentos'}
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
                autoComplete={
                  modoCadastro ? 'new-password' : 'current-password'
                }
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Digite sua senha"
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