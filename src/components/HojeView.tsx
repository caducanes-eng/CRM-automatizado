import React, { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { semAcento, soDigitos } from '../utils/busca';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { SectionId, SituacaoLead, TODAS_SITUACOES } from '../types';
import { dataDaProximaAcao, paraIso, somarDias } from '../utils/jornada';
import { AcoesLead, AvisoRegistro, botaoAcao, Registro } from './AcoesLead';

const SECAO: Record<SituacaoLead, SectionId> = {
  'Em captação': 'em_captacao', 'Em negociação': 'em_negociacao', 'Consulta agendada': 'consulta_agendada',
  'Pós consulta': 'pos_consulta', 'Procedimento agendado': 'procedimento_agendado',
  'Pós procedimento': 'pos_procedimento', 'Reativação': 'reativacao', 'Nutrição': 'nutricao',
};

type Fila = 'dia' | 'parados' | 'proximos' | 'arquivados';
const FILAS: [Fila, string][] = [['dia', 'Para hoje'], ['parados', 'Parados há mais de 30 dias'], ['proximos', 'Próximos'], ['arquivados', 'Arquivados']];
const POR_PAGINA = 30;
const dataBr = (iso: string) => iso.split('-').reverse().join('/');

export const HojeView: React.FC = () => {
  const { leads, abrirFichaLead, obterFichaPorLead } = useCrm();
  const { podeAcessarSecao } = useAuth();
  const [fila, setFila] = useState<Fila>('dia');
  const [etapa, setEtapa] = useState<SituacaoLead | null>(null);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [busca, setBusca] = useState('');
  const hoje = paraIso(new Date());

  const itens = useMemo(() => {
    const corte = somarDias(hoje, -30);
    return leads
      .filter((l) => !l.deleted_at && podeAcessarSecao(SECAO[l.situacao]))
      .map((lead) => {
        const quando = dataDaProximaAcao(lead);
        const f: Fila | 'perdidos' = lead.statusVenda === 'Perdido' ? 'perdidos' : lead.arquivadoEm ? 'arquivados' : quando > hoje ? 'proximos' : quando < corte ? 'parados' : 'dia';
        return { lead, quando, fila: f };
      })
      .sort((a, b) => a.quando.localeCompare(b.quando));
  }, [leads, podeAcessarSecao, hoje]);

  const daFila = itens.filter((i) => i.fila === fila);
  // A busca procura em todas as filas e etapas, inclusive perdidos
  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = termo
    ? itens.filter((i) => semAcento(i.lead.nome).includes(termo) ||
        (digitos.length >= 4 && soDigitos(obterFichaPorLead(i.lead.id)?.telefone || '').includes(digitos)))
    : daFila.filter((i) => !etapa || i.lead.situacao === etapa);

  const botao = botaoAcao;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <label className="relative block">
        <span className="sr-only">Buscar por nome ou telefone</span>
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]" />
        <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(POR_PAGINA); }}
          placeholder="Buscar por nome ou telefone"
          className="w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white pl-9 pr-3 text-base" />
      </label>

      {!termo && (<>
      <div role="group" aria-label="Filas" className="flex flex-wrap gap-2">
        {FILAS.map(([id, nome]) => (
          <button key={id} type="button" aria-pressed={fila === id} onClick={() => { setFila(id); setLimite(POR_PAGINA); }}
            className={`${botao} ${fila === id ? '!bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white' : ''}`}>
            {nome} ({itens.filter((i) => i.fila === id).length})
          </button>
        ))}
      </div>

      <div role="group" aria-label="Etapas" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {TODAS_SITUACOES.map((s) => (
          <button key={s} type="button" aria-pressed={etapa === s} onClick={() => { setEtapa(etapa === s ? null : s); setLimite(POR_PAGINA); }}
            className={`text-left rounded-lg px-3 py-2 cursor-pointer border ${etapa === s ? 'border-[var(--cor-primaria)] bg-white' : 'border-transparent bg-[var(--cor-fundo-destaque)]'}`}>
            <span className="block text-xl font-semibold">{daFila.filter((i) => i.lead.situacao === s).length}</span>
            <span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{s}</span>
          </button>
        ))}
      </div>

      </>)}

      <AvisoRegistro registro={registro} onFeito={setRegistro} />

      {visiveis.length === 0 && <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{termo ? 'Nenhum lead encontrado com esse nome ou telefone.' : 'Nenhum lead nesta fila.'}</p>}

      <ul className="space-y-2">
        {visiveis.slice(0, limite).map(({ lead, quando }) => {
          const telefone = (obterFichaPorLead(lead.id)?.telefone || '').replace(/\D/g, '');
          const perdido = lead.statusVenda === 'Perdido';
          return (
            <li key={lead.id} className="bg-white border border-[var(--cor-borda)] rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => abrirFichaLead(lead.id)} className="text-left min-w-0 cursor-pointer">
                  <span className="block font-semibold truncate">{lead.nome}</span>
                  <span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">
                    {lead.situacao} · <span className={quando < hoje && !lead.arquivadoEm && !perdido ? 'text-rose-700 font-semibold' : ''}>
                      {perdido ? 'perdido' : lead.arquivadoEm ? 'arquivado' : quando === hoje ? 'hoje' : dataBr(quando)}
                    </span>
                    {lead.interesse ? ` · ${lead.interesse}` : ''}
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {telefone.length >= 10 ? (
                    <a href={`https://wa.me/${telefone.length <= 11 ? '55' : ''}${telefone}`} target="_blank" rel="noreferrer"
                      className="min-h-10 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cor-primaria)] text-white text-sm font-semibold">
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </a>
                  ) : (
                    <button type="button" onClick={() => abrirFichaLead(lead.id)} className={botao}>Incluir telefone</button>
                  )}
                  <AcoesLead lead={lead} onRegistro={setRegistro} />
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {visiveis.length > limite && (
        <button type="button" onClick={() => setLimite(limite + POR_PAGINA)} className={botao}>Mostrar mais ({visiveis.length - limite})</button>
      )}
    </div>
  );
};
