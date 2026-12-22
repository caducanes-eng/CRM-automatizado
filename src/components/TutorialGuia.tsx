import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SectionId, Lead, SituacaoLead } from '../types';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { aplicarResultado, paraIso, somarDias, Resultado } from '../utils/jornada';

export const NOME_TUTORIAL = 'Paciente Tutorial (fictício)';
const CHAVE = 'oxy_tutorial_lead_id';

interface Passo {
  id: string;
  secao?: SectionId;
  alvo?: string; // seletor CSS; "{lead}" vira o cartão do paciente fictício
  titulo: string;
  texto: string;
  regras?: [string, string][]; // [o que acontece, para onde o lead vai]
  gestor?: boolean;
  acao?: { rotulo: string; feito: string };
}

/** Trilha principal e desvios, para o usuário ver em que ponto o paciente está */
const TRILHA: SituacaoLead[] = ['Em captação', 'Em negociação', 'Consulta agendada', 'Pós consulta', 'Procedimento agendado', 'Pós procedimento'];
const DESVIOS: SituacaoLead[] = ['Nutrição', 'Reativação'];

const PASSOS: Passo[] = [
  { id: 'mapa', titulo: 'A lógica do funil', texto: 'Todo paciente está em uma etapa e tem uma próxima ação com data. O sistema só pede contato no dia certo, e o que você marca decide para onde ele vai. Vamos seguir um paciente fictício por todos os caminhos.' },
  { id: 'entrada', secao: 'cadastro_rapido', alvo: '#main-content-scroll form', titulo: 'Como o lead entra', texto: 'Todo contato novo nasce em Em captação, no Contato 1. O objetivo desta etapa é uma só: fazer a pessoa responder.', acao: { rotulo: 'Cadastrar o paciente fictício', feito: 'Cadastrado. Próxima ação: Contato 1, hoje.' } },
  { id: 'sem-resposta', secao: 'em_captacao', alvo: '{lead}', titulo: 'Captação: você fez o contato', texto: 'A cadência tem 5 contatos, nos dias 1, 3, 5, 9 e 17. Cada vez que você faz o contato, marque "Contato feito" e o sistema agenda o próximo, sem esperar o lead reagir.', regras: [['Contato feito', 'fica no histórico e o próximo contato da cadência é agendado. Continua em captação.'], ['Respondeu', 'vai para Em negociação.'], ['Recusou', 'vai para Leads perdidos, com o motivo.']], acao: { rotulo: 'Marcar: contato feito', feito: 'Foi para o Contato 2, daqui a 2 dias. Continua em captação.' } },
  { id: 'nunca-responde', secao: 'em_captacao', alvo: '{lead}', titulo: 'E se ela nunca reagir?', texto: 'Esgotados os 5 contatos, o lead sai da captação e vai para Nutrição: contatos mais espaçados e leves, por cerca de 60 dias. Sem resposta até o fim, ele é arquivado. Ninguém fica parado sem data.', acao: { rotulo: 'Simular os contatos restantes', feito: 'Os 5 contatos acabaram. Ele foi para Nutrição.' } },
  { id: 'nutricao', secao: 'nutricao', alvo: '{lead}', titulo: 'Nutrição: ela voltou a falar', texto: 'Quem está em Nutrição pode voltar ao fluxo principal a qualquer momento. Se responder, o lead retoma de Em negociação, sem recomeçar a captação.', regras: [['Respondeu', 'volta para Em negociação.'], ['Contato feito', 'segue a cadência de nutrição e, no fim, é arquivado.']], acao: { rotulo: 'Marcar: respondeu', feito: 'Voltou para Em negociação.' } },
  { id: 'negociacao', secao: 'em_negociacao', alvo: '{lead}', titulo: 'Negociação: marcar a consulta', texto: 'Quem respondeu fica aqui até ter uma consulta marcada. O contato serve para tirar dúvidas e oferecer horário.', regras: [['Marcou consulta', 'o sistema pede a data e vai para Consulta agendada.'], ['Contato feito', 'mesma cadência de 5 contatos e, no fim, Nutrição.'], ['Recusou', 'vai para Leads perdidos, com o motivo.']], acao: { rotulo: 'Marcar: consulta para amanhã', feito: 'Consulta marcada para amanhã. Foi para Consulta agendada.' } },
  { id: 'consulta', secao: 'consulta_agendada', alvo: '{lead}', titulo: 'Consulta agendada: esperar a data', texto: 'O lead fica parado até o dia. 24 horas antes, o sistema sugere o lembrete. No dia, ele aparece em Hoje para você registrar o que aconteceu.', regras: [['Compareceu', 'vai para Pós consulta.'], ['Faltou', 'volta para Em negociação, hoje, para remarcar.']], acao: { rotulo: 'Marcar: compareceu', feito: 'Compareceu. Foi para Pós consulta.' } },
  { id: 'pos-consulta', secao: 'pos_consulta', alvo: '{lead}', titulo: 'Pós consulta: fechar o orçamento', texto: 'Depois da avaliação, o foco é a decisão. A cadência também é de 5 contatos.', regras: [['Fechou', 'o sistema pede a data do procedimento, registra a venda e vai para Procedimento agendado.'], ['Contato feito', 'próximo contato e, no fim, Nutrição.'], ['Recusou', 'vai para Leads perdidos, com o motivo.']], acao: { rotulo: 'Marcar: fechou, procedimento em 7 dias', feito: 'Venda registrada. Foi para Procedimento agendado.' } },
  { id: 'procedimento', secao: 'procedimento_agendado', alvo: '{lead}', titulo: 'Procedimento agendado', texto: 'Funciona como a consulta: espera a data, com lembrete 24 horas antes.', regras: [['Realizado', 'vai para Pós procedimento.'], ['Faltou', 'o sistema pede nova data e ele continua em Procedimento agendado.']], acao: { rotulo: 'Marcar: realizado', feito: 'Realizado. Foi para Pós procedimento.' } },
  { id: 'pos-procedimento', secao: 'pos_procedimento', alvo: '{lead}', titulo: 'Pós procedimento e retorno', texto: 'São 4 contatos, nos dias 1, 7, 15 e 29, e o último confirma o retorno. Depois disso o paciente vai para Reativação e só volta à fila em cerca de 150 dias, quando é hora de chamá-lo de novo. O ciclo recomeça.', acao: { rotulo: 'Concluir os contatos do pós', feito: 'Foi para Reativação. Volta à fila em 150 dias.' } },
  { id: 'mover', secao: 'reativacao', alvo: '[data-tut="mover-ficha"]', titulo: 'Quando o caso foge do roteiro', texto: 'Na ficha do paciente, e também em cada cartão, o botão "Mover etapa" leva o lead para qualquer etapa, ou para Perdido. O sistema acerta sozinho a data e a cadência, e todo movimento tem Desfazer.', acao: { rotulo: 'Abrir a ficha do paciente', feito: 'Ficha aberta. Olhe o botão "Mover etapa" e depois toque em Próximo.' } },
  { id: 'acompanhar', secao: 'hoje', alvo: '[data-tut="filas"]', titulo: 'Onde acompanhar tudo', texto: 'Em Hoje, "Para hoje" tem quem precisa de contato agora, "Próximos" quem tem data futura, "Parados" quem passou de 30 dias sem ação e "Arquivados" quem encerrou a nutrição. Os quadros de etapa filtram a fila: toque em um para ver só aquela etapa.' },
  { id: 'funil', secao: 'funil_conversao', alvo: '#main-content-scroll', titulo: 'Funil de conversão', texto: 'Mostra quantos leads passam de uma etapa para a próxima. Onde o número cai mais é onde a equipe mais perde gente.' },
  { id: 'fim', secao: 'hoje', titulo: 'Resumo da lógica', texto: 'Falta limpar: o paciente fictício será excluído. Para revisar, é só voltar à aba Tutorial.', regras: [['Respondeu, compareceu, fechou, realizado', 'o lead avança para a próxima etapa.'], ['Contato feito', 'cadência; esgotada sem reação, vai para Nutrição.'], ['Recusou', 'vai para Leads perdidos e pode ser reaberto.'], ['Faltou', 'volta a agendar, sem perder o paciente.']], acao: { rotulo: 'Excluir paciente fictício e concluir', feito: 'Excluído. Tudo limpo.' } },
];

