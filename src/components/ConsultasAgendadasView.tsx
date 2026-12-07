import React, { useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { Lead, StatusConfirmacaoAgendamento, TODOS_STATUS_CONFIRMACAO_AGENDAMENTO } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { paraIso, somarDias } from '../utils/jornada';
import { formatarDataHoraAgora } from '../utils/formatters';
import { AvisoRegistro, botaoAcao, Registro } from './AcoesLead';
import { CampoBusca, CartaoLead, Filtros, primario, suave } from './CartaoLead';

type Filtro = 'todos' | 'confirmar' | 'hoje' | 'proximos' | 'passados';
const dataBr = (iso: string) => iso.split('-').reverse().join('/');
const rotulo = 'block text-sm font-semibold space-y-1';
const entrada = `${botaoAcao} w-full font-normal`;

/** Consultas ou procedimentos marcados: confirmar, remarcar e registrar o que aconteceu */
export const ConsultasAgendadasView: React.FC<{ tipo?: 'consulta' | 'procedimento' }> = ({ tipo = 'consulta' }) => {
  const situacao = tipo === 'procedimento' ? 'Procedimento agendado' : 'Consulta agendada';
  const { leads, obterFichaPorLead, atualizarLead } = useCrm();
  const { responsavelNome } = useAuth();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [registro, setRegistro] = useState<Registro | null>(null);
  const [editando, setEditando] = useState<string | null>(null); // id do lead ou 'novo'
  const hoje = paraIso(new Date());
  const amanha = somarDias(hoje, 1);

  const itens = useMemo(() => leads
    .filter((l) => l.situacao === situacao && !l.deleted_at && !l.arquivadoEm && l.statusVenda !== 'Perdido')
    .map((lead) => {
      const data = (lead.dataAgendamento || '').slice(0, 10);
      const status = lead.statusConfirmacaoAgendamento || 'Agendada';
      const confirmar = (data === hoje || data === amanha) && !lead.lembrete24hEnviado && status !== 'Cancelada';
      return { lead, data, status, confirmar };
    })
    .sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999') || (a.lead.horarioAgendamento || '').localeCompare(b.lead.horarioAgendamento || '')),
    [leads, situacao, hoje, amanha]);

  const grupos: Record<Filtro, (i: (typeof itens)[number]) => boolean> = {
    todos: () => true,
    confirmar: (i) => i.confirmar,
    hoje: (i) => i.data === hoje,
    proximos: (i) => i.data > hoje,
    passados: (i) => i.data !== '' && i.data < hoje,
  };
  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = itens.filter((i) => termo
    ? semAcento(i.lead.nome).includes(termo) || (digitos.length >= 4 && soDigitos(obterFichaPorLead(i.lead.id)?.telefone || '').includes(digitos))
    : grupos[filtro](i));
  const conta = (f: Filtro) => itens.filter(grupos[f]).length;

  const salvar = async (lead: Lead, dados: Parameters<typeof atualizarLead>[1], ok: string) => {
    const salvo = await atualizarLead(lead.id, dados);
    setRegistro({ mensagem: salvo ? ok : `Não foi possível salvar ${lead.nome}. Recarregue a página e tente de novo.` });
    return Boolean(salvo);
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${suave}`}>Confirme a presença na véspera e registre o que aconteceu.</p>
        <button type="button" className={primario} onClick={() => setEditando(editando === 'novo' ? null : 'novo')}>
          {tipo === 'procedimento' ? 'Agendar procedimento' : 'Agendar consulta'}
        </button>
      </div>

      {editando === 'novo' && (
        <FormAgenda candidatos={leads.filter((l) => !l.deleted_at && l.situacao !== situacao)} onCancelar={() => setEditando(null)}
          onSalvar={async (lead, d) => {
            if (await salvar(lead, { ...d, situacao, statusVenda: lead.statusVenda === 'Perdido' ? 'Em processo' : lead.statusVenda, arquivadoEm: null, statusConfirmacaoAgendamento: 'Agendada', lembrete24hEnviado: false },
              `${lead.nome}: agendado para ${dataBr(d.dataAgendamento)}.`)) setEditando(null);
          }} />
      )}

      <CampoBusca valor={busca} onMudar={setBusca} />
      {!termo && (
        <Filtros<Filtro> ativo={filtro} onMudar={setFiltro}
          opcoes={[['todos', 'Todos', itens.length], ['confirmar', 'Falta confirmar', conta('confirmar')], ['hoje', 'Hoje', conta('hoje')], ['proximos', 'Próximos', conta('proximos')], ['passados', 'Sem registro', conta('passados')]]} />
      )}
      <AvisoRegistro registro={registro} onFeito={setRegistro} />
      {visiveis.length === 0 && <p className={`text-sm ${suave}`}>Nenhum agendamento aqui.</p>}

      <ul className="space-y-2">
        {visiveis.map(({ lead, data, status, confirmar }) => (
          <CartaoLead key={lead.id} lead={lead} onRegistro={setRegistro}
            onEnviar={confirmar ? () => { salvar(lead, { lembrete24hEnviado: true, dataEnvioLembrete24h: formatarDataHoraAgora(), mensagemLembrete24hEnviadaPor: responsavelNome }, `Lembrete de ${lead.nome} registrado.`); } : undefined}
            detalhe={<>
              <span className={data && data < hoje ? 'text-rose-700 font-semibold' : 'font-semibold'}>
                {!data ? 'sem data' : data === hoje ? 'hoje' : data === amanha ? 'amanhã' : dataBr(data)}{lead.horarioAgendamento ? ` às ${lead.horarioAgendamento}` : ''}
              </span>
              {lead.profissionalAgendamento ? ` · ${lead.profissionalAgendamento}` : ''}
              {confirmar ? ' · falta confirmar' : lead.lembrete24hEnviado ? ' · lembrete enviado' : ''}
            </>}
            acoes={<>
              <label>
                <span className="sr-only">Confirmação de {lead.nome}</span>
                <select value={status} className={botaoAcao}
                  onChange={(e) => salvar(lead, { statusConfirmacaoAgendamento: e.target.value as StatusConfirmacaoAgendamento }, `${lead.nome}: ${e.target.value.toLowerCase()}.`)}>
                  {TODOS_STATUS_CONFIRMACAO_AGENDAMENTO.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <button type="button" className={botaoAcao} onClick={() => setEditando(editando === lead.id ? null : lead.id)}>Remarcar</button>
            </>}>
            {editando === lead.id && (
              <FormAgenda lead={lead} onCancelar={() => setEditando(null)}
                onSalvar={async (l, d) => {
                  if (await salvar(l, { ...d, proximaAcaoEm: d.dataAgendamento, statusConfirmacaoAgendamento: 'Remarcada', lembrete24hEnviado: false }, `${l.nome}: remarcado para ${dataBr(d.dataAgendamento)}.`)) setEditando(null);
                }} />
            )}
          </CartaoLead>
        ))}
      </ul>
    </div>
  );
};

type Dados = { dataAgendamento: string; horarioAgendamento: string; profissionalAgendamento: string; observacoesAgendamento: string; proximaAcaoEm: string };

const FormAgenda: React.FC<{ lead?: Lead; candidatos?: Lead[]; onSalvar: (l: Lead, d: Dados) => void; onCancelar: () => void }> = ({ lead, candidatos = [], onSalvar, onCancelar }) => {
  const [nome, setNome] = useState('');
  const [data, setData] = useState(lead?.dataAgendamento?.slice(0, 10) || '');
  const [hora, setHora] = useState(lead?.horarioAgendamento || '');
  const [prof, setProf] = useState(lead?.profissionalAgendamento || '');
  const [obs, setObs] = useState(lead?.observacoesAgendamento || '');
  const [erro, setErro] = useState('');

  return (
    <form className="rounded-xl border border-[var(--cor-borda)] bg-white p-4 grid gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const alvo = lead || candidatos.find((c) => c.nome === nome);
        if (!alvo) return setErro('Escolha um nome da lista. Se for uma pessoa nova, use o Cadastro rápido antes.');
        onSalvar(alvo, { dataAgendamento: data, horarioAgendamento: hora, profissionalAgendamento: prof, observacoesAgendamento: obs, proximaAcaoEm: data });
      }}>
      {!lead && (
        <label className={`${rotulo} sm:col-span-2`}>
          <span className="block">Paciente</span>
          <input list="lista-pacientes-agenda" required value={nome} onChange={(e) => { setNome(e.target.value); setErro(''); }} className={entrada} />
          <datalist id="lista-pacientes-agenda">{candidatos.map((c) => <option key={c.id} value={c.nome} />)}</datalist>
        </label>
      )}
      <label className={rotulo}><span className="block">Data</span><input type="date" required value={data} onChange={(e) => setData(e.target.value)} className={entrada} /></label>
      <label className={rotulo}><span className="block">Horário</span><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={entrada} /></label>
      <label className={rotulo}><span className="block">Profissional</span><input value={prof} onChange={(e) => setProf(e.target.value)} className={entrada} /></label>
      <label className={rotulo}><span className="block">Observação</span><input value={obs} onChange={(e) => setObs(e.target.value)} className={entrada} /></label>
      {erro && <p role="alert" className="text-sm text-rose-700 sm:col-span-2">{erro}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className={primario}>Salvar</button>
        <button type="button" onClick={onCancelar} className={botaoAcao}>Cancelar</button>
      </div>
    </form>
  );
};
