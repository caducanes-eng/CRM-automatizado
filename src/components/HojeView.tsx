import React, { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { semAcento, soDigitos } from '../utils/busca';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { Lead, MOTIVOS_PERDA_PADRAO, SectionId, SituacaoLead, TODAS_SITUACOES } from '../types';
import { aplicarResultado, dataDaProximaAcao, paraIso, pedeData, Resultado, resultadosPossiveis, ROTULOS, somarDias } from '../utils/jornada';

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
  const { leads, atualizarLead, abrirFichaLead, obterFichaPorLead } = useCrm();
  const { podeAcessarSecao } = useAuth();
  const [fila, setFila] = useState<Fila>('dia');
  const [etapa, setEtapa] = useState<SituacaoLead | null>(null);
  const [limite, setLimite] = useState(POR_PAGINA);
  const [pendente, setPendente] = useState<{ id: string; r: Resultado } | null>(null);
  const [valor, setValor] = useState('');
  const [aviso, setAviso] = useState('');
  const [salvando, setSalvando] = useState<string | null>(null);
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

  const gravar = async (lead: Lead, r: Resultado, extra = {}) => {
    setSalvando(lead.id);
    const salvo = await atualizarLead(lead.id, aplicarResultado(lead, r, hoje, extra));
    setSalvando(null);
    setPendente(null);
    setValor('');
    setAviso(salvo ? `${lead.nome}: ${ROTULOS[r].toLowerCase()} registrado.` : `Não foi possível salvar ${lead.nome}. Recarregue a página e tente de novo.`);
  };

  const escolher = (lead: Lead, r: Resultado) => {
    if (r === 'recusou' || pedeData(r, lead.situacao)) {
      setPendente({ id: lead.id, r });
      setValor('');
    } else {
      gravar(lead, r);
    }
  };

  const botao = 'min-h-10 px-3 rounded-lg border border-[#D9D6D0] text-sm font-semibold hover:border-[#5C3A22] cursor-pointer disabled:opacity-50';

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[#2A1D14]">
      <label className="relative block">
        <span className="sr-only">Buscar por nome ou telefone</span>
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B5D52]" />
        <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(POR_PAGINA); }}
          placeholder="Buscar por nome ou telefone"
          className="w-full min-h-11 rounded-lg border border-[#D9D6D0] bg-white pl-9 pr-3 text-base" />
      </label>

      {!termo && (<>
      <div role="group" aria-label="Filas" className="flex flex-wrap gap-2">
        {FILAS.map(([id, nome]) => (
          <button key={id} type="button" aria-pressed={fila === id} onClick={() => { setFila(id); setLimite(POR_PAGINA); }}
            className={`${botao} ${fila === id ? 'bg-[#5C3A22] border-[#5C3A22] text-white' : 'bg-white'}`}>
            {nome} ({itens.filter((i) => i.fila === id).length})
          </button>
        ))}
      </div>

      <div role="group" aria-label="Etapas" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {TODAS_SITUACOES.map((s) => (
          <button key={s} type="button" aria-pressed={etapa === s} onClick={() => { setEtapa(etapa === s ? null : s); setLimite(POR_PAGINA); }}
            className={`text-left rounded-lg px-3 py-2 cursor-pointer border ${etapa === s ? 'border-[#5C3A22] bg-white' : 'border-transparent bg-[#F5F0EB]'}`}>
            <span className="block text-xl font-semibold">{daFila.filter((i) => i.lead.situacao === s).length}</span>
            <span className="text-sm text-[#6B5D52]">{s}</span>
          </button>
        ))}
      </div>

      </>)}

      <p role="status" className="text-sm font-medium min-h-5">{aviso}</p>

      {visiveis.length === 0 && <p className="text-sm text-[#6B5D52]">{termo ? 'Nenhum lead encontrado com esse nome ou telefone.' : 'Nenhum lead nesta fila.'}</p>}

      <ul className="space-y-2">
        {visiveis.slice(0, limite).map(({ lead, quando }) => {
          const telefone = (obterFichaPorLead(lead.id)?.telefone || '').replace(/\D/g, '');
          const aberto = pendente?.id === lead.id ? pendente : null;
          const perdido = lead.statusVenda === 'Perdido';
          const opcoes: Resultado[] = perdido || lead.arquivadoEm ? ['reabrir'] : resultadosPossiveis(lead.situacao);
          return (
            <li key={lead.id} className="bg-white border border-[#E5DDD5] rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => abrirFichaLead(lead.id)} className="text-left min-w-0 cursor-pointer">
                  <span className="block font-semibold truncate">{lead.nome}</span>
                  <span className="text-sm text-[#6B5D52]">
                    {lead.situacao} · <span className={quando < hoje && !lead.arquivadoEm && !perdido ? 'text-rose-700 font-semibold' : ''}>
                      {perdido ? 'perdido' : lead.arquivadoEm ? 'arquivado' : quando === hoje ? 'hoje' : dataBr(quando)}
                    </span>
                    {lead.interesse ? ` · ${lead.interesse}` : ''}
                  </span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  {telefone.length >= 10 ? (
                    <a href={`https://wa.me/${telefone.length <= 11 ? '55' : ''}${telefone}`} target="_blank" rel="noreferrer"
                      className="min-h-10 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#5C3A22] text-white text-sm font-semibold">
                      <MessageCircle className="w-4 h-4" /> WhatsApp
                    </a>
                  ) : (
                    <button type="button" onClick={() => abrirFichaLead(lead.id)} className={botao}>Incluir telefone</button>
                  )}
                  {opcoes.map((r) => (
                    <button key={r} type="button" disabled={salvando === lead.id} onClick={() => escolher(lead, r)} className={botao}>
                      {r === 'contato' && (lead.situacao === 'Pós procedimento' || lead.situacao === 'Nutrição') ? 'Contato feito' : ROTULOS[r]}
                    </button>
                  ))}
                </div>
              </div>

              {aberto && (
                <form className="flex flex-wrap items-end gap-2 border-t border-[#E5DDD5] pt-3"
                  onSubmit={(e) => { e.preventDefault(); gravar(lead, aberto.r, aberto.r === 'recusou' ? { motivo: valor } : { data: valor }); }}>
                  <label className="text-sm font-semibold space-y-1">
                    <span className="block">{aberto.r === 'recusou' ? 'Motivo' : 'Data marcada'}</span>
                    {aberto.r === 'recusou' ? (
                      <select required value={valor} onChange={(e) => setValor(e.target.value)} className="min-h-10 rounded-lg border border-[#D9D6D0] px-2 font-normal">
                        <option value="">Escolha</option>
                        {MOTIVOS_PERDA_PADRAO.map((m) => <option key={m}>{m}</option>)}
                      </select>
                    ) : (
                      <input type="date" required min={hoje} value={valor} onChange={(e) => setValor(e.target.value)} className="min-h-10 rounded-lg border border-[#D9D6D0] px-2 font-normal" />
                    )}
                  </label>
                  <button type="submit" disabled={salvando === lead.id} className={`${botao} bg-[#5C3A22] text-white`}>Salvar</button>
                  <button type="button" onClick={() => setPendente(null)} className={botao}>Cancelar</button>
                </form>
              )}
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
