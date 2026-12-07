import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { LinhasFluidas } from './LinhasFluidas';
import { useAuth } from '../context/AuthContext';

export const LoginView: React.FC = () => {
  const {
    login,
    loginComEmailSenha,
    erroAuth,
    isLoading,
    limparErro,
  } = useAuth();

  const [loginInput, setLoginInput] = useState('');
  const [senhaInput, setSenhaInput] = useState('');
  const [mostrarSenha, setMostrarSenha] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginInput.trim() || !senhaInput) return;
    limparErro();

    try {
      // Tenta efetuar o login com credenciais
      const fnLogin = login || loginComEmailSenha;
      await fnLogin(loginInput.trim(), senhaInput);
    } catch (err: any) {
      console.error('Falha de autenticação no login:', err);
    }
  };

  return (
    <div id="tela-login-crm" className="relative min-h-screen overflow-hidden bg-[#651424] text-[#2B1112]">
      <LinhasFluidas cor="#FF5825" opacidade={0.5} />
      <div className="relative min-h-screen max-w-6xl mx-auto grid content-center gap-10 p-6 lg:grid-cols-[1fr_24rem] lg:items-center">
        <div className="text-white space-y-4">
          <p className="text-5xl sm:text-7xl font-extrabold tracking-tight">OXY<span className="font-light">.crm</span></p>
          <p className="text-lg sm:text-2xl font-light max-w-md">Cada paciente no passo certo.</p>
          <p className="text-sm font-medium text-[#F3E9E7]">OXY Interclinics</p>
        </div>

        <form onSubmit={handleSubmit} className="w-full rounded-2xl bg-white p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold">Entrar</h1>
            <p className="text-sm text-[#7A5F62]">Use o e-mail e a senha que o gestor da clínica liberou.</p>
          </div>

          {erroAuth && (
            <div id="alerta-erro-auth" role="alert" className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{erroAuth}</span>
            </div>
          )}

          <label htmlFor="input-login" className="block space-y-1.5 text-sm font-semibold">
            <span>E-mail</span>
            <input id="input-login" type="email" required autoComplete="username" value={loginInput}
              onChange={(e) => { setLoginInput(e.target.value); if (erroAuth) limparErro(); }}
              className="w-full h-12 px-3.5 text-base rounded-lg border border-[#E6DCD9] bg-white focus:border-[#651424] font-normal" />
          </label>

          <div className="space-y-1.5">
            <label htmlFor="input-senha" className="block text-sm font-semibold">Senha</label>
            <div className="relative">
              <input id="input-senha" type={mostrarSenha ? 'text' : 'password'} required autoComplete="current-password" value={senhaInput}
                onChange={(e) => { setSenhaInput(e.target.value); if (erroAuth) limparErro(); }}
                className="w-full h-12 px-3.5 text-base rounded-lg border border-[#E6DCD9] bg-white focus:border-[#651424] pr-12" />
              <button type="button" onClick={() => setMostrarSenha(!mostrarSenha)} aria-label={mostrarSenha ? 'Ocultar senha' : 'Ver senha'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#7A5F62] cursor-pointer">
                {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button id="btn-submeter-login" type="submit" disabled={isLoading || !loginInput.trim() || !senhaInput}
            className="w-full h-12 rounded-lg bg-[#651424] hover:bg-[#4C0F1B] text-white font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            {isLoading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
};
