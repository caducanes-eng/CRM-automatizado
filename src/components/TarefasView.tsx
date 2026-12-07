import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { Lead, Tarefa } from '../types';
import { formatarDataBR } from '../utils/formatters';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';
import { semAcento } from '../utils/busca';
import { AcoesLead, AvisoRegistro, botaoAcao, Registro } from './AcoesLead';

type Quando = 'atrasados' | 'hoje' | 'proximos' | 'concluidas';
const FILTROS: [Quando, string][] = [['atrasados', 'Atrasados'], ['hoje', 'Hoje'], ['proximos', 'Próximos'], ['concluidas', 'Concluídas']];
const campo = 'block w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white px-3 text-base font-normal';
const primario = `${botaoAcao} !bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white`;

interface Item {
  id: string;
  data: string;
  hora: string;
  grupo: Quando;
  lead?: Lead;
  tarefa?: Tarefa; // sem tarefa: é um agendamento do lead
}

/** Agenda única: tarefas lançadas pela equipe e consultas ou procedimentos marcados */
export const TarefasView: React.FC = () => {
  const { tarefas, leads, criarTarefa, atualizarStatusTarefa, excluirTarefa, abrirFichaLead } = useCrm();
  const { user, usuarioLogado, isGestor } = useAuth();
  const podeExcluir = isGestor || (usuarioLogado as any)?.permissoes?.podeExcluirRegistros === true;
  const hoje = paraIso(new Date());

  const [filtro, setFiltro] = useState<Quando>('hoje');
  const [busca, setBusca] = useState('');
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [remover, setRemover] = useState<string | null>(null);
  const vazia = { titulo: '', data: hoje, hora: '', leadNome: '', descricao: '' };
  const [nova, setNova] = useState(vazia);
  const [abrirNova, setAbrirNova] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const avisar = (mensagem: string) => setRegistro({ mensagem });

  const ativos = useMemo(() => leads.filter((l) => !l.deleted_at), [leads]);
  const rotuloLead = (l: Lead) => (ativos.filter((x) => x.nome === l.nome).length > 1 ? `${l.nome} (${l.situacao}, ${formatarDataBR(l.dataEntrada)})` : l.nome);

  const itens = useMemo<Item[]>(() => {
    const porId = new Map(ativos.map((l) => [l.id, l]));
    const grupoDe = (data: string): Quando => (data < hoje ? 'atrasados' : data > hoje ? 'proximos' : 'hoje');
    const deTarefas = tarefas
      .filter((t) => !t.deleted_at && t.status !== 'cancelada')
      .map((t) => {
        const data = (t.dataAgendada || t.data_agendada || '').slice(0, 10);
        return {
          id: t.id, data, hora: t.horaAgendada || '', tarefa: t, lead: porId.get(t.leadId || t.lead_id || ''),
          grupo: t.status === 'concluida' ? ('concluidas' as const) : grupoDe(data),
        };
      });
    const agendamentos = ativos
      .filter((l) => (l.situacao === 'Consulta agendada' || l.situacao === 'Procedimento agendado') && l.statusVenda !== 'Perdido' && !l.arquivadoEm)
      .map((l) => {
        const data = dataDaProximaAcao(l);
        return { id: `ag-${l.id}`, data, hora: l.horarioAgendamento || '', lead: l, grupo: grupoDe(data) };
      });
    return [...deTarefas, ...agendamentos].sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`));
  }, [tarefas, ativos, hoje]);

  const termo = semAcento(busca);
  const visiveis = itens.filter((i) =>
    termo ? semAcento(`${i.lead?.nome || ''} ${i.tarefa?.titulo || ''}`).includes(termo) : i.grupo === filtro);

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    const lead = nova.leadNome ? ativos.find((l) => rotuloLead(l) === nova.leadNome) : undefined;
    if (nova.leadNome && !lead) return avisar('Escolha a paciente pela lista de sugestões ou deixe o campo vazio.');
    setSalvando(true);
    try {
      await criarTarefa({
        titulo: nova.titulo.trim(), descricao: nova.descricao.trim(), dataAgendada: nova.data, horaAgendada: nova.hora || undefined,
        prioridade: 'normal', leadId: lead?.id || null, usuarioResponsavelId: user?.uid || null,
      });
      setNova(vazia);
      setAbrirNova(false);
      avisar('Tarefa agendada.');
    } catch {
      avisar('A tarefa não foi salva. Confira a internet e tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  const mudarStatus = async (t: Tarefa) => {
    const concluir = t.status !== 'concluida';
    const ok = await atualizarStatusTarefa(t.id, concluir ? 'concluida' : 'pendente');
    setRegistro(!ok
      ? { mensagem: 'Não foi possível salvar a tarefa.' }
      : { mensagem: concluir ? 'Tarefa concluída.' : 'Tarefa reaberta.', desfazer: () => atualizarStatusTarefa(t.id, concluir ? 'pendente' : 'concluida') });
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-4 sm:p-6 space-y-4 text-[var(--cor-texto)]">
      <div className="flex flex-wrap gap-2">
        <label className="relative block flex-1 min-w-56">
          <span className="sr-only">Buscar por paciente ou tarefa</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]" />
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por paciente ou tarefa" className={`${campo} pl-9`} />
        </label>
        <button type="button" aria-expanded={abrirNova} onClick={() => setAbrirNova(!abrirNova)} className={primario}>
          {abrirNova ? 'Fechar' : 'Nova tarefa'}
        </button>
      </div>

      {abrirNova && (
        <form onSubmit={criar} className="bg-white border border-[var(--cor-borda)] rounded-xl p-4 grid sm:grid-cols-2 gap-4">
          <label className="text-sm font-semibold space-y-1 sm:col-span-2"><span>O que fazer</span>
            <input required autoFocus value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} className={campo} />
          </label>
          <label className="text-sm font-semibold space-y-1"><span>Data</span>
            <input required type="date" value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} className={campo} />
          </label>
          <label className="text-sm font-semibold space-y-1"><span>Horário</span>
            <input type="time" value={nova.hora} onChange={(e) => setNova({ ...nova, hora: e.target.value })} className={campo} />
          </label>
          <label className="text-sm font-semibold space-y-1"><span>Paciente (opcional)</span>
            <input list="agenda-pacientes" value={nova.leadNome} onChange={(e) => setNova({ ...nova, leadNome: e.target.value })} className={campo} />
            <datalist id="agenda-pacientes">{ativos.map((l) => <option key={l.id} value={rotuloLead(l)} />)}</datalist>
          </label>
          <label className="text-sm font-semibold space-y-1"><span>Detalhes</span>
            <input value={nova.descricao} onChange={(e) => setNova({ ...nova, descricao: e.target.value })} className={campo} />
          </label>
          <button type="submit" disabled={salvando} className={`${primario} sm:col-span-2`}>{salvando ? 'Salvando...' : 'Agendar tarefa'}</button>
        </form>
      )}

      {!termo && (
        <div role="group" aria-label="Período" className="flex flex-wrap gap-2">
          {FILTROS.map(([id, nome]) => (
            <button key={id} type="button" aria-pressed={filtro === id} onClick={() => setFiltro(id)}
              className={`${botaoAcao} ${filtro === id ? '!bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white' : ''}`}>
              {nome} ({itens.filter((i) => i.grupo === id).length})
            </button>
          ))}
        </div>
      )}

      <AvisoRegistro registro={registro} onFeito={setRegistro} />

      {visiveis.length === 0 && <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{termo ? 'Nada encontrado.' : 'Nada neste período.'}</p>}

      <ul className="space-y-2">
        {visiveis.map(({ id, data, hora, lead, tarefa, grupo }) => (
          <li key={id} className="bg-white border border-[var(--cor-borda)] rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-4 min-w-0">
              <div className="w-20 shrink-0 text-sm">
                <span className={`block font-semibold ${grupo === 'atrasados' ? 'text-rose-700' : ''}`}>{data === hoje ? 'Hoje' : formatarDataBR(data).slice(0, 5)}</span>
                <span className="text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{hora}</span>
              </div>
              <div className="min-w-0">
                <p className={`font-semibold ${tarefa?.status === 'concluida' ? 'line-through text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]' : ''}`}>
                  {tarefa ? tarefa.titulo : lead!.situacao === 'Consulta agendada' ? 'Consulta' : 'Procedimento'}
                </p>
                {lead && <button type="button" onClick={() => abrirFichaLead(lead.id)} className="text-sm underline cursor-pointer">{lead.nome}</button>}
                {tarefa?.descricao && <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{tarefa.descricao}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {tarefa ? (
                <>
                  <button type="button" onClick={() => mudarStatus(tarefa)} className={botaoAcao}>{tarefa.status === 'concluida' ? 'Reabrir' : 'Concluir'}</button>
                  {podeExcluir && (
                    <button type="button" className="text-sm underline text-rose-700 cursor-pointer"
                      onClick={async () => {
                        if (remover !== tarefa.id) return setRemover(tarefa.id);
                        avisar((await excluirTarefa(tarefa.id)) ? 'Tarefa excluída.' : 'Não foi possível excluir a tarefa.');
                      }}>
                      {remover === tarefa.id ? 'Confirmar exclusão' : 'Excluir'}
                    </button>
                  )}
                </>
              ) : grupo === 'proximos' ? (
                <span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{lead!.statusConfirmacaoAgendamento || 'Agendada'}</span>
              ) : (
                <AcoesLead lead={lead!} onRegistro={setRegistro} />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
