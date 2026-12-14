import React, { useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useEmpresa } from '../context/EmpresaContext';
import { Lead } from '../types';
import { paraIso } from '../utils/jornada';
import { linkWhatsApp, montarMensagem } from '../utils/mensagens';
import { AcoesLead, botaoAcao, MoverEtapa, Registro } from './AcoesLead';

export const suave = 'text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]';
export const primario = 'min-h-10 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cor-primaria)] text-white text-sm font-semibold cursor-pointer';
const campo = 'w-full rounded-lg border border-[var(--cor-borda)] bg-white p-3 text-base';

/** Mensagem do momento do lead, editável antes de enviar */
export const MensagemLead: React.FC<{ lead: Lead; onEnviar?: () => void; extra?: React.ReactNode }> = ({ lead, onEnviar, extra }) => {
  const { obterFichaPorLead } = useCrm();
  const { empresaAtiva, config } = useEmpresa();
  const sugestao = montarMensagem(lead, empresaAtiva?.nome || config.nomeEmpresa, paraIso(new Date()));
  const [editado, setEditado] = useState<string | null>(null);
  const [aviso, setAviso] = useState('');
  const texto = editado ?? sugestao.texto;
  const telefone = (obterFichaPorLead(lead.id)?.telefone || '').replace(/\D/g, '');

  return (
    <div className="rounded-lg bg-[var(--cor-fundo-destaque)] p-3 space-y-2 text-sm">
      <p><strong>{sugestao.momento}.</strong> {sugestao.objetivo}</p>
      <label className="block">
        <span className="sr-only">Mensagem para {lead.nome}</span>
        <textarea rows={6} value={texto} onChange={(e) => setEditado(e.target.value)} className={campo} />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {telefone.length >= 10 && (
          <a href={linkWhatsApp(telefone, texto)} target="_blank" rel="noreferrer" onClick={onEnviar} className={primario}>
            <MessageCircle className="w-4 h-4" /> Abrir no WhatsApp
          </a>
        )}
        <button type="button" className={botaoAcao} onClick={async () => {
          try { await navigator.clipboard.writeText(texto); setAviso('Mensagem copiada.'); }
          catch { setAviso('Não foi possível copiar. Selecione o texto e copie.'); }
        }}>Copiar</button>
        {extra}
        <span role="status" className={suave}>{aviso}</span>
      </div>
    </div>
  );
};

interface Props {
  lead: Lead;
  detalhe: React.ReactNode;
  onRegistro: (r: Registro) => void;
  onEnviar?: () => void;
  semAcoes?: boolean;
  acoes?: React.ReactNode;
  extraMensagem?: React.ReactNode;
  children?: React.ReactNode;
}

/** Linha padrão de lead usada em todas as listas */
export const CartaoLead: React.FC<Props> = ({ lead, detalhe, onRegistro, onEnviar, semAcoes, acoes, extraMensagem, children }) => {
  const { abrirFichaLead, obterFichaPorLead } = useCrm();
  const [aberto, setAberto] = useState(false);
  const temTelefone = (obterFichaPorLead(lead.id)?.telefone || '').replace(/\D/g, '').length >= 10;

  return (
    <li data-lead-id={lead.id} className="bg-white border border-[var(--cor-borda)] rounded-xl p-3 sm:p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => abrirFichaLead(lead.id)} className="text-left min-w-0 cursor-pointer">
          <span className="block font-semibold truncate">{lead.nome}</span>
          <span className={`text-sm ${suave}`}>{detalhe}</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)} className={primario}>
            <MessageCircle className="w-4 h-4" /> {aberto ? 'Fechar mensagem' : 'Mensagem'}
          </button>
          {!temTelefone && <button type="button" onClick={() => abrirFichaLead(lead.id)} className={botaoAcao}>Incluir telefone</button>}
          {!semAcoes && <AcoesLead lead={lead} onRegistro={onRegistro} />}
          {!semAcoes && <MoverEtapa lead={lead} onRegistro={onRegistro} />}
          {acoes}
        </div>
      </div>
      {aberto && <MensagemLead lead={lead} onEnviar={onEnviar} extra={extraMensagem} />}
      {children}
    </li>
  );
};

export const CampoBusca: React.FC<{ valor: string; onMudar: (v: string) => void }> = ({ valor, onMudar }) => (
  <label className="block">
    <span className="sr-only">Buscar por nome ou telefone</span>
    <input type="search" value={valor} onChange={(e) => onMudar(e.target.value)} placeholder="Buscar por nome ou telefone"
      className="w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white px-3 text-base" />
  </label>
);

export function Filtros<T extends string>({ opcoes, ativo, onMudar }: { opcoes: [T, string, number][]; ativo: T; onMudar: (v: T) => void }) {
  return (
    <div role="group" aria-label="Filtros" className="flex flex-wrap gap-2">
      {opcoes.map(([id, nome, n]) => (
        <button key={id} type="button" aria-pressed={ativo === id} onClick={() => onMudar(id)}
          className={`${botaoAcao} ${ativo === id ? '!bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white' : ''}`}>
          {nome} ({n})
        </button>
      ))}
    </div>
  );
}
