import React, { useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { desfazerContatoFeitoSupabase, registrarContatoFeitoSupabase } from '../services/supabaseService';
import { obterProximaEtapa } from '../utils/cadencia';
import { AtualizarLeadPayload, Lead, MOTIVOS_PERDA_PADRAO } from '../types';
import { aplicarResultado, DESTINO_PERDIDO, Destino, DESTINOS, ETAPAS_AGENDADAS, dataDaProximaAcao, moverParaEtapa, paraIso, pedeData, Resultado, resultadosPossiveis, ROTULOS } from '../utils/jornada';

export const botaoAcao = 'min-h-10 px-3 rounded-lg border border-[var(--cor-borda)] bg-white text-sm font-semibold hover:border-[var(--cor-primaria)] cursor-pointer disabled:opacity-50';

export interface Registro {
  mensagem: string;
  desfazer?: () => Promise<boolean>;
}

/** Valores que devolvem o lead ao ponto em que estava antes do clique */
export function estadoAnterior(lead: Lead, novo: AtualizarLeadPayload): AtualizarLeadPayload {
  const destino = novo.situacao || lead.situacao;
  const etapas = lead.etapaPorSituacao as Record<string, string>;
  return {
    situacao: lead.situacao,
    statusVenda: lead.statusVenda,
    etapaPorSituacao: { ...etapas, [destino]: etapas?.[destino] || '' },
    dataEntradaSituacao: lead.dataEntradaSituacao,
    dataUltimoContatoPorSituacao: lead.dataUltimoContatoPorSituacao,
    dataUltimoContato: lead.dataUltimoContato,
    proximaAcaoEm: dataDaProximaAcao(lead),
    arquivadoEm: lead.arquivadoEm || null,
    dataAgendamento: lead.dataAgendamento || '',
    statusConfirmacaoAgendamento: lead.statusConfirmacaoAgendamento,
    lembrete24hEnviado: lead.lembrete24hEnviado,
    motivoPerda: lead.motivoPerda || '',
    dataPerda: lead.dataPerda || '',
  };
}

/** Botões "o que aconteceu?", usados na tela Hoje e na ficha */
export const AcoesLead: React.FC<{ lead: Lead; onRegistro: (r: Registro) => void }> = ({ lead, onRegistro }) => {
  const { atualizarLead } = useCrm();
  const { usuarioLogado } = useAuth();
  const { empresaAtivaId } = useEmpresa();
  const [pendente, setPendente] = useState<Resultado | null>(null);
  const [valor, setValor] = useState('');
  const [salvando, setSalvando] = useState(false);
  const hoje = paraIso(new Date());
  const opcoes: Resultado[] = lead.statusVenda === 'Perdido' || lead.arquivadoEm ? ['reabrir'] : resultadosPossiveis(lead.situacao);

  const gravar = async (r: Resultado, extra: { data?: string; motivo?: string } = {}) => {
    setSalvando(true);
    const mudanca = aplicarResultado(lead, r, hoje, extra);
    const volta = estadoAnterior(lead, mudanca);
    const etapa = obterProximaEtapa(lead.situacao, lead.etapaPorSituacao?.[lead.situacao]);
    const salvo = await atualizarLead(lead.id, mudanca);
    setSalvando(false);
    setPendente(null);
    setValor('');
    if (!salvo) return onRegistro({ mensagem: `Não foi possível salvar ${lead.nome}. Recarregue a página e tente de novo.` });
    if (r !== 'contato') {
      return onRegistro({ mensagem: `${lead.nome}: ${ROTULOS[r].toLowerCase()} registrado.`, desfazer: async () => Boolean(await atualizarLead(lead.id, volta)) });
    }
    // Contato feito: fica no histórico do lead, com data, hora e quem fez
    const idContato = await registrarContatoFeitoSupabase({
      empresaId: empresaAtivaId || '', leadId: lead.id, situacao: lead.situacao,
      usuario: usuarioLogado?.nome || '', descricao: etapa && etapa !== '-' ? `${etapa} · ${lead.situacao}` : lead.situacao,
    });
    const proximo = mudanca.proximaAcaoEm ? ` Próximo contato em ${mudanca.proximaAcaoEm.split('-').reverse().join('/')}.` : '';
    const nota = idContato ? '' : ' O histórico não pôde ser gravado.';
    onRegistro({
      mensagem: `${lead.nome}: contato feito registrado.${proximo}${nota}`,
      desfazer: async () => {
        const ok = Boolean(await atualizarLead(lead.id, volta));
        if (idContato) await desfazerContatoFeitoSupabase(idContato);
        return ok;
      },
    });
  };

  return (
    <>
      {opcoes.map((r) => (
        <React.Fragment key={r}>
          {r !== 'contato' && opcoes[0] === 'contato' && r === opcoes[1] && (
            <span className="text-xs font-semibold text-[color-mix(in_srgb,var(--cor-texto)_68%,white)] px-1">Reação do lead:</span>
          )}
          <button type="button" disabled={salvando} aria-describedby={undefined}
            className={r === 'contato' ? `${botaoAcao} !border-[var(--cor-primaria)] !text-[var(--cor-primaria)]` : botaoAcao}
            onClick={() => (r === 'recusou' || pedeData(r, lead.situacao) ? (setPendente(r), setValor('')) : gravar(r))}>
            {r === 'contato' ? 'Contato feito' : ROTULOS[r]}
          </button>
        </React.Fragment>
      ))}
      {pendente && (
        <form className="basis-full flex flex-wrap items-end gap-2 border-t border-[var(--cor-borda)] pt-3"
          onSubmit={(e) => { e.preventDefault(); gravar(pendente, pendente === 'recusou' ? { motivo: valor } : { data: valor }); }}>
          <label className="text-sm font-semibold space-y-1">
            <span className="block">{pendente === 'recusou' ? 'Motivo' : 'Data marcada'}</span>
            {pendente === 'recusou' ? (
              <select required value={valor} onChange={(e) => setValor(e.target.value)} className={`${botaoAcao} font-normal`}>
                <option value="">Escolha</option>
                {MOTIVOS_PERDA_PADRAO.map((m) => <option key={m}>{m}</option>)}
              </select>
            ) : (
              <input type="date" required min={hoje} value={valor} onChange={(e) => setValor(e.target.value)} className={`${botaoAcao} font-normal`} />
            )}
          </label>
          <button type="submit" disabled={salvando} className={`${botaoAcao} !bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white`}>Salvar</button>
          <button type="button" onClick={() => setPendente(null)} className={botaoAcao}>Cancelar</button>
        </form>
      )}
    </>
  );
};

/** Mover o lead para outra etapa, à mão, quando o fluxo automático não cobre o caso */
export const MoverEtapa: React.FC<{ lead: Lead; onRegistro: (r: Registro) => void; tut?: string }> = ({ lead, onRegistro, tut }) => {
  const { atualizarLead } = useCrm();
  const hoje = paraIso(new Date());
  const [aberto, setAberto] = useState(false);
  const [destino, setDestino] = useState<Destino | ''>('');
  const [data, setData] = useState('');
  const [motivo, setMotivo] = useState('');
  const [salvando, setSalvando] = useState(false);
  const agenda = destino !== '' && ETAPAS_AGENDADAS.includes(destino as never);
  const perdido = destino === DESTINO_PERDIDO;
  const atual = lead.statusVenda === 'Perdido' ? DESTINO_PERDIDO : lead.situacao;

  const fechar = () => { setAberto(false); setDestino(''); setData(''); setMotivo(''); };
  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destino) return;
    setSalvando(true);
    const mudanca = moverParaEtapa(lead, destino, hoje, { data: data || undefined, motivo });
    const volta = estadoAnterior(lead, mudanca);
    const salvo = await atualizarLead(lead.id, mudanca);
    setSalvando(false);
    fechar();
    onRegistro(salvo
      ? { mensagem: `${lead.nome}: movido para ${destino === DESTINO_PERDIDO ? 'leads perdidos' : destino}.`, desfazer: async () => Boolean(await atualizarLead(lead.id, volta)) }
      : { mensagem: `Não foi possível mover ${lead.nome}. Recarregue a página e tente de novo.` });
  };

  return (
    <>
      <button type="button" data-tut={tut} aria-expanded={aberto} onClick={() => (aberto ? fechar() : setAberto(true))} className={botaoAcao}>Mover etapa</button>
      {aberto && (
        <form onSubmit={salvar} className="basis-full flex flex-wrap items-end gap-2 border-t border-[var(--cor-borda)] pt-3">
          <label className="text-sm font-semibold space-y-1">
            <span className="block">Mover para</span>
            <select required value={destino} onChange={(e) => setDestino(e.target.value as Destino)} className={`${botaoAcao} font-normal`}>
              <option value="">Escolha a etapa</option>
              {DESTINOS.filter((d) => d !== atual).map((d) => <option key={d} value={d}>{d === DESTINO_PERDIDO ? 'Perdido (encerrar)' : d}</option>)}
            </select>
          </label>
          {destino !== '' && !perdido && (
            <label className="text-sm font-semibold space-y-1">
              <span className="block">{agenda ? 'Data marcada' : 'Próximo contato'}</span>
              <input type="date" required={agenda} min={agenda ? hoje : undefined} value={data} onChange={(e) => setData(e.target.value)} className={`${botaoAcao} font-normal`} />
            </label>
          )}
          {perdido && (
            <label className="text-sm font-semibold space-y-1">
              <span className="block">Motivo</span>
              <select required value={motivo} onChange={(e) => setMotivo(e.target.value)} className={`${botaoAcao} font-normal`}>
                <option value="">Escolha</option>
                {MOTIVOS_PERDA_PADRAO.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
          )}
          <button type="submit" disabled={salvando || !destino} className={`${botaoAcao} !bg-[var(--cor-primaria)] !border-[var(--cor-primaria)] text-white`}>Mover</button>
          <button type="button" onClick={fechar} className={botaoAcao}>Cancelar</button>
          {destino !== '' && !perdido && !agenda && <p className="basis-full text-sm text-[color-mix(in_srgb,var(--cor-texto)_68%,white)]">Sem data, o contato fica para hoje e a cadência recomeça do primeiro contato.</p>}
        </form>
      )}
    </>
  );
};

export const AvisoRegistro: React.FC<{ registro: Registro | null; onFeito: (r: Registro) => void }> = ({ registro, onFeito }) => (
  <p role="status" className="text-sm font-medium min-h-6">
    {registro?.mensagem}
    {registro?.desfazer && (
      <button type="button" className="ml-2 underline font-semibold cursor-pointer"
        onClick={async () => {
          const desfazer = registro.desfazer!;
          onFeito({ mensagem: 'Desfazendo...' });
          onFeito({ mensagem: (await desfazer()) ? 'Registro desfeito.' : 'Não foi possível desfazer. Recarregue a página.' });
        }}>
        Desfazer
      </button>
    )}
  </p>
);
