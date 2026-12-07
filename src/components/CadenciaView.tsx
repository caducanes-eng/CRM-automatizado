import React, { useMemo, useState } from 'react';
import { MessageCircle, Search } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useEmpresa } from '../context/EmpresaContext';
import { ID_EMPRESA_PADRAO } from '../data/seedData';
import { Lead, SituacaoLead } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';
import { obterOpcoesCadenciaPorSituacao, obterProximaEtapa } from '../utils/cadencia';
import { obterIntencaoDaEtapa } from '../utils/guiaIntencoes';
import { AcoesLead, AvisoRegistro, botaoAcao, Registro } from './AcoesLead';

interface CadenciaViewProps {
  situacao: SituacaoLead;
  titulo: string;
  subtitulo: string;
}

type Filtro = 'todos' | 'atrasados' | 'hoje' | 'proximos';
const FILTROS: [Filtro, string][] = [['todos', 'Todos'], ['atrasados', 'Atrasados'], ['hoje', 'Para hoje'], ['proximos', 'Próximos']];
const POR_PAGINA = 30;
const suave = 'text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]';
const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** Lista de uma etapa da jornada, no mesmo padrão da tela Hoje */
export const CadenciaView: React.FC<CadenciaViewProps> = ({ situacao, subtitulo }) => {
  const { leads, abrirFichaLead, obterFichaPorLead, definirEtapaPorSituacao } = useCrm();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(POR_PAGINA);
  const [aberto, setAberto] = useState<string | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const { empresaAtiva, empresaAtivaId } = useEmpresa();
  const hoje = paraIso(new Date());

  // Os roteiros foram escritos para a clínica da Dra. Agda; nas demais, o nome é trocado
  const adaptar = (texto: string) => empresaAtivaId === ID_EMPRESA_PADRAO ? texto : texto
    .replace(/à clínica da Dra\. Agda/g, `à ${empresaAtiva?.nome || 'nossa clínica'}`)
    .replace(/Dra\. Agda/g, 'nossa especialista');
  const mensagem = (texto: string, lead: Lead) => adaptar(texto)
    .replace(/\[Nome\]/g, lead.nome.trim().split(/\s+/)[0])
    .replace(/\[Procedimento\]/g, lead.interesse || '[Procedimento]');
  const etapas = obterOpcoesCadenciaPorSituacao(situacao);

  const itens = useMemo(() => leads
    .filter((l) => l.situacao === situacao && !l.deleted_at && !l.arquivadoEm && l.statusVenda !== 'Perdido')
    .map((lead) => {
      const quando = dataDaProximaAcao(lead);
      const grupo: Filtro = quando < hoje ? 'atrasados' : quando === hoje ? 'hoje' : 'proximos';
      return { lead, quando, grupo };
    })
    .sort((a, b) => a.quando.localeCompare(b.quando)), [leads, situacao, hoje]);

  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = itens.filter(({ lead, grupo }) => (termo
    ? semAcento(lead.nome).includes(termo) || (digitos.length >= 4 && soDigitos(obterFichaPorLead(lead.id)?.telefone || '').includes(digitos))
    : filtro === 'todos' || grupo === filtro));

  const copiar = async (lead: Lead, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(lead.id);
    } catch {
      setRegistro({ mensagem: 'Não foi possível copiar. Selecione o texto e copie.' });
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <p className={`text-sm ${suave}`}>{subtitulo}</p>

      <label className="relative block">
        <span className="sr-only">Buscar por nome ou telefone</span>
        <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${suave}`} />
        <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(POR_PAGINA); }}
          placeholder="Buscar por nome ou telefone"
          className="w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white pl-9 pr-3 text-base" />
      </label>

      {!termo && (
        <div role="group" aria-label="Filtrar por prazo" className="flex flex-wrap gap-2">
          {FILTROS.map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={filtro === id} onClick={() => { setFiltro(id); setLimite(POR_PAGINA); }}
              className={`${botaoAcao} ${filtro === id ? '!bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white' : ''}`}>
              {nome} ({id === 'todos' ? itens.length : itens.filter((i) => i.grupo === id).length})
            </button>
          ))}
        </div>
      )}

      <AvisoRegistro registro={registro} onFeito={setRegistro} />

      {visiveis.length === 0 && <p className={`text-sm ${suave}`}>{termo ? 'Nenhum lead desta etapa com esse nome ou telefone.' : 'Nenhum lead aqui.'}</p>}

      <ul className="space-y-2">
        {visiveis.slice(0, limite).map(({ lead, quando, grupo }) => {
          const telefone = soDigitos(obterFichaPorLead(lead.id)?.telefone || '');
          const etapa = obterProximaEtapa(situacao, lead.etapaPorSituacao?.[situacao]);
          const verRoteiro = aberto === lead.id;
          const roteiro = verRoteiro ? obterIntencaoDaEtapa(situacao, etapa) : null;
          return (
            <li key={lead.id} className="bg-white border border-[var(--cor-borda)] rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button type="button" onClick={() => abrirFichaLead(lead.id)} className="text-left min-w-0 cursor-pointer">
                  <span className="block font-semibold truncate">{lead.nome}</span>
                  <span className={`text-sm ${suave}`}>
                    <span className={grupo === 'atrasados' ? 'text-rose-700 font-semibold' : ''}>{grupo === 'hoje' ? 'hoje' : dataBr(quando)}</span>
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
                    <button type="button" onClick={() => abrirFichaLead(lead.id)} className={botaoAcao}>Incluir telefone</button>
                  )}
                  <AcoesLead lead={lead} onRegistro={setRegistro} />
                </div>
              </div>

              <button type="button" aria-expanded={verRoteiro} onClick={() => { setAberto(verRoteiro ? null : lead.id); setCopiado(null); }}
                className={`text-sm underline underline-offset-4 cursor-pointer ${suave}`}>
                {etapa || 'Roteiro'} · {verRoteiro ? 'fechar roteiro' : 'ver roteiro'}
              </button>

              {roteiro && (
                <div className="rounded-lg bg-[var(--cor-fundo-destaque)] p-3 space-y-3 text-sm">
                  <p><strong>Objetivo:</strong> {adaptar(roteiro.finalidade)}</p>
                  <p><strong>Tom:</strong> {roteiro.dicaTom}</p>
                  {roteiro.exemploPratico && <p className="whitespace-pre-line rounded-lg bg-white p-3">{mensagem(roteiro.exemploPratico, lead)}</p>}
                  <div className="flex flex-wrap items-end gap-2">
                    {roteiro.exemploPratico && (
                      <button type="button" className={botaoAcao} onClick={() => copiar(lead, mensagem(roteiro.exemploPratico!, lead))}>
                        {copiado === lead.id ? 'Mensagem copiada' : 'Copiar mensagem'}
                      </button>
                    )}
                    {etapas.length > 0 && (
                      <label className="font-semibold space-y-1">
                        <span className="block">Próximo contato da sequência</span>
                        <select value={etapa} onChange={(e) => definirEtapaPorSituacao(lead.id, situacao, e.target.value)} className={`${botaoAcao} font-normal`}>
                          {!etapas.includes(etapa) && <option value={etapa}>{etapa}</option>}
                          {etapas.map((o) => <option key={o}>{o}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {visiveis.length > limite && (
        <button type="button" onClick={() => setLimite(limite + POR_PAGINA)} className={botaoAcao}>Mostrar mais ({visiveis.length - limite})</button>
      )}
    </div>
  );
};
