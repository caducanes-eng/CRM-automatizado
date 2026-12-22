import { AtualizarLeadPayload, Lead, SituacaoLead, TODAS_SITUACOES } from '../types';
import { avancarProximaEtapa, obterDataEntradaEfetiva, obterOpcoesCadenciaPorSituacao } from './cadencia';

export type Resultado = 'respondeu' | 'contato' | 'marcou' | 'compareceu' | 'faltou' | 'fechou' | 'realizado' | 'recusou' | 'reabrir';

export const ROTULOS: Record<Resultado, string> = {
  respondeu: 'Respondeu', contato: 'Contato feito', marcou: 'Marcou consulta', compareceu: 'Compareceu',
  faltou: 'Faltou', fechou: 'Fechou', realizado: 'Realizado', recusou: 'Recusou', reabrir: 'Reabrir',
};

/** Prazo padrão para o retorno depois do pós-procedimento (cerca de 5 meses). */
export const DIAS_ATE_RETORNO = 150;

/** Datas locais no formato AAAA-MM-DD */
export function paraIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function somarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  return paraIso(new Date(a, m - 1, d + dias));
}

const diaDaEtapa = (etapa: string) => Number(etapa.match(/dia (\d+)/)?.[1] ?? 0);

/** Intervalo entre o contato anterior e a etapa pendente */
function intervalo(situacao: SituacaoLead, etapa?: string): number {
  const opcoes = obterOpcoesCadenciaPorSituacao(situacao);
  const i = Math.max(0, opcoes.indexOf(etapa || ''));
  if (!opcoes.length) return 0;
  return i === 0 ? diaDaEtapa(opcoes[0]) : diaDaEtapa(opcoes[i]) - diaDaEtapa(opcoes[i - 1]);
}

/** Quando agir. Leads antigos, sem data gravada, têm a data calculada pela cadência. */
export function dataDaProximaAcao(lead: Lead): string {
  if (lead.proximaAcaoEm) return lead.proximaAcaoEm.slice(0, 10);
  if ((lead.situacao === 'Consulta agendada' || lead.situacao === 'Procedimento agendado') && lead.dataAgendamento) {
    return lead.dataAgendamento.slice(0, 10);
  }
  const base = lead.dataUltimoContatoPorSituacao?.[lead.situacao] || obterDataEntradaEfetiva(lead);
  return somarDias(base, intervalo(lead.situacao, lead.etapaPorSituacao?.[lead.situacao]));
}

export function resultadosPossiveis(situacao: SituacaoLead): Resultado[] {
  switch (situacao) {
    case 'Em captação': return ['contato', 'respondeu', 'recusou'];
    case 'Em negociação': return ['contato', 'marcou', 'recusou'];
    case 'Consulta agendada': return ['contato', 'compareceu', 'faltou'];
    case 'Pós consulta': return ['contato', 'fechou', 'recusou'];
    case 'Procedimento agendado': return ['contato', 'realizado', 'faltou'];
    case 'Pós procedimento': return ['contato'];
    default: return ['contato', 'respondeu', 'recusou'];
  }
}

export const pedeData = (r: Resultado, s: SituacaoLead) =>
  r === 'marcou' || r === 'fechou' || (r === 'faltou' && s === 'Procedimento agendado');

