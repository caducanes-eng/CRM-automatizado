import React, { useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { AtualizarLeadPayload, Lead, MOTIVOS_PERDA_PADRAO } from '../types';
import { aplicarResultado, dataDaProximaAcao, paraIso, pedeData, Resultado, resultadosPossiveis, ROTULOS } from '../utils/jornada';

export const botaoAcao = 'min-h-10 px-3 rounded-lg border border-[var(--cor-borda)] bg-white text-sm font-semibold hover:border-[var(--cor-primaria)] cursor-pointer disabled:opacity-50';

export interface Registro {
  mensagem: string;
  desfazer?: () => Promise<boolean>;
}

/** Valores que devolvem o lead ao ponto em que estava antes do clique */
function estadoAnterior(lead: Lead, novo: AtualizarLeadPayload): AtualizarLeadPayload {
  const destino = novo.situacao || lead.situacao;
  const etapas = lead.etapaPorSituacao as Record<string, string>;
  return {
    situacao: lead.situacao,
    statusVenda: lead.statusVenda,
    etapaPorSituacao: { ...etapas, [destino]: etapas?.[destino] || '' },
    dataEntradaSituacao: lead.dataEntradaSituacao,
    dataUltimoContatoPorSituacao: lead.dataUltimoContatoPorSituacao,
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
  const [pendente, setPendente] = useState<Resultado | null>(null);
  const [valor, setValor] = useState('');
  const [salvando, setSalvando] = useState(false);
  const hoje = paraIso(new Date());
  const opcoes: Resultado[] = lead.statusVenda === 'Perdido' || lead.arquivadoEm ? ['reabrir'] : resultadosPossiveis(lead.situacao);

  const gravar = async (r: Resultado, extra: { data?: string; motivo?: string } = {}) => {
    setSalvando(true);
    const mudanca = aplicarResultado(lead, r, hoje, extra);
    const volta = estadoAnterior(lead, mudanca);
    const salvo = await atualizarLead(lead.id, mudanca);
    setSalvando(false);
    setPendente(null);
    setValor('');
    onRegistro(salvo
      ? { mensagem: `${lead.nome}: ${ROTULOS[r].toLowerCase()} registrado.`, desfazer: async () => Boolean(await atualizarLead(lead.id, volta)) }
      : { mensagem: `Não foi possível salvar ${lead.nome}. Recarregue a página e tente de novo.` });
  };

  return (
    <>
      {opcoes.map((r) => (
        <button key={r} type="button" disabled={salvando} className={botaoAcao}
          onClick={() => (r === 'recusou' || pedeData(r, lead.situacao) ? (setPendente(r), setValor('')) : gravar(r))}>
          {r === 'contato' && (lead.situacao === 'Pós procedimento' || lead.situacao === 'Nutrição') ? 'Contato feito' : ROTULOS[r]}
        </button>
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
