import React, { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Trash2, X } from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useEmpresa } from '../context/EmpresaContext';
import { useAuth } from '../context/AuthContext';
import { ContatoFeito, ID_EMPRESA_PADRAO, listarContatosFeitosSupabase, normalizarUuid, supabaseService } from '../services/supabaseService';
import {
  AtualizarFichaPayload, AtualizarLeadPayload, FichaLead, Lead, MOTIVOS_PERDA_PADRAO, SituacaoLead, StatusConfirmacaoAgendamento,
  TODAS_ORIGENS, TODOS_STATUS_CONFIRMACAO_AGENDAMENTO, TODOS_STATUS_VENDA,
} from '../types';
import { formatarDataBR, formatarMoeda } from '../utils/formatters';
import { obterOpcoesCadenciaPorSituacao, obterProximaEtapa } from '../utils/cadencia';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';
import { soDigitos } from '../utils/busca';
import { MensagemLead } from './CartaoLead';
import { AcoesLead, AvisoRegistro, botaoAcao, MoverEtapa, Registro } from './AcoesLead';

const campo = 'block w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white px-3 text-base font-normal disabled:bg-[var(--cor-fundo-destaque)]';
const primario = `${botaoAcao} !bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white`;
const JORNADA: [SituacaoLead, string][] = [
  ['Em captação', 'Captação'], ['Em negociação', 'Negociação'], ['Consulta agendada', 'Consulta'],
  ['Pós consulta', 'Pós consulta'], ['Procedimento agendado', 'Procedimento'], ['Pós procedimento', 'Pós proced.'],
];

