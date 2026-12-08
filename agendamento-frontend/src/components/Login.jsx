import { useState } from 'react';
import { api } from '../services/api';

export function Login({ onLoginSucesso, avisoInicial = '' }) {
  const [modoCadastro, setModoCadastro] = useState(false);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setErro('');
    setAviso('');
    setCarregando(true);

    try {
      if (modoCadastro) {
        await api('/auth/cadastro', {
          method: 'POST',
          body: JSON.stringify({ nome, email, senha }),
        });
        setAviso('Conta de paciente criada! Faça login abaixo.');
        setModoCadastro(false);
        setSenha('');
      } else {
        const dados = await api('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, senha }),
        });
        localStorage.setItem('token', dados.token);
        localStorage.setItem('usuario', JSON.stringify(dados.usuario));
        onLoginSucesso(dados.usuario);
      }
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  function alternarModo() {
    setModoCadastro((atual) => !atual);
    setErro('');
    setAviso('');
  }

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="shell-logo-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
          </div>
          <div>
            <h1>sistAgendamento</h1>
            <span>Painel Clínico</span>
          </div>
        </div>

        <div className="auth-heading">
          <h2>{modoCadastro ? 'Criar conta de paciente' : 'Entrar na sua conta'}</h2>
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
            <input
              id="auth-senha"
              className="input-clean"
              type="password"
              required
              autoComplete={modoCadastro ? 'new-password' : 'current-password'}
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              placeholder="Digite sua senha"
            />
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