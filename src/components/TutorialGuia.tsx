import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { SectionId, Lead } from '../types';
import { useCrm } from '../context/CrmContext';
import { useAuth } from '../context/AuthContext';
import { aplicarResultado, paraIso, somarDias, Resultado } from '../utils/jornada';

export const NOME_TUTORIAL = 'Paciente Tutorial (fictício)';
const CHAVE = 'oxy_tutorial_lead_id';

interface Passo {
  secao?: SectionId;
  alvo?: string; // seletor CSS; "{lead}" vira o cartão do paciente fictício
  titulo: string;
  texto: string;
  gestor?: boolean;
  acao?: { rotulo: string; feito: string };
}

const PASSOS: Passo[] = [
  { titulo: 'Bem-vindo ao OXY.crm', texto: 'Vamos acompanhar um paciente fictício do primeiro contato até o pós procedimento. Você faz um passo por tela e, no fim, ele é excluído.' },
  { alvo: '#main-sidebar', titulo: 'O menu', texto: 'Fica sempre à esquerda. Hoje e Cadastro rápido são os mais usados. As listas por etapa ficam em "Listas por etapa", e a gestão mais abaixo.' },
  { secao: 'cadastro_rapido', alvo: '#main-content-scroll form', titulo: 'Cadastro rápido', texto: 'Todo paciente novo entra por aqui: nome, telefone e de onde ele veio. Vamos cadastrar o paciente fictício.', acao: { rotulo: 'Cadastrar paciente fictício', feito: 'Cadastrado. Ele entrou em "Em captação".' } },
  { secao: 'hoje', alvo: '{lead}', titulo: 'Hoje', texto: 'Aqui aparece só quem precisa de contato hoje. O botão Mensagem mostra um texto pronto para o WhatsApp, que você pode editar. Depois do contato, marque o que aconteceu.', acao: { rotulo: 'Marcar: respondeu', feito: 'Ele respondeu e passou para "Em negociação".' } },
  { secao: 'em_negociacao', alvo: '{lead}', titulo: 'Em negociação', texto: 'Quem respondeu fica aqui até marcar a consulta. Sem resposta, o sistema avisa o próximo contato da cadência.', acao: { rotulo: 'Marcar: marcou consulta para amanhã', feito: 'Consulta marcada. Ele foi para "Consultas agendadas".' } },
  { secao: 'consulta_agendada', alvo: '{lead}', titulo: 'Consultas agendadas', texto: 'Acompanhe confirmações e o lembrete de 24 horas. No dia, marque se o paciente compareceu ou faltou.', acao: { rotulo: 'Marcar: compareceu', feito: 'Compareceu. Ele foi para "Pós consulta".' } },
  { secao: 'pos_consulta', alvo: '{lead}', titulo: 'Pós consulta', texto: 'Depois da avaliação, o contato é sobre o orçamento. Se fechar, você informa a data do procedimento.', acao: { rotulo: 'Marcar: fechou, procedimento em 7 dias', feito: 'Fechou. Ele foi para "Procedimento agendado".' } },
  { secao: 'procedimento_agendado', alvo: '{lead}', titulo: 'Procedimento agendado', texto: 'Mesma lógica da consulta: lembrete de 24 horas e, no dia, marcar se foi realizado.', acao: { rotulo: 'Marcar: realizado', feito: 'Realizado. Ele foi para "Pós procedimento".' } },
  { secao: 'pos_procedimento', alvo: '{lead}', titulo: 'Pós procedimento', texto: 'O acompanhamento confirma como o paciente está. Depois da cadência, ele volta a ser lembrado em cerca de 150 dias, em "Reativação".' },
  { secao: 'hoje', alvo: '{lead}', titulo: 'A ficha do paciente', texto: 'Tocar no nome abre a ficha: telefone, origem, observações e próximo passo. Vamos abrir a do paciente fictício.', acao: { rotulo: 'Abrir a ficha', feito: 'Ficha aberta. Feche pelo X quando terminar de olhar.' } },
  { secao: 'leads_perdidos', alvo: '#main-content-scroll', titulo: 'Leads perdidos e nutrição', texto: 'Quem recusa vai para "Leads perdidos", com o motivo. Quem esfria vai para "Nutrição", que mantém o contato sem pressão.' },
  { secao: 'funil_conversao', alvo: '#main-content-scroll', titulo: 'Funil de conversão', texto: 'Mostra quantos pacientes avançam de uma etapa para a outra. Serve para ver onde a equipe perde mais gente.' },
  { secao: 'configuracoes', alvo: '#main-content-scroll', gestor: true, titulo: 'Configurações e acessos', texto: 'Só o gestor vê estas telas. Em "Configurações" ficam logo e cores da clínica, e em "Controle de acessos", as pessoas da equipe e o que cada uma pode ver.' },
  { secao: 'hoje', titulo: 'Fim do tutorial', texto: 'Falta só limpar: o paciente fictício será excluído. Você pode refazer o tutorial quando quiser, na aba Tutorial.', acao: { rotulo: 'Excluir paciente fictício e concluir', feito: 'Excluído. Tudo limpo.' } },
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
    const atual = leadsRef.current.find((x) => x.id === l.id) || l;
    const atualizado = await atualizarLead(l.id, aplicarResultado(atual, r, paraIso(new Date()), extra));
    if (atualizado) leadRef.current = atualizado;
  }, [atualizarLead]);

  const executar = async () => {
    setOcupado(true); setErro('');
    const hoje = paraIso(new Date());
    try {
      switch (passo.titulo) {
        case 'Cadastro rápido': {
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
        case 'Hoje': await registrar('respondeu'); break;
        case 'Em negociação': await registrar('marcou', { data: somarDias(hoje, 1) }); break;
        case 'Consultas agendadas': await registrar('compareceu'); break;
        case 'Pós consulta': await registrar('fechou', { data: somarDias(hoje, 7) }); break;
        case 'Procedimento agendado': await registrar('realizado'); break;
        case 'A ficha do paciente': if (leadRef.current) abrirFichaLead(leadRef.current.id); break;
        case 'Fim do tutorial': await sair(); return;
      }
      setFeito(passo.acao!.feito);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.');
    } finally {
      setOcupado(false);
    }
  };

  const proximo = () => {
    if (passo.titulo === 'A ficha do paciente') fecharFichaLead();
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
        className={`fixed z-[70] left-3 right-3 sm:left-auto sm:right-6 sm:w-[380px] ${noTopo ? 'top-3 sm:top-20' : 'bottom-3 sm:bottom-6'} bg-white text-[#1A1A1A] rounded-2xl shadow-2xl border border-[var(--cor-borda)] p-4 sm:p-5 space-y-3`}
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
        <h3 className="text-lg font-bold">{passo.titulo}</h3>
        <p className="text-sm leading-relaxed">{passo.texto}</p>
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
