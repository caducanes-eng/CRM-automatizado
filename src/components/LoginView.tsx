import React, { useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const JORNADA = ['Captação', 'Negociação', 'Consulta', 'Procedimento', 'Retorno'];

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
    <div id="tela-login-crm" className="min-h-screen grid lg:grid-cols-2 bg-white text-[#2A1D14]">
      <aside className="hidden lg:flex flex-col justify-center gap-10 bg-[#3B2617] text-[#F6EFE8] p-16">
        <h2 className="text-4xl leading-tight max-w-sm">Cada paciente no passo certo.</h2>
        <ol className="space-y-2">
          {JORNADA.map((etapa, i) => (
            <li key={etapa} style={{ width: `${100 - i * 13}%` }} className="rounded-md bg-white/10 px-4 py-3 text-sm font-medium">
              {etapa}
            </li>
          ))}
        </ol>
      </aside>

      <main className="flex items-center justify-center p-6">
        <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5">
          <div className="space-y-2">
            <h1 className="text-3xl">Entrar no OXY.crm</h1>
            <p className="text-sm text-[#6B5D52]">Use o e-mail e a senha que o gestor da clínica liberou.</p>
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
              className="w-full h-12 px-3.5 text-base rounded-lg border border-[#D9D6D0] bg-white focus:border-[#5C3A22] font-normal" />
          </label>

          <div className="space-y-1.5">
            <label htmlFor="input-senha" className="block text-sm font-semibold">Senha</label>
            <div className="relative">
              <input id="input-senha" type={mostrarSenha ? 'text' : 'password'} required autoComplete="current-password" value={senhaInput}
                onChange={(e) => { setSenhaInput(e.target.value); if (erroAuth) limparErro(); }}
                className="w-full h-12 px-3.5 text-base rounded-lg border border-[#D9D6D0] bg-white focus:border-[#5C3A22] pr-12" />
              <button type="button" onClick={() => setMostrarSenha(!mostrarSenha)} aria-label={mostrarSenha ? 'Ocultar senha' : 'Ver senha'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-[#6B5D52] cursor-pointer">
                {mostrarSenha ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button id="btn-submeter-login" type="submit" disabled={isLoading || !loginInput.trim() || !senhaInput}
            className="w-full h-12 rounded-lg bg-[#5C3A22] hover:bg-[#472C19] text-white font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
            {isLoading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </main>
    </div>
  );
};