/** Converte o que aconteceu na alteração a gravar no lead */
export function aplicarResultado(
  lead: Lead, r: Resultado, hoje: string, extra: { data?: string; motivo?: string } = {}
): AtualizarLeadPayload {
  const etapas = (s: SituacaoLead, etapa: string) =>
    ({ ...(lead.etapaPorSituacao as Record<string, string>), [s]: etapa });
  const ir = (s: SituacaoLead, quando: string): AtualizarLeadPayload => ({
    situacao: s,
    proximaAcaoEm: quando,
    arquivadoEm: null,
    etapaPorSituacao: etapas(s, obterOpcoesCadenciaPorSituacao(s)[0] || ''),
  });
  const agendar = (s: SituacaoLead): AtualizarLeadPayload => ({
    ...ir(s, extra.data!), dataAgendamento: extra.data, statusConfirmacaoAgendamento: 'Agendada', lembrete24hEnviado: false,
  });

  switch (r) {
    case 'respondeu': return ir('Em negociação', somarDias(hoje, 1));
    case 'marcou': return agendar('Consulta agendada');
    case 'compareceu': return ir('Pós consulta', somarDias(hoje, 1));
    case 'faltou': return lead.situacao === 'Procedimento agendado' ? agendar('Procedimento agendado') : ir('Em negociação', hoje);
    case 'fechou': return { ...agendar('Procedimento agendado'), statusVenda: 'Venda feita' };
    case 'realizado': return ir('Pós procedimento', somarDias(hoje, 1));
    case 'recusou': return { statusVenda: 'Perdido', motivoPerda: extra.motivo, dataPerda: hoje, proximaAcaoEm: null };
    case 'reabrir': return { ...ir('Em negociação', hoje), statusVenda: 'Em processo' };
    case 'contato': {
      // Consulta e procedimento já têm data marcada: só registra que o contato foi feito
      if (ETAPAS_AGENDADAS.includes(lead.situacao)) return { dataUltimoContato: hoje };
      const { proximaEtapa, todasConcluidas } = avancarProximaEtapa(lead.situacao, lead.etapaPorSituacao?.[lead.situacao]);
      if (!todasConcluidas) {
        return {
          proximaAcaoEm: somarDias(hoje, intervalo(lead.situacao, proximaEtapa)),
          etapaPorSituacao: etapas(lead.situacao, proximaEtapa),
        };
      }
      if (lead.situacao === 'Nutrição') return { arquivadoEm: new Date().toISOString(), proximaAcaoEm: null };
      if (lead.situacao === 'Pós procedimento') return ir('Reativação', somarDias(hoje, DIAS_ATE_RETORNO));
      return ir('Nutrição', hoje);
    }
  }
}

/** Etapas que pedem uma data marcada */
export const ETAPAS_AGENDADAS: SituacaoLead[] = ['Consulta agendada', 'Procedimento agendado'];
export const DESTINO_PERDIDO = 'Perdido' as const;
export type Destino = SituacaoLead | typeof DESTINO_PERDIDO;
export const DESTINOS: Destino[] = [...TODAS_SITUACOES, DESTINO_PERDIDO];

/**
 * Movimento manual: leva o lead para a etapa escolhida e deixa tudo coerente
 * (cadência volta ao primeiro contato, data do próximo contato, status da venda).
 */
export function moverParaEtapa(
  lead: Lead, destino: Destino, hoje: string, extra: { data?: string; motivo?: string } = {}
): AtualizarLeadPayload {
  if (destino === DESTINO_PERDIDO) return aplicarResultado(lead, 'recusou', hoje, extra);
  const quando = extra.data || hoje;
  const base: AtualizarLeadPayload = {
    situacao: destino,
    proximaAcaoEm: quando,
    arquivadoEm: null,
    etapaPorSituacao: { ...(lead.etapaPorSituacao as Record<string, string>), [destino]: obterOpcoesCadenciaPorSituacao(destino)[0] || '' },
  };
  if (ETAPAS_AGENDADAS.includes(destino)) {
    Object.assign(base, { dataAgendamento: quando, statusConfirmacaoAgendamento: 'Agendada', lembrete24hEnviado: false });
  }
  if (destino === 'Procedimento agendado' || destino === 'Pós procedimento') base.statusVenda = 'Venda feita';
  else if (['Em captação', 'Em negociação', 'Consulta agendada', 'Pós consulta'].includes(destino) || lead.statusVenda === 'Perdido') base.statusVenda = 'Em processo';
  return base;
}
