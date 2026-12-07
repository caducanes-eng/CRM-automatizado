import React, { useMemo, useRef, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { LeadTableView } from './LeadTableView';
import { ID_EMPRESA_PADRAO, normalizarUuid } from '../services/supabaseService';
import { Lead, OrigemLead, SituacaoLead, TODAS_ORIGENS, TODAS_SITUACOES } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';

const campo = 'block w-full min-h-11 rounded-lg border border-[var(--cor-borda)] bg-white px-3 text-base font-normal';
const rotulo = 'block text-sm font-semibold space-y-1';
const botao = 'min-h-11 px-4 rounded-lg border border-[var(--cor-borda)] bg-white text-sm font-semibold hover:border-[var(--cor-primaria)] cursor-pointer disabled:opacity-50';
const dataBr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');

export const CadastroRapidoView: React.FC = () => {
  const { leads, criarLead, abrirFichaLead, obterFichaPorLead, responsaveis, procedimentos } = useCrm();
  const { usuarios, responsavelAtivo } = useAuth();
  const { empresaAtivaId } = useEmpresa();
  const empresa = normalizarUuid(empresaAtivaId || ID_EMPRESA_PADRAO);

  const equipe = useMemo(() => {
    const nomes = (usuarios || [])
      .filter((u) => !u.deleted_at && u.ativo !== false && normalizarUuid(u.empresaId || (u as any).empresa_id || ID_EMPRESA_PADRAO) === empresa)
      .map((u) => u.nome);
    return nomes.length ? nomes : responsaveis;
  }, [usuarios, responsaveis, empresa]);
  const ativos = useMemo(() => (procedimentos || []).filter((p) => !p.deleted_at && p.ativo), [procedimentos]);

  const vazio = { nome: '', telefone: '', interesse: '', origem: 'WhatsApp' as OrigemLead, situacao: 'Em captação' as SituacaoLead, data: '', valor: '', responsavel: '' };
  const [form, setForm] = useState(vazio);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [criado, setCriado] = useState<Lead | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  const nomeRef = useRef<HTMLInputElement>(null);

  const mudar = (parte: Partial<typeof vazio>) => setForm((f) => ({ ...f, ...parte }));
  const agendado = form.situacao === 'Consulta agendada' || form.situacao === 'Procedimento agendado';
  const responsavel = form.responsavel || (equipe.includes(responsavelAtivo?.nome || '') ? responsavelAtivo!.nome : equipe[0] || '');

  // Aviso de possível duplicidade por nome completo ou telefone
  const repetido = useMemo(() => {
    const nome = semAcento(form.nome);
    const fone = soDigitos(form.telefone).slice(-8);
    if (nome.length < 5 && fone.length < 8) return undefined;
    return leads.find((l) => !l.deleted_at && l.id !== criado?.id &&
      ((nome.length >= 5 && semAcento(l.nome) === nome) ||
        (fone.length === 8 && soDigitos(obterFichaPorLead(l.id)?.telefone || '').endsWith(fone))));
  }, [form.nome, form.telefone, leads, criado, obterFichaPorLead]);

  const recentes = useMemo(
    () => [...leads].filter((l) => !l.deleted_at).sort((a, b) => (b.created_at || b.dataEntrada).localeCompare(a.created_at || a.dataEntrada)).slice(0, 5),
    [leads]
  );

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nome.trim()) return;
    setSalvando(true);
    setErro('');
    setCriado(null);
    try {
      const novo = await criarLead({
        empresaId: empresa,
        nome: form.nome,
        situacao: form.situacao,
        interesse: form.interesse,
        possivelValor: Number(form.valor.replace(',', '.')) || 0,
        responsavel,
        dataAgendamento: agendado ? form.data : undefined,
        ficha: { telefone: form.telefone.trim(), origemLead: form.origem },
      });
      setCriado(novo);
      setForm(vazio);
      nomeRef.current?.focus();
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="w-full p-4 sm:p-6 space-y-6 text-[var(--cor-texto)]">
      <div className="max-w-2xl mx-auto space-y-6">
        <form onSubmit={salvar} className="bg-white border border-[var(--cor-borda)] rounded-xl p-4 sm:p-6 space-y-4">
          <h2 className="text-xl font-semibold">Novo lead</h2>
          <label className={rotulo}>
            <span>Nome</span>
            <input ref={nomeRef} required autoFocus value={form.nome} onChange={(e) => mudar({ nome: e.target.value })} className={campo} />
          </label>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className={rotulo}>
              <span>WhatsApp</span>
              <input type="tel" inputMode="tel" placeholder="(00) 00000-0000" value={form.telefone} onChange={(e) => mudar({ telefone: e.target.value })} className={campo} />
            </label>
            <label className={rotulo}>
              <span>Como chegou</span>
              <select value={form.origem} onChange={(e) => mudar({ origem: e.target.value as OrigemLead })} className={campo}>
                {TODAS_ORIGENS.map((o) => <option key={o}>{o}</option>)}
              </select>
            </label>
            <label className={rotulo}>
              <span>Interesse</span>
              <input list="procedimentos-clinica" value={form.interesse} className={campo}
                onChange={(e) => {
                  const proc = ativos.find((p) => p.nome === e.target.value);
                  mudar({ interesse: e.target.value, ...(proc ? { valor: String(proc.valor) } : {}) });
                }} />
              <datalist id="procedimentos-clinica">{ativos.map((p) => <option key={p.id} value={p.nome} />)}</datalist>
            </label>
            <label className={rotulo}>
              <span>Etapa</span>
              <select value={form.situacao} onChange={(e) => mudar({ situacao: e.target.value as SituacaoLead })} className={campo}>
                {TODAS_SITUACOES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            {agendado && (
              <label className={rotulo}>
                <span>Data marcada</span>
                <input type="date" required min={paraIso(new Date())} value={form.data} onChange={(e) => mudar({ data: e.target.value })} className={campo} />
              </label>
            )}
          </div>

          <details>
            <summary className="text-sm font-semibold text-[var(--cor-primaria)] cursor-pointer">Valor e responsável</summary>
            <div className="grid sm:grid-cols-2 gap-4 pt-3">
              <label className={rotulo}>
                <span>Possível valor (R$)</span>
                <input inputMode="decimal" value={form.valor} onChange={(e) => mudar({ valor: e.target.value })} className={campo} />
              </label>
              <label className={rotulo}>
                <span>Responsável</span>
                <select value={responsavel} onChange={(e) => mudar({ responsavel: e.target.value })} className={campo}>
                  {equipe.map((n) => <option key={n}>{n}</option>)}
                </select>
              </label>
            </div>
          </details>

          {repetido && (
            <p className="text-sm bg-[var(--cor-fundo-destaque)] rounded-lg p-3">
              Já existe <strong>{repetido.nome}</strong> ({repetido.situacao}).{' '}
              <button type="button" onClick={() => abrirFichaLead(repetido.id)} className="underline font-semibold cursor-pointer">Abrir ficha</button>
            </p>
          )}
          {erro && <p role="alert" className="text-sm font-semibold text-rose-700">{erro}</p>}

          <button type="submit" disabled={salvando} className={`${botao} w-full !bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white`}>
            {salvando ? 'Salvando...' : 'Salvar lead'}
          </button>

          <p role="status" className="text-sm">
            {criado && (
              <>
                <strong>{criado.nome}</strong> salvo. Aparece em Hoje a partir de {dataBr(dataDaProximaAcao(criado))}.{' '}
                <button type="button" onClick={() => abrirFichaLead(criado.id)} className="underline font-semibold cursor-pointer">Abrir ficha</button>
              </>
            )}
          </p>
        </form>

        {recentes.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-base font-semibold">Últimos cadastros</h3>
            <ul className="bg-white border border-[var(--cor-borda)] rounded-xl divide-y divide-[var(--cor-borda)]">
              {recentes.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => abrirFichaLead(l.id)} className="w-full flex flex-wrap justify-between gap-2 px-4 py-3 text-left cursor-pointer hover:bg-[var(--cor-fundo-destaque)]">
                    <span className="font-semibold">{l.nome}</span>
                    <span className="text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">{l.situacao}, {dataBr(l.dataEntrada)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <button type="button" aria-expanded={verTodos} onClick={() => setVerTodos(!verTodos)} className={botao}>
          {verTodos ? 'Ocultar tabela' : 'Ver todos, importar ou exportar'}
        </button>
      </div>

      {verTodos && (
        <div className="max-w-7xl mx-auto">
          <LeadTableView onOpenFicha={abrirFichaLead} onOpenNovoPaciente={() => nomeRef.current?.focus()} />
        </div>
      )}
    </div>
  );
};