interface Props {
  ativo: boolean;
  onSair: () => void;
  irPara: (id: SectionId) => void;
}

interface Retangulo { top: number; left: number; width: number; height: number }

export const TutorialGuia: React.FC<Props> = ({ ativo, onSair, irPara }) => {
  const { leads, criarLead, atualizarLead, excluirLead, abrirFichaLead, fecharFichaLead } = useCrm();
  const { isGestor } = useAuth();
  const passos = PASSOS.filter((p) => !p.gestor || isGestor);
  const [i, setI] = useState(0);
  const [feito, setFeito] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [ret, setRet] = useState<Retangulo | null>(null);
  const leadRef = useRef<Lead | null>(null);
  const leadsRef = useRef(leads);
  leadsRef.current = leads;
  const tentados = useRef<Set<string>>(new Set());

  const passo = passos[i];
  const atual = leadRef.current ? (leads.find((l) => l.id === leadRef.current!.id)?.situacao ?? leadRef.current.situacao) : null;
  const ultimo = i === passos.length - 1;

  // Remove paciente fictício que ficou para trás (aba fechada no meio do tutorial)
  useEffect(() => {
    if (ativo) return;
    let meu = '';
    try { meu = localStorage.getItem(CHAVE) || ''; } catch { /* sem armazenamento */ }
    leads.forEach((l) => {
      if (l.nome !== NOME_TUTORIAL || tentados.current.has(l.id)) return;
      const idade = Date.now() - new Date(l.created_at || 0).getTime();
      if (l.id === meu || idade > 2 * 3600_000) {
        tentados.current.add(l.id);
        excluirLead(l.id, true).then(() => { try { localStorage.removeItem(CHAVE); } catch { /* ok */ } });
      }
    });
  }, [ativo, leads, excluirLead]);

  // Começa do zero a cada abertura
  useEffect(() => {
    if (ativo) { setI(0); setFeito(null); setErro(''); leadRef.current = null; }
  }, [ativo]);

  // Navega para a tela do passo
  useEffect(() => {
    if (ativo && passo?.secao) irPara(passo.secao);
  }, [ativo, i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Acompanha a posição do destaque
  useEffect(() => {
    if (!ativo || !passo?.alvo) { setRet(null); return; }
    const seletor = passo.alvo.replace('{lead}', `[data-lead-id="${leadRef.current?.id ?? '-'}"]`);
    let rolou = false;
    const medir = () => {
      const el = document.querySelector(seletor) as HTMLElement | null;
      if (!el) { setRet(null); return; }
      if (!rolou) { rolou = true; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.right < 0 || r.left > window.innerWidth) { setRet(null); return; }
      setRet({ top: r.top - 6, left: r.left - 6, width: r.width + 12, height: Math.min(r.height, window.innerHeight * 0.8) + 12 });
    };
    medir();
    const t = setInterval(medir, 400);
    return () => clearInterval(t);
  }, [ativo, i, feito, passo, leads]);

  const sair = useCallback(async () => {
    const l = leadRef.current;
    fecharFichaLead();
    if (l) await excluirLead(l.id, true);
    try { localStorage.removeItem(CHAVE); } catch { /* ok */ }
    leadRef.current = null;
    onSair();
  }, [excluirLead, fecharFichaLead, onSair]);

  const registrar = useCallback(async (r: Resultado, extra: { data?: string } = {}) => {
    const l = leadRef.current;
    if (!l) throw new Error('Paciente fictício não encontrado.');
    const atualizado = await atualizarLead(l.id, aplicarResultado(l, r, paraIso(new Date()), extra));
    if (!atualizado) throw new Error('Não foi possível salvar. Tente de novo.');
    leadRef.current = atualizado;
  }, [atualizarLead]);

  // Marca "sem resposta" até o lead sair da etapa (fim da cadência)
  const registrarAteSair = useCallback(async (etapa: SituacaoLead) => {
    for (let n = 0; n < 15 && leadRef.current?.situacao === etapa; n++) await registrar('contato');
  }, [registrar]);

  const executar = async () => {
    setOcupado(true); setErro('');
    const hoje = paraIso(new Date());
    try {
      switch (passo.id) {
        case 'entrada': {
          const novo = await criarLead({
            nome: NOME_TUTORIAL, situacao: 'Em captação', interesse: 'Exemplo do tutorial',
            possivelValor: 0, ficha: { telefone: '', origemLead: 'WhatsApp', observacoes: 'Criado pelo tutorial. Será excluído no fim.' },
          });
          leadRef.current = novo;
          try { localStorage.setItem(CHAVE, novo.id); } catch { /* ok */ }
          const marcado = await atualizarLead(novo.id, { proximaAcaoEm: hoje });
          if (marcado) leadRef.current = marcado;
          break;
        }
        case 'sem-resposta': await registrar('contato'); break;
        case 'nunca-responde': await registrarAteSair('Em captação'); break;
        case 'nutricao': await registrar('respondeu'); break;
        case 'negociacao': await registrar('marcou', { data: somarDias(hoje, 1) }); break;
        case 'consulta': await registrar('compareceu'); break;
        case 'pos-consulta': await registrar('fechou', { data: somarDias(hoje, 7) }); break;
        case 'procedimento': await registrar('realizado'); break;
        case 'pos-procedimento': await registrarAteSair('Pós procedimento'); break;
        case 'mover': if (leadRef.current) abrirFichaLead(leadRef.current.id); break;
        case 'fim': await sair(); return;
      }
      setFeito(passo.acao!.feito);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  };

  const proximo = () => {
    if (passo.id === 'mover') fecharFichaLead();
    setFeito(null); setErro('');
    setI((v) => Math.min(v + 1, passos.length - 1));
  };

  if (!ativo || !passo) return null;
  const precisaAcao = !!passo.acao && !feito;
  // O cartão sai da frente do destaque quando ele está na metade de baixo da tela
  const noTopo = !!ret && ret.top + ret.height / 2 > window.innerHeight * 0.5;

  return (
    <>
      {ret && (
        <div
          aria-hidden="true"
          className="fixed z-[60] rounded-xl pointer-events-none transition-all duration-300"
          style={{ ...ret, boxShadow: '0 0 0 3px var(--cor-secundaria), 0 0 0 9999px rgba(20,8,10,0.55)' }}
        />
      )}
      <section
        id="tutorial-cartao"
        role="dialog"
        aria-label="Tutorial"
        className={`fixed z-[70] left-3 right-3 sm:left-auto sm:right-6 sm:w-[380px] ${noTopo ? 'top-3 sm:top-20' : 'bottom-3 sm:bottom-6'} bg-white text-[#1A1A1A] rounded-2xl shadow-2xl border border-[var(--cor-borda)] p-4 sm:p-5 space-y-3 max-h-[85vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-black/10" role="progressbar" aria-valuemin={1} aria-valuemax={passos.length} aria-valuenow={i + 1}>
            <div className="h-full rounded-full bg-[var(--cor-primaria)] transition-all" style={{ width: `${((i + 1) / passos.length) * 100}%` }} />
          </div>
          <span className="text-xs font-semibold opacity-70">{i + 1} de {passos.length}</span>
          <button type="button" onClick={sair} aria-label="Sair do tutorial" title="Sair do tutorial" className="p-1 rounded-md hover:bg-black/5 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {atual && (
          <ol aria-label="Etapa atual do paciente fictício" className="flex flex-wrap gap-1">
            {[...TRILHA, ...DESVIOS].map((e) => (
              <li key={e} aria-current={e === atual ? 'step' : undefined}
                className={`text-[11px] leading-5 px-2 rounded-full border ${e === atual ? 'bg-[var(--cor-primaria)] border-[var(--cor-primaria)] text-white font-semibold' : 'border-black/15 opacity-60'}`}>
                {e}
              </li>
            ))}
          </ol>
        )}
        <h3 className="text-lg font-bold">{passo.titulo}</h3>
        <p className="text-sm leading-relaxed">{passo.texto}</p>
        {passo.regras && (
          <ul className="text-sm space-y-1 rounded-lg bg-black/[0.04] p-3">
            {passo.regras.map(([se, entao]) => <li key={se}><strong>{se}:</strong> {entao}</li>)}
          </ul>
        )}
        {feito && <p role="status" className="text-sm font-semibold text-[var(--cor-primaria)]">{feito}</p>}
        {erro && <p role="alert" className="text-sm font-semibold text-red-700">{erro}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button type="button" onClick={sair} className="text-sm underline opacity-70 cursor-pointer">Sair e excluir o paciente fictício</button>
          {precisaAcao ? (
            <button id="btn-tutorial-acao" type="button" onClick={executar} disabled={ocupado} className="px-4 py-2 rounded-lg bg-[var(--cor-primaria)] text-white text-sm font-semibold cursor-pointer disabled:opacity-60">
              {ocupado ? 'Aguarde…' : passo.acao!.rotulo}
            </button>
          ) : ultimo ? null : (
            <button id="btn-tutorial-proximo" type="button" onClick={proximo} className="px-4 py-2 rounded-lg bg-[var(--cor-primaria)] text-white text-sm font-semibold cursor-pointer">
              {i === 0 ? 'Começar' : 'Próximo'}
            </button>
          )}
        </div>
      </section>
    </>
  );
};