const linkWhatsApp = (telefone: string, texto?: string) => {
  const n = soDigitos(telefone);
  return `https://wa.me/${n.length <= 11 ? '55' : ''}${n}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
};

const Campo: React.FC<{ rotulo: string; children: React.ReactNode; largo?: boolean }> = ({ rotulo, children, largo }) => (
  <label className={`block text-sm font-semibold space-y-1 ${largo ? 'sm:col-span-2' : ''}`}>
    <span className="block">{rotulo}</span>
    {children}
  </label>
);

const Secao: React.FC<{ titulo: string; children: React.ReactNode }> = ({ titulo, children }) => (
  <section className="space-y-3">
    <h3 className="text-lg font-semibold">{titulo}</h3>
    <div className="grid sm:grid-cols-2 gap-4">{children}</div>
  </section>
);

const ContatosFeitos: React.FC<{ leadId: string; atualizar: string }> = ({ leadId, atualizar }) => {
  const [itens, setItens] = useState<ContatoFeito[]>([]);
  useEffect(() => {
    let vivo = true;
    listarContatosFeitosSupabase(leadId).then((l) => vivo && setItens(l));
    return () => { vivo = false; };
  }, [leadId, atualizar]);
  const quando = (iso: string) => {
    const d = new Date(iso);
    return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };
  return (
    <details className="rounded-xl border border-[var(--cor-borda)] px-4 py-3">
      <summary className="text-sm font-semibold cursor-pointer">Contatos feitos ({itens.length})</summary>
      {itens.length === 0
        ? <p className="text-sm pt-2 text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">Nenhum contato registrado ainda. Use o botão "Contato feito" depois de falar com o paciente.</p>
        : <ul className="pt-2 space-y-1 text-sm">
            {itens.map((c) => <li key={c.id}><strong>{quando(c.dataHora)}</strong> · {c.descricao}{c.usuario ? ` · ${c.usuario}` : ''}</li>)}
          </ul>}
    </details>
  );
};

export const FichaLeadModal: React.FC = () => {
  const { leadFichaAbertoId, isFichaLeadOpen, leadSelecionadoModal, obterLeadPorId } = useCrm();
  const id = leadFichaAbertoId || leadSelecionadoModal?.id;
  const lead = (id && obterLeadPorId(id)) || leadSelecionadoModal;
  if (!isFichaLeadOpen || !lead) return null;
  return <Ficha key={lead.id} lead={lead} />;
};

const Ficha: React.FC<{ lead: Lead }> = ({ lead }) => {
  const crm = useCrm();
  const { config, empresaAtivaId } = useEmpresa();
  const { usuarios, usuarioLogado, isGestor } = useAuth();
  const fichaLocal = crm.obterFichaPorLead(lead.id);
  const [fichaRemota, setFichaRemota] = useState<FichaLead | null>(null);
  const ficha = fichaLocal || fichaRemota;
  const permissoes = (usuarioLogado as any)?.permissoes;
  const podeEditar = isGestor || permissoes?.podeEditarFichaClinica !== false;
  const podeExcluir = isGestor || permissoes?.podeExcluirRegistros === true;

  useEffect(() => {
    if (!fichaLocal) supabaseService.fetchFichaByLeadId(lead).then((f) => f && setFichaRemota(f));
  }, [lead.id]);

  // O rascunho guarda só o que foi alterado, e só isso é gravado
  const [rascunho, setRascunho] = useState<Record<string, string>>({});
  const original: Record<string, string> = {
    nome: lead.nome, situacao: lead.situacao, etapa: lead.etapaPorSituacao?.[lead.situacao] || '',
    statusVenda: lead.statusVenda, dataEntrada: lead.dataEntrada, responsavel: lead.responsavel || '',
    interesse: lead.interesse || '', possivelValor: String(lead.possivelValor || ''),
    motivoPerda: lead.motivoPerda || ficha?.motivoPerda || '', dataPerda: lead.dataPerda || ficha?.dataPerda || '',
    dataAgendamento: lead.dataAgendamento || '', horarioAgendamento: lead.horarioAgendamento || '',
    profissionalAgendamento: lead.profissionalAgendamento || '', tipoConsulta: lead.tipoConsulta || '',
    unidadeAgendamento: lead.unidadeAgendamento || '', observacoesAgendamento: lead.observacoesAgendamento || '',
    statusConfirmacaoAgendamento: lead.statusConfirmacaoAgendamento || 'Agendada',
    telefone: ficha?.telefone || '', origemLead: ficha?.origemLead || 'WhatsApp',
    dataNascimento: ficha?.dataNascimento || '', endereco: ficha?.endereco || '', observacoes: ficha?.observacoes || '',
  };
  const v = (k: string) => rascunho[k] ?? original[k];
  const alterados = Object.keys(rascunho).filter((k) => rascunho[k] !== original[k]);
  const ligar = (k: string) => ({
    value: v(k),
    disabled: !podeEditar,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setRascunho((r) => ({ ...r, [k]: e.target.value })),
    className: campo,
  });

  const [aba, setAba] = useState<'dados' | 'compras' | 'tarefas'>('dados');
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState<'fechar' | 'excluir' | null>(null);
  const avisar = (mensagem: string) => setRegistro({ mensagem });

  const fechar = () => (alterados.length ? setConfirmar('fechar') : crm.fecharFichaLead());
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && fechar();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!v('nome').trim()) return avisar('Preencha o nome antes de salvar.');
    setSalvando(true);
    const daFicha = ['telefone', 'origemLead', 'dataNascimento', 'endereco', 'observacoes'];
    const dadosLead: Record<string, unknown> = {};
    const dadosFicha: Record<string, string> = {};
    for (const k of alterados) {
      if (daFicha.includes(k)) dadosFicha[k] = rascunho[k];
      else if (k === 'possivelValor') dadosLead[k] = Number(rascunho[k].replace(',', '.')) || 0;
      else if (k !== 'etapa') dadosLead[k] = rascunho[k];
    }
    if (alterados.includes('etapa')) dadosLead.etapaPorSituacao = { ...lead.etapaPorSituacao, [v('situacao')]: v('etapa') };
    let ok = true;
    if (Object.keys(dadosLead).length) ok = Boolean(await crm.atualizarLead(lead.id, dadosLead as AtualizarLeadPayload));
    if (ok && (Object.keys(dadosFicha).length || alterados.includes('motivoPerda') || alterados.includes('dataPerda'))) {
      ok = Boolean(await crm.atualizarFichaLead(lead.id, {
        ...dadosFicha, motivoPerda: v('motivoPerda'), dataPerda: v('dataPerda'),
      } as AtualizarFichaPayload));
    }
    setSalvando(false);
    if (ok) setRascunho({});
    avisar(ok ? 'Alterações salvas.' : 'Não foi possível salvar. Confira a internet e tente de novo.');
  };

  const equipe = useMemo(() => {
    const empresa = normalizarUuid(empresaAtivaId || ID_EMPRESA_PADRAO);
    const nomes = (usuarios || [])
      .filter((u) => !u.deleted_at && u.ativo !== false && normalizarUuid(u.empresaId || (u as any).empresa_id || ID_EMPRESA_PADRAO) === empresa)
      .map((u) => u.nome);
    return nomes.length ? nomes : crm.responsaveis;
  }, [usuarios, empresaAtivaId, crm.responsaveis]);
  const opcoesEquipe = (atual: string) => (atual && !equipe.includes(atual) ? [atual, ...equipe] : equipe);
  const procedimentos = (crm.procedimentos || []).filter((p) => !p.deleted_at && p.ativo);
  const procedimento = v('interesse') ? crm.obterProcedimentoPorNomeOuInteresse(v('interesse')) : undefined;

  const hoje = paraIso(new Date());
  const telefone = original.telefone;
  const temTelefone = soDigitos(telefone).length >= 10;
  const encerrado = lead.statusVenda === 'Perdido' || Boolean(lead.arquivadoEm);
  const quando = dataDaProximaAcao(lead);
  const agendado = lead.situacao === 'Consulta agendada' || lead.situacao === 'Procedimento agendado';
  const mostrarAgendamento = agendado || v('situacao') === 'Consulta agendada' || v('situacao') === 'Procedimento agendado' || Boolean(lead.dataAgendamento);
  const posicao = JORNADA.findIndex(([s]) => s === lead.situacao);
  const anos = (() => {
    const n = v('dataNascimento') ? new Date(`${v('dataNascimento')}T00:00:00`) : null;
    if (!n || isNaN(n.getTime())) return '';
    const a = new Date(Date.now() - n.getTime()).getUTCFullYear() - 1970;
    return a > 0 && a < 120 ? `, ${a} anos` : '';
  })();

  const compras = crm.obterComprasPorLead(lead.id);
  const total = compras.reduce((s, c) => s + (c.valor || 0), 0);
  const tarefas = (crm.tarefas || []).filter((t) => normalizarUuid(String(t.leadId || t.lead_id || '')) === normalizarUuid(lead.id));

  const lembrete = () =>
    `Olá, ${lead.nome}! Aqui é da equipe da ${config.nomeEmpresa || 'clínica'}. ` +
    `Passando para confirmar ${lead.situacao === 'Procedimento agendado' ? 'seu procedimento' : 'sua consulta'} em ${formatarDataBR(v('dataAgendamento'))}` +
    `${v('horarioAgendamento') ? ` às ${v('horarioAgendamento')}` : ''}${v('profissionalAgendamento') ? ` com ${v('profissionalAgendamento')}` : ''}.` +
    `${v('observacoesAgendamento') ? ` ${v('observacoesAgendamento')}` : ''} Podemos confirmar sua presença?`;
  const marcarLembrete = async () => {
    const ok = await crm.atualizarLead(lead.id, {
      lembrete24hEnviado: true, dataEnvioLembrete24h: new Date().toLocaleString('pt-BR'), mensagemLembrete24hEnviadaPor: usuarioLogado?.nome,
    });
    avisar(ok ? 'Lembrete registrado como enviado.' : 'Não foi possível registrar o lembrete.');
  };
  const confirmarPresenca = async (statusConfirmacaoAgendamento: StatusConfirmacaoAgendamento) => {
    const ok = await crm.atualizarLead(lead.id, { statusConfirmacaoAgendamento });
    avisar(ok ? `Agendamento marcado como ${statusConfirmacaoAgendamento.toLowerCase()}.` : 'Não foi possível salvar.');
  };

  const excluir = async () => {
    setSalvando(true);
    const ok = await crm.excluirLead(lead.id, true);
    setSalvando(false);
    if (ok) crm.fecharFichaLead();
    else { setConfirmar(null); avisar('Não foi possível excluir.'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[var(--cor-texto)]/50" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div role="dialog" aria-modal="true" aria-label={`Ficha de ${lead.nome}`}
        className="relative w-full max-w-2xl h-full flex flex-col bg-[#FCFBF9] text-[var(--cor-texto)] shadow-2xl">
        <header className="shrink-0 bg-white border-b border-[var(--cor-borda)] px-4 sm:px-6 pt-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-semibold break-words">{lead.nome}</h2>
              <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">
                {lead.arquivadoEm ? 'Arquivado' : lead.statusVenda}{lead.interesse ? `, interesse em ${lead.interesse}` : ''}
              </p>
            </div>
            <button type="button" onClick={fechar} aria-label="Fechar ficha" className={`${botaoAcao} shrink-0`}><X className="w-4 h-4" /></button>
          </div>

          <ol aria-label="Jornada do paciente" className="grid grid-cols-6 gap-1">
            {JORNADA.map(([s, curto], i) => (
              <li key={s} aria-current={i === posicao ? 'step' : undefined} className="min-w-0">
                <span className={`block h-1.5 rounded-full ${posicao >= 0 && i <= posicao ? 'bg-[var(--cor-primaria)]' : 'bg-[var(--cor-borda)]'}`} />
                <span className={`block truncate text-xs pt-1 ${i === posicao ? 'font-semibold' : 'text-[color-mix(in_srgb,var(--cor-texto)_68%,white)] max-sm:invisible'}`}>{curto}</span>
              </li>
            ))}
          </ol>

          <div role="tablist" className="flex gap-5">
            {([['dados', 'Dados'], ['compras', `Compras (${compras.length})`], ['tarefas', `Tarefas (${tarefas.length})`]] as const).map(([k, nome]) => (
              <button key={k} role="tab" aria-selected={aba === k} type="button" onClick={() => setAba(k)}
                className={`pb-2 text-sm font-semibold border-b-2 cursor-pointer ${aba === k ? 'border-[var(--cor-primaria)]' : 'border-transparent text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]'}`}>
                {nome}
              </button>
            ))}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3">
          <section className="rounded-xl bg-[var(--cor-fundo-destaque)] p-4 space-y-3">
            <div>
              <h3 className="text-lg font-semibold">{encerrado ? 'Fora da fila de contato' : posicao < 0 ? lead.situacao : 'Próximo passo'}</h3>
              <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">
                {encerrado
                  ? lead.motivoPerda || 'Reabra para voltar a acompanhar.'
                  : `${quando === hoje ? 'Hoje' : `${quando < hoje ? 'Atrasado desde' : 'Em'} ${formatarDataBR(quando)}`}${
                      agendado ? '' : `: ${obterProximaEtapa(lead.situacao, lead.etapaPorSituacao?.[lead.situacao])}`}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <AcoesLead lead={lead} onRegistro={setRegistro} />
              <MoverEtapa lead={lead} onRegistro={setRegistro} tut="mover-ficha" />
            </div>
            <MensagemLead key={`${lead.id}-${lead.situacao}`} lead={lead} />
          </section>
          <AvisoRegistro registro={registro} onFeito={setRegistro} />
          <ContatosFeitos leadId={lead.id} atualizar={`${registro?.mensagem}|${lead.updated_at}`} />

          {aba === 'dados' && (
            <form id="form-ficha" onSubmit={salvar} className="space-y-6">
              {mostrarAgendamento && (
                <Secao titulo="Agendamento">
                  <Campo rotulo="Data"><input type="date" {...ligar('dataAgendamento')} /></Campo>
                  <Campo rotulo="Horário"><input type="time" {...ligar('horarioAgendamento')} /></Campo>
                  <Campo rotulo="Profissional">
                    <select {...ligar('profissionalAgendamento')}>
                      <option value="">Escolha</option>
                      {opcoesEquipe(v('profissionalAgendamento')).map((n) => <option key={n}>{n}</option>)}
                    </select>
                  </Campo>
                  <Campo rotulo="Confirmação">
                    <select {...ligar('statusConfirmacaoAgendamento')}>
                      {TODOS_STATUS_CONFIRMACAO_AGENDAMENTO.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </Campo>
                  <Campo rotulo="Atendimento"><input {...ligar('tipoConsulta')} /></Campo>
                  <Campo rotulo="Unidade"><input {...ligar('unidadeAgendamento')} /></Campo>
                  <Campo rotulo="Orientações para a paciente" largo><textarea rows={2} {...ligar('observacoesAgendamento')} /></Campo>
                  {lead.dataAgendamento && (
                    <div className="sm:col-span-2 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {temTelefone && (
                          <a href={linkWhatsApp(telefone, lembrete())} target="_blank" rel="noreferrer" onClick={marcarLembrete} className={`${botaoAcao} inline-flex items-center`}>
                            Enviar lembrete
                          </a>
                        )}
                        <button type="button" onClick={() => confirmarPresenca('Confirmada')} className={botaoAcao}>Confirmou</button>
                        <button type="button" onClick={() => confirmarPresenca('Remarcada')} className={botaoAcao}>Pediu para remarcar</button>
                        <button type="button" onClick={() => confirmarPresenca('Cancelada')} className={botaoAcao}>Cancelou</button>
                      </div>
                      <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">
                        {lead.lembrete24hEnviado ? `Lembrete enviado em ${lead.dataEnvioLembrete24h || 'data não registrada'}.` : 'Lembrete ainda não enviado.'}
                      </p>
                    </div>
                  )}
                </Secao>
              )}

              <Secao titulo="Contato">
                <Campo rotulo="Nome" largo><input required {...ligar('nome')} /></Campo>
                <Campo rotulo="WhatsApp"><input type="tel" placeholder="(00) 00000-0000" {...ligar('telefone')} /></Campo>
                <Campo rotulo={`Nascimento${anos}`}><input type="date" {...ligar('dataNascimento')} /></Campo>
                <Campo rotulo="Como chegou"><select {...ligar('origemLead')}>{TODAS_ORIGENS.map((o) => <option key={o}>{o}</option>)}</select></Campo>
                <Campo rotulo="Endereço"><input {...ligar('endereco')} /></Campo>
              </Secao>

              <Secao titulo="Interesse">
                <Campo rotulo="Procedimento">
                  <input list="ficha-procedimentos" {...ligar('interesse')} />
                  <datalist id="ficha-procedimentos">{procedimentos.map((p) => <option key={p.id} value={p.nome} />)}</datalist>
                </Campo>
                <Campo rotulo="Possível valor (R$)"><input inputMode="decimal" {...ligar('possivelValor')} /></Campo>
                <Campo rotulo="Responsável">
                  <select {...ligar('responsavel')}>{opcoesEquipe(v('responsavel')).map((n) => <option key={n}>{n}</option>)}</select>
                </Campo>
                {procedimento && (
                  <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)] self-end">
                    Tabela: {formatarMoeda(procedimento.valor)}{procedimento.formatosPagamento ? `, ${procedimento.formatosPagamento}` : ''}
                  </p>
                )}
              </Secao>

              <Secao titulo="Observações">
                <textarea rows={4} aria-label="Observações" {...ligar('observacoes')} className={`${campo} sm:col-span-2 py-2`} />
              </Secao>

              <details className="border-t border-[var(--cor-borda)] pt-4">
                <summary className="text-sm font-semibold text-[var(--cor-primaria)] cursor-pointer">Corrigir cadência ou status</summary>
                <div className="grid sm:grid-cols-2 gap-4 pt-3">
                  <Campo rotulo="Contato da cadência">
                    <select {...ligar('etapa')}>
                      <option value="">Início</option>
                      {obterOpcoesCadenciaPorSituacao(v('situacao') as SituacaoLead).map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </Campo>
                  <Campo rotulo="Status da venda"><select {...ligar('statusVenda')}>{TODOS_STATUS_VENDA.map((s) => <option key={s}>{s}</option>)}</select></Campo>
                  <Campo rotulo="Data de entrada"><input type="date" {...ligar('dataEntrada')} /></Campo>
                  {v('statusVenda') === 'Perdido' && (
                    <>
                      <Campo rotulo="Motivo da perda">
                        <input list="ficha-motivos" {...ligar('motivoPerda')} />
                        <datalist id="ficha-motivos">{MOTIVOS_PERDA_PADRAO.map((m) => <option key={m} value={m} />)}</datalist>
                      </Campo>
                      <Campo rotulo="Data da perda"><input type="date" {...ligar('dataPerda')} /></Campo>
                    </>
                  )}
                </div>
                {podeExcluir && (
                  <button type="button" onClick={() => setConfirmar('excluir')} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 cursor-pointer">
                    <Trash2 className="w-4 h-4" /> Excluir paciente
                  </button>
                )}
              </details>
            </form>
          )}

          {aba === 'compras' && <Compras leadId={lead.id} compras={compras} total={total} podeExcluir={podeExcluir} avisar={avisar} />}
          {aba === 'tarefas' && <Tarefas lead={lead} tarefas={tarefas} podeExcluir={podeExcluir} avisar={avisar} />}
        </div>

        {alterados.length > 0 && !confirmar && (
          <footer className="shrink-0 bg-white border-t border-[var(--cor-borda)] px-4 sm:px-6 py-3 flex justify-end gap-2">
            <button type="button" onClick={() => setRascunho({})} className={botaoAcao}>Descartar</button>
            <button type="submit" form="form-ficha" disabled={salvando} onClick={() => setAba('dados')} className={primario}>
              {salvando ? 'Salvando...' : 'Salvar alterações'}
            </button>
          </footer>
        )}

        {confirmar && (
          <div role="alertdialog" className="shrink-0 bg-white border-t-2 border-rose-700 px-4 sm:px-6 py-4 space-y-3">
            <p className="text-sm font-semibold">
              {confirmar === 'excluir'
                ? `Excluir ${lead.nome}? A ficha e o histórico são apagados e não dá para desfazer.`
                : 'Há alterações não salvas. Fechar mesmo assim?'}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmar(null)} className={botaoAcao}>Voltar</button>
              <button type="button" disabled={salvando} onClick={confirmar === 'excluir' ? excluir : crm.fecharFichaLead}
                className={`${botaoAcao} !bg-rose-700 !border-rose-700 text-white`}>
                {confirmar === 'excluir' ? 'Excluir paciente' : 'Fechar sem salvar'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

type Aviso = (mensagem: string) => void;

const Compras: React.FC<{ leadId: string; compras: ReturnType<ReturnType<typeof useCrm>['obterComprasPorLead']>; total: number; podeExcluir: boolean; avisar: Aviso }> =
  ({ leadId, compras, total, podeExcluir, avisar }) => {
    const { lancarCompra, removerCompra, procedimentos } = useCrm();
    const [novo, setNovo] = useState({ procedimento: '', valor: '', data: paraIso(new Date()) });
    const [remover, setRemover] = useState<string | null>(null);
    return (
      <div className="space-y-4">
        <p className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">Total realizado: <strong className="text-lg text-[var(--cor-texto)]">{formatarMoeda(total)}</strong></p>
        <ul className="bg-white border border-[var(--cor-borda)] rounded-xl divide-y divide-[var(--cor-borda)]">
          {compras.length === 0 && <li className="p-4 text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">Nenhuma compra. Lance a primeira abaixo.</li>}
          {compras.map((c) => (
            <li key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
              <span><span className="block font-semibold">{c.procedimento}</span><span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{formatarDataBR(c.data)}</span></span>
              <span className="flex items-center gap-3">
                <strong>{formatarMoeda(c.valor)}</strong>
                {podeExcluir && (
                  <button type="button" className="text-sm underline text-rose-700 cursor-pointer"
                    onClick={async () => {
                      if (remover !== c.id) return setRemover(c.id);
                      avisar((await removerCompra(c.id)) ? 'Compra removida.' : 'Não foi possível remover.');
                    }}>
                    {remover === c.id ? 'Confirmar remoção' : 'Remover'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <form className="grid sm:grid-cols-2 gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await lancarCompra({ leadId, procedimento: novo.procedimento, valor: Number(novo.valor.replace(',', '.')) || 0, data: novo.data });
              setNovo({ procedimento: '', valor: '', data: paraIso(new Date()) });
              avisar('Compra lançada.');
            } catch {
              avisar('A compra não foi salva. Confira a internet e tente de novo.');
            }
          }}>
          <Campo rotulo="Procedimento">
            <input required list="compra-procedimentos" className={campo} value={novo.procedimento}
              onChange={(e) => {
                const p = (procedimentos || []).find((x) => x.nome === e.target.value);
                setNovo({ ...novo, procedimento: e.target.value, ...(p ? { valor: String(p.valor) } : {}) });
              }} />
            <datalist id="compra-procedimentos">{(procedimentos || []).filter((p) => !p.deleted_at && p.ativo).map((p) => <option key={p.id} value={p.nome} />)}</datalist>
          </Campo>
          <Campo rotulo="Valor (R$)"><input required inputMode="decimal" className={campo} value={novo.valor} onChange={(e) => setNovo({ ...novo, valor: e.target.value })} /></Campo>
          <Campo rotulo="Data"><input required type="date" className={campo} value={novo.data} onChange={(e) => setNovo({ ...novo, data: e.target.value })} /></Campo>
          <button type="submit" className={`${primario} self-end`}>Lançar compra</button>
        </form>
      </div>
    );
  };

const Tarefas: React.FC<{ lead: Lead; tarefas: ReturnType<typeof useCrm>['tarefas']; podeExcluir: boolean; avisar: Aviso }> =
  ({ lead, tarefas, podeExcluir, avisar }) => {
    const { criarTarefa, atualizarStatusTarefa, excluirTarefa } = useCrm();
    const vazia = { titulo: '', data: paraIso(new Date()), hora: '', descricao: '' };
    const [nova, setNova] = useState(vazia);
    const [remover, setRemover] = useState<string | null>(null);
    return (
      <div className="space-y-4">
        <ul className="bg-white border border-[var(--cor-borda)] rounded-xl divide-y divide-[var(--cor-borda)]">
          {tarefas.length === 0 && <li className="p-4 text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">Nenhuma tarefa. Agende a primeira abaixo.</li>}
          {tarefas.map((t) => (
            <li key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0">
                <span className={`block font-semibold ${t.status === 'concluida' ? 'line-through text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]' : ''}`}>{t.titulo}</span>
                <span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{formatarDataBR(t.dataAgendada)}{t.horaAgendada ? ` às ${t.horaAgendada}` : ''}</span>
                {t.descricao && <span className="block text-sm">{t.descricao}</span>}
              </span>
              <span className="flex items-center gap-3">
                <button type="button" className={botaoAcao} onClick={async () => { if (!(await atualizarStatusTarefa(t.id, t.status === 'concluida' ? 'pendente' : 'concluida'))) avisar('Não foi possível salvar a tarefa.'); }}>
                  {t.status === 'concluida' ? 'Reabrir' : 'Concluir'}
                </button>
                {podeExcluir && (
                  <button type="button" className="text-sm underline text-rose-700 cursor-pointer"
                    onClick={async () => {
                      if (remover !== t.id) return setRemover(t.id);
                      if (!(await excluirTarefa(t.id))) avisar('Não foi possível excluir a tarefa.');
                    }}>
                    {remover === t.id ? 'Confirmar exclusão' : 'Excluir'}
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
        <form className="grid sm:grid-cols-2 gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await criarTarefa({
                leadId: lead.id, titulo: nova.titulo.trim(), descricao: nova.descricao.trim() || undefined,
                dataAgendada: nova.data, horaAgendada: nova.hora || undefined, prioridade: 'normal',
                situacaoOrigem: lead.situacao, etapaCadencia: lead.etapaPorSituacao?.[lead.situacao] || 'Ficha',
              });
              setNova(vazia);
              avisar('Tarefa agendada.');
            } catch {
              avisar('A tarefa não foi salva. Confira a internet e tente de novo.');
            }
          }}>
          <Campo rotulo="Tarefa" largo><input required className={campo} value={nova.titulo} onChange={(e) => setNova({ ...nova, titulo: e.target.value })} /></Campo>
          <Campo rotulo="Data"><input required type="date" className={campo} value={nova.data} onChange={(e) => setNova({ ...nova, data: e.target.value })} /></Campo>
          <Campo rotulo="Horário"><input type="time" className={campo} value={nova.hora} onChange={(e) => setNova({ ...nova, hora: e.target.value })} /></Campo>
          <Campo rotulo="Detalhes" largo><input className={campo} value={nova.descricao} onChange={(e) => setNova({ ...nova, descricao: e.target.value })} /></Campo>
          <button type="submit" className={primario}>Agendar tarefa</button>
        </form>
      </div>
    );
  };
