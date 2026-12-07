import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  User,
  ExternalLink,
  ChevronRight,
  X,
  CheckCircle2,
  Clock,
  UserX,
  Filter,
  FileSpreadsheet,
  Download,
  Upload,
  UserPlus,
  RotateCcw,
  Sliders,
  Calendar,
  AlertCircle,
  TrendingUp,
  AlertTriangle,
  Sparkles,
  BookOpen,
  Copy,
  Check,
  MessageSquare,
  Lightbulb,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Info,
  Edit3,
} from 'lucide-react';
import { useCrm } from '../context/CrmContext';
import { useEmpresa } from '../context/EmpresaContext';
import { obterCoresSidebarCompletas } from '../utils/estetica';
import {
  Lead,
  SituacaoLead,
  StatusVenda,
  TODAS_SITUACOES,
  TODOS_STATUS_VENDA,
} from '../types';
import { formatarMoeda, formatarDataBR } from '../utils/formatters';
import {
  calcularDiasCorridos,
  calcularEtapaEsperada,
  calcularStatusCadencia,
  verificarSeDeveContatarHoje,
  obterDataEntradaEfetiva,
  StatusCadencia,
  obterOpcoesCadenciaPorSituacao,
  obterProximaEtapa,
  avancarProximaEtapa,
  reiniciarCadencia,
  verificarSeTodasEtapasConcluidas,
  ETAPAS_CONCLUIDAS_LABEL,
} from '../utils/cadencia';
import {
  obterIntencaoDaEtapa,
  GUIA_INTENCOES_OFICIAL,
  IntencaoMensagem,
} from '../utils/guiaIntencoes';
import { ImportExportModal } from './ImportExportModal';

interface LeadTableViewProps {
  onOpenFicha?: (leadId: string) => void;
  onOpenNovoPaciente?: () => void;
}

type SortField =
  | 'nome'
  | 'situacao'
  | 'etapa'
  | 'interesse'
  | 'possivelValor'
  | 'totalComprado'
  | 'statusVenda'
  | 'dataEntrada'
  | 'responsavel';

type SortDirection = 'asc' | 'desc';

interface ColumnConfig {
  key: string;
  label: string;
  defaultWidth: number;
  minWidth: number;
  align?: 'left' | 'right' | 'center';
  sortField?: SortField;
}

export const COLUNAS_TABELA_LEADS: ColumnConfig[] = [
  { key: 'nome', label: 'Paciente', defaultWidth: 220, minWidth: 140, sortField: 'nome' },
  { key: 'situacao', label: 'Situação', defaultWidth: 170, minWidth: 130, sortField: 'situacao' },
  { key: 'etapa', label: 'Etapa atual', defaultWidth: 170, minWidth: 120, sortField: 'etapa' },
  { key: 'interesse', label: 'Interesse', defaultWidth: 170, minWidth: 110, sortField: 'interesse' },
  { key: 'possivelValor', label: 'Possível Valor', defaultWidth: 130, minWidth: 100, align: 'right', sortField: 'possivelValor' },
  { key: 'totalComprado', label: 'Total Realizado', defaultWidth: 130, minWidth: 100, align: 'right', sortField: 'totalComprado' },
  { key: 'statusVenda', label: 'Status', defaultWidth: 130, minWidth: 105, sortField: 'statusVenda' },
  { key: 'dataEntrada', label: 'Entrada', defaultWidth: 110, minWidth: 90, sortField: 'dataEntrada' },
  { key: 'responsavel', label: 'Responsável', defaultWidth: 140, minWidth: 110, sortField: 'responsavel' },
  { key: 'acoes', label: 'Ficha', defaultWidth: 85, minWidth: 70, align: 'center' },
];

const STORAGE_KEY_COL_WIDTHS = 'crm_leads_col_widths_v2';

// Helper de estilos neutros elegantes com alto contraste para Status da Venda
export function getStatusVendaEstilo(status: StatusVenda | string) {
  switch (status) {
    case 'Venda feita':
      return {
        badge: 'bg-[#EBF3EE] text-[#1E4D30] border-[#BCD6C6]',
        dot: 'bg-[#2E6F47]',
        borderLeft: 'border-l-[#2E6F47]',
        hoverBg: 'hover:bg-[#F2F8F4]',
        label: 'Venda feita',
      };
    case 'Perdido':
      return {
        badge: 'bg-[#F5EEED] text-[#7A322C] border-[#DAC0BD]',
        dot: 'bg-[#9C433B]',
        borderLeft: 'border-l-[#9C433B]',
        hoverBg: 'hover:bg-[#FAF2F1]',
        label: 'Perdido',
      };
    case 'Em processo':
    default:
      return {
        badge: 'bg-[#F5EFEB] text-[var(--cor-primaria)] border-[#D9CDBF]',
        dot: 'bg-[var(--cor-secundaria)]',
        borderLeft: 'border-l-[#8A6142]',
        hoverBg: 'hover:bg-[#FAF6F2]',
        label: 'Em processo',
      };
  }
}

// Helper de estilos neutros distintos com alto contraste para Situações do Lead
export function getSituacaoEstilo(situacao: SituacaoLead | string) {
  switch (situacao) {
    case 'Em captação':
      return 'bg-[#FAF2EB] text-[#6B3E1F] border-[#E4D0BF]';
    case 'Em negociação':
      return 'bg-[#FDF6ED] text-[#7A4B1D] border-[#E8D4BE]';
    case 'Consulta agendada':
      return 'bg-[#EEF4F7] text-[#1E4A5C] border-[#C4D8E2]';
    case 'Pós consulta':
      return 'bg-[#FAF5EA] text-[#5E461A] border-[#E4D6BD]';
    case 'Procedimento agendado':
      return 'bg-[#F3EEF7] text-[#492F66] border-[#D5C7E2]';
    case 'Pós procedimento':
      return 'bg-[#EDF6F1] text-[#1D4D36] border-[#C0DFCC]';
    case 'Reativação':
      return 'bg-[#F6F2EB] text-[#523F27] border-[#DACDC0]';
    case 'Nutrição':
      return 'bg-[#F2F6ED] text-[#344D1E] border-[#CFDEC0]';
    default:
      return 'bg-white text-[var(--cor-texto)] border-[var(--cor-borda)]';
  }
}

export const LeadTableView: React.FC<LeadTableViewProps> = ({ onOpenFicha, onOpenNovoPaciente }) => {
  const { leads, compras, atualizarLead, abrirFichaLead, definirEtapaPorSituacao } = useCrm();
  const { config } = useEmpresa();

  // Modal de confirmação de etapa realizada: "Etapa realizada? Concluída ou cancelar"
  const [modalEtapaLead, setModalEtapaLead] = useState<Lead | null>(null);
  const [abaModalEtapa, setAbaModalEtapa] = useState<'avanco' | 'manual'>('avanco');
  const [etapaManualSelecionada, setEtapaManualSelecionada] = useState<string>('');
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [copiadoMensagem, setCopiadoMensagem] = useState<boolean>(false);
  const [mostrarGuiaCompleto, setMostrarGuiaCompleto] = useState<boolean>(false);

  // Cores dinâmicas selecionadas para a barra lateral / navegação
  const cores = useMemo(() => obterCoresSidebarCompletas(config.estetica), [config.estetica]);

  const handleOpenFichaClick = (leadId: string) => {
    if (onOpenFicha) {
      onOpenFicha(leadId);
    } else {
      abrirFichaLead(leadId);
    }
  };

  // Abrir caixa de confirmação da etapa ao clicar na célula da coluna
  const handleAbrirModalEtapa = (lead: Lead) => {
    const isSemAcompanhamento =
      lead.situacao === 'Consulta agendada' || lead.situacao === 'Procedimento agendado';
    if (isSemAcompanhamento) return;
    setModalEtapaLead(lead);
    const etapaAtual = lead.etapaPorSituacao?.[lead.situacao] || obterProximaEtapa(lead.situacao, lead.etapaPorSituacao?.[lead.situacao]);
    setEtapaManualSelecionada(etapaAtual);
    setAbaModalEtapa('avanco');
  };

  // Concluir etapa da paciente e avançar automaticamente
  const handleConcluirEtapaLead = async () => {
    if (!modalEtapaLead) return;
    const leadAtual = leads.find((l) => l.id === modalEtapaLead.id) || modalEtapaLead;
    const situacao = leadAtual.situacao;
    const etapaArmazenada = leadAtual.etapaPorSituacao?.[situacao];
    const res = avancarProximaEtapa(situacao, etapaArmazenada);
    await definirEtapaPorSituacao(leadAtual.id, situacao, res.proximaEtapa);
    setModalEtapaLead(null);
    setFeedbackToast(
      res.todasConcluidas
        ? `Todas as etapas da cadência concluídas para ${leadAtual.nome}!`
        : `Etapa concluída para ${leadAtual.nome}! Próximo passo: ${res.proximaEtapa}`
    );
    setTimeout(() => setFeedbackToast(null), 3200);
  };

  // Salvar etapa selecionada manualmente pelo usuário
  const handleSalvarEtapaManualLead = async () => {
    if (!modalEtapaLead || !etapaManualSelecionada) return;
    const leadAtual = leads.find((l) => l.id === modalEtapaLead.id) || modalEtapaLead;
    const situacao = leadAtual.situacao;
    await definirEtapaPorSituacao(leadAtual.id, situacao, etapaManualSelecionada);
    setModalEtapaLead(null);
    setFeedbackToast(`Etapa de ${leadAtual.nome} alterada para: ${etapaManualSelecionada}`);
    setTimeout(() => setFeedbackToast(null), 3200);
  };

  // Reiniciar sequência de cadência se necessário
  const handleReiniciarCadenciaLead = async () => {
    if (!modalEtapaLead) return;
    const leadAtual = leads.find((l) => l.id === modalEtapaLead.id) || modalEtapaLead;
    const situacao = leadAtual.situacao;
    const primeira = reiniciarCadencia(situacao);
    await definirEtapaPorSituacao(leadAtual.id, situacao, primeira);
    setModalEtapaLead(null);
    setFeedbackToast(`Cadência reiniciada para ${leadAtual.nome}.`);
    setTimeout(() => setFeedbackToast(null), 3200);
  };

  // Estados de Filtro
  const [busca, setBusca] = useState('');
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todos');
  const [filtroStatusVenda, setFiltroStatusVenda] = useState<string>('todos');
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);

  // Larguras das colunas estilo planilha com persistência no LocalStorage
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(() => {
    const defaults = COLUNAS_TABELA_LEADS.reduce(
      (acc, col) => ({ ...acc, [col.key]: col.defaultWidth }),
      {} as Record<string, number>
    );
    try {
      const saved = localStorage.getItem(STORAGE_KEY_COL_WIDTHS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          return { ...defaults, ...parsed };
        }
      }
    } catch (e) {
      console.warn('Erro ao ler larguras das colunas:', e);
    }
    return defaults;
  });

  // Estado de redimensionamento ativo
  const [resizingCol, setResizingCol] = useState<string | null>(null);
  const dragInfoRef = useRef<{
    colKey: string;
    startX: number;
    startWidth: number;
    minWidth: number;
  } | null>(null);

  // Manipulador de início de redimensionamento (arrastar borda da coluna)
  const handleMouseDownResize = useCallback(
    (colKey: string, minWidth: number, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const currentWidth = columnWidths[colKey] || minWidth || 100;
      dragInfoRef.current = {
        colKey,
        startX: e.clientX,
        startWidth: currentWidth,
        minWidth,
      };
      setResizingCol(colKey);

      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!dragInfoRef.current) return;
        const { colKey: key, startX, startWidth: sWidth, minWidth: mWidth } = dragInfoRef.current;
        const deltaX = moveEvent.clientX - startX;
        const newWidth = Math.max(mWidth, Math.round(sWidth + deltaX));

        setColumnWidths((prev) => ({
          ...prev,
          [key]: newWidth,
        }));
      };

      const handleMouseUp = () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        setResizingCol(null);
        dragInfoRef.current = null;

        // Persiste as larguras finais no localStorage
        setColumnWidths((prev) => {
          try {
            localStorage.setItem(STORAGE_KEY_COL_WIDTHS, JSON.stringify(prev));
          } catch (err) {
            console.warn(err);
          }
          return prev;
        });
      };

      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
    },
    [columnWidths]
  );

  // Redefinir largura de uma coluna específica com duplo clique
  const handleDoubleClickReset = useCallback((colKey: string, defaultWidth: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setColumnWidths((prev) => {
      const next = { ...prev, [colKey]: defaultWidth };
      try {
        localStorage.setItem(STORAGE_KEY_COL_WIDTHS, JSON.stringify(next));
      } catch (err) {
        console.warn(err);
      }
      return next;
    });
  }, []);

  // Redefinir todas as larguras para o padrão
  const handleResetarTodasLarguras = useCallback(() => {
    const defaults = COLUNAS_TABELA_LEADS.reduce(
      (acc, col) => ({ ...acc, [col.key]: col.defaultWidth }),
      {} as Record<string, number>
    );
    setColumnWidths(defaults);
    try {
      localStorage.removeItem(STORAGE_KEY_COL_WIDTHS);
    } catch (e) {
      console.warn(e);
    }
  }, []);

  // Largura total calculada da tabela
  const totalTableWidth = useMemo(() => {
    return COLUNAS_TABELA_LEADS.reduce(
      (acc, col) => acc + (columnWidths[col.key] || col.defaultWidth),
      0
    );
  }, [columnWidths]);

  // Contagens rápidas de status para os botões de filtro
  const contagensStatus = useMemo(() => {
    const total = leads.filter((l) => !l.deleted_at).length;
    const emProcesso = leads.filter((l) => !l.deleted_at && l.statusVenda === 'Em processo').length;
    const vendaFeita = leads.filter((l) => !l.deleted_at && l.statusVenda === 'Venda feita').length;
    const perdido = leads.filter((l) => !l.deleted_at && l.statusVenda === 'Perdido').length;
    return { total, emProcesso, vendaFeita, perdido };
  }, [leads]);

  // Contagens e cálculos de cadência para todos os leads
  const [filtroCadencia, setFiltroCadencia] = useState<
    'todos' | 'contatar_hoje' | 'em_dia' | 'atrasados' | 'adiantados' | 'sem_etapa'
  >('todos');

  const leadsComCadencia = useMemo(() => {
    return leads.map((lead) => {
      const dataEntradaEfetiva = obterDataEntradaEfetiva(lead);
      const diasCorridos = calcularDiasCorridos(dataEntradaEfetiva);
      const etapaAtual = lead.etapaPorSituacao?.[lead.situacao] || '';
      const etapaEsperada = calcularEtapaEsperada(lead.situacao, diasCorridos);
      const statusCadencia = calcularStatusCadencia(lead.situacao, etapaAtual, etapaEsperada);
      const dataUltimoContatoEfetiva =
        lead.dataUltimoContatoPorSituacao?.[lead.situacao] || lead.dataUltimoContato;
      const deveContatarHoje = verificarSeDeveContatarHoje(
        lead.situacao,
        diasCorridos,
        statusCadencia,
        etapaAtual,
        dataUltimoContatoEfetiva,
        lead.dataUltimaAcao
      );

      return {
        ...lead,
        diasCorridos,
        etapaAtual,
        etapaEsperada,
        statusCadencia,
        deveContatarHoje,
      };
    });
  }, [leads]);

  const contagensCadencia = useMemo(() => {
    const validos = leadsComCadencia.filter((l) => !l.deleted_at);
    const total = validos.length;
    const contatarHoje = validos.filter((l) => l.deveContatarHoje).length;
    const emDia = validos.filter((l) => l.statusCadencia === 'Em dia').length;
    const atrasados = validos.filter((l) => l.statusCadencia === 'Atrasado').length;
    const adiantados = validos.filter((l) => l.statusCadencia === 'Adiantado').length;
    const semEtapa = validos.filter((l) => l.statusCadencia === 'Sem etapa selecionada').length;

    return { total, contatarHoje, emDia, atrasados, adiantados, semEtapa };
  }, [leadsComCadencia]);

  // Estados de Ordenação
  const [sortField, setSortField] = useState<SortField>('dataEntrada');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  // Mapear total comprado por LeadId para performance
  const totaisCompradosMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const compra of compras) {
      if (!compra.deleted_at) {
        const atual = map.get(compra.leadId) || 0;
        map.set(compra.leadId, atual + (compra.valor || 0));
      }
    }
    return map;
  }, [compras]);

  // Função para obter a próxima etapa calculada para um lead
  const obterEtapaExibida = (lead: Lead): string => {
    if (lead.situacao === 'Consulta agendada' || lead.situacao === 'Procedimento agendado') {
      return '-';
    }
    const etapaArmazenada = lead.etapaPorSituacao?.[lead.situacao];
    return obterProximaEtapa(lead.situacao, etapaArmazenada);
  };

  // Alternar ordenação
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Mudança rápida de situação na própria tabela
  const handleTrocaSituacao = (leadId: string, novaSituacao: SituacaoLead) => {
    atualizarLead(leadId, { situacao: novaSituacao });
  };

  // Filtragem e Ordenação
  const leadsFiltradosEOrdenados = useMemo(() => {
    return leadsComCadencia
      .filter((lead) => {
        // Filtro por busca de texto
        if (busca.trim()) {
          const termo = busca.toLowerCase();
          const matchNome = lead.nome.toLowerCase().includes(termo);
          const matchInteresse = lead.interesse?.toLowerCase().includes(termo);
          const matchResponsavel = lead.responsavel?.toLowerCase().includes(termo);
          if (!matchNome && !matchInteresse && !matchResponsavel) return false;
        }

        // Filtro por Situação
        if (filtroSituacao !== 'todos' && lead.situacao !== filtroSituacao) {
          return false;
        }

        // Filtro por Status da Venda
        if (filtroStatusVenda !== 'todos' && lead.statusVenda !== filtroStatusVenda) {
          return false;
        }

        // Filtro por Cadência (Contatar hoje / Em dia / Atrasados / Adiantados / Sem etapa)
        if (filtroCadencia !== 'todos') {
          if (filtroCadencia === 'contatar_hoje' && !lead.deveContatarHoje) {
            return false;
          }
          if (filtroCadencia === 'em_dia' && lead.statusCadencia !== 'Em dia') {
            return false;
          }
          if (filtroCadencia === 'atrasados' && lead.statusCadencia !== 'Atrasado') {
            return false;
          }
          if (filtroCadencia === 'adiantados' && lead.statusCadencia !== 'Adiantado') {
            return false;
          }
          if (filtroCadencia === 'sem_etapa' && lead.statusCadencia !== 'Sem etapa selecionada') {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        let valA: any = '';
        let valB: any = '';

        switch (sortField) {
          case 'nome':
            valA = a.nome.toLowerCase();
            valB = b.nome.toLowerCase();
            break;
          case 'situacao':
            valA = a.situacao.toLowerCase();
            valB = b.situacao.toLowerCase();
            break;
          case 'etapa':
            valA = obterEtapaExibida(a).toLowerCase();
            valB = obterEtapaExibida(b).toLowerCase();
            break;
          case 'interesse':
            valA = (a.interesse || '').toLowerCase();
            valB = (b.interesse || '').toLowerCase();
            break;
          case 'possivelValor':
            valA = a.possivelValor || 0;
            valB = b.possivelValor || 0;
            break;
          case 'totalComprado':
            valA = totaisCompradosMap.get(a.id) || 0;
            valB = totaisCompradosMap.get(b.id) || 0;
            break;
          case 'statusVenda':
            valA = a.statusVenda;
            valB = b.statusVenda;
            break;
          case 'dataEntrada':
            valA = a.dataEntrada;
            valB = b.dataEntrada;
            break;
          case 'responsavel':
            valA = a.responsavel.toLowerCase();
            valB = b.responsavel.toLowerCase();
            break;
          default:
            return 0;
        }

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [leadsComCadencia, busca, filtroSituacao, filtroStatusVenda, filtroCadencia, sortField, sortDirection, totaisCompradosMap]);

  // Render do indicador de ordenação de alto contraste
  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return (
        <ArrowUpDown
          className="w-3 h-3 opacity-40 group-hover:opacity-100 transition-opacity shrink-0 text-white/70"
        />
      );
    }
    return sortDirection === 'asc' ? (
      <ArrowUp
        className="w-3 h-3 shrink-0 font-bold text-white"
      />
    ) : (
      <ArrowDown
        className="w-3 h-3 shrink-0 font-bold text-white"
      />
    );
  };

  return (
    <div id="bloco-tabela-leads" className="bg-white rounded-lg border border-[var(--cor-borda)] shadow-xs overflow-hidden">
      {/* Indicadores Rápidos de Cadência e Contato */}
      <div className="p-4 sm:p-5 border-b border-[var(--cor-borda)] bg-[#FAF8F5]/60">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* Contatar Hoje */}
          <button
            id="card-filtro-leads-contatar-hoje"
            type="button"
            onClick={() =>
              setFiltroCadencia(filtroCadencia === 'contatar_hoje' ? 'todos' : 'contatar_hoje')
            }
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              filtroCadencia === 'contatar_hoje'
                ? 'bg-amber-50 border-amber-600 ring-1 ring-amber-600 shadow-xs'
                : 'bg-amber-50/40 border-amber-200 hover:bg-amber-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900  ">
                Contatar Hoje
              </span>
              <Calendar className="w-4 h-4 text-amber-700" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-amber-950 mt-1">
              {contagensCadencia.contatarHoje}
            </p>
          </button>

          {/* Em Dia */}
          <button
            id="card-filtro-leads-em-dia"
            type="button"
            onClick={() => setFiltroCadencia(filtroCadencia === 'em_dia' ? 'todos' : 'em_dia')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              filtroCadencia === 'em_dia'
                ? 'bg-white border-[var(--cor-primaria)] ring-1 ring-[var(--cor-primaria)] shadow-xs'
                : 'bg-white/80 border-[var(--cor-borda)] hover:bg-[var(--cor-fundo-destaque)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--cor-texto)]  ">
                Em Dia
              </span>
              <CheckCircle2 className="w-4 h-4 text-[var(--cor-primaria)]" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--cor-texto)] mt-1">
              {contagensCadencia.emDia}
            </p>
          </button>

          {/* Atrasados */}
          <button
            id="card-filtro-leads-atrasados"
            type="button"
            onClick={() => setFiltroCadencia(filtroCadencia === 'atrasados' ? 'todos' : 'atrasados')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              filtroCadencia === 'atrasados'
                ? 'bg-rose-50 border-rose-500 ring-1 ring-rose-500 shadow-xs'
                : 'bg-rose-50/40 border-rose-200 hover:bg-rose-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-rose-800  ">
                Atrasados
              </span>
              <AlertCircle className="w-4 h-4 text-rose-600" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-rose-950 mt-1">
              {contagensCadencia.atrasados}
            </p>
          </button>

          {/* Adiantados */}
          <button
            id="card-filtro-leads-adiantados"
            type="button"
            onClick={() => setFiltroCadencia(filtroCadencia === 'adiantados' ? 'todos' : 'adiantados')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              filtroCadencia === 'adiantados'
                ? 'bg-white border-[var(--cor-primaria)] ring-1 ring-[var(--cor-primaria)] shadow-xs'
                : 'bg-white/80 border-[var(--cor-borda)] hover:bg-[var(--cor-fundo-destaque)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--cor-primaria)]  ">
                Adiantados
              </span>
              <TrendingUp className="w-4 h-4 text-[var(--cor-primaria)]" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--cor-primaria)] mt-1">
              {contagensCadencia.adiantados}
            </p>
          </button>

          {/* Sem Etapa */}
          <button
            id="card-filtro-leads-sem-etapa"
            type="button"
            onClick={() => setFiltroCadencia(filtroCadencia === 'sem_etapa' ? 'todos' : 'sem_etapa')}
            className={`p-3 rounded-lg border text-left transition-all cursor-pointer ${
              filtroCadencia === 'sem_etapa'
                ? 'bg-white border-[#8F887E] ring-1 ring-[#8F887E] shadow-xs'
                : 'bg-white/80 border-[var(--cor-borda)] hover:bg-[var(--cor-fundo-destaque)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8F887E]  ">
                Sem Etapa
              </span>
              <AlertTriangle className="w-4 h-4 text-[#8F887E]" />
            </div>
            <p className="text-xl sm:text-2xl font-bold text-[var(--cor-texto)] mt-1">
              {contagensCadencia.semEtapa}
            </p>
          </button>
        </div>
      </div>

      {/* Header com Filtros */}
      <div className="p-4 sm:p-5 border-b border-[var(--cor-borda)] space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-bold tracking-wide text-[var(--cor-texto)] ">
              Pacientes
            </span>
            <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--cor-fundo-destaque)] text-[var(--cor-texto)] border border-[var(--cor-borda)]">
              {leadsFiltradosEOrdenados.length} de {leads.length}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(filtroSituacao !== 'todos' || filtroStatusVenda !== 'todos' || filtroCadencia !== 'todos' || busca) && (
              <button
                type="button"
                onClick={() => {
                  setBusca('');
                  setFiltroSituacao('todos');
                  setFiltroStatusVenda('todos');
                  setFiltroCadencia('todos');
                }}
                className="inline-flex items-center gap-1.5 text-xs text-[var(--cor-primaria)] hover:text-[var(--cor-texto)] font-bold   transition-colors cursor-pointer mr-1"
              >
                <X className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}

            <button
              id="btn-reset-col-widths"
              type="button"
              onClick={handleResetarTodasLarguras}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold   bg-white border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] hover:bg-[#FAF8F5] text-[var(--cor-texto)] shadow-2xs transition-all cursor-pointer"
              title="Restaurar a largura padrão de todas as colunas da planilha"
            >
              <RotateCcw className="w-3 h-3 text-[var(--cor-primaria)]" />
              <span>Ajuste Padrão de Colunas</span>
            </button>

            <button
              id="btn-import-export-leads"
              type="button"
              onClick={() => setIsImportExportOpen(true)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold   bg-white border border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] hover:bg-[#FAF8F5] text-[var(--cor-texto)] shadow-2xs transition-all cursor-pointer"
              title="Exportar clientes, importar planilha ou baixar modelo oficial"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--cor-primaria)]" />
              <span>Importar / Exportar Clientes</span>
            </button>
          </div>
        </div>

        {/* Barra de Filtros e Busca com Menus Suspensos */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-1">
          {/* Busca por texto */}
          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8F887E]" />
            <input
              id="filtro-busca-input"
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por paciente, procedimento ou responsável..."
              className="w-full h-9 pl-9 pr-8 text-xs rounded-lg border border-[var(--cor-borda)] bg-[var(--cor-fundo-destaque)]/30 text-[var(--cor-texto)] focus:bg-white focus:outline-hidden focus:border-[var(--cor-primaria)] focus:ring-1 focus:ring-[var(--cor-primaria)] transition-all placeholder:text-[#8F887E]"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8F887E] hover:text-[var(--cor-texto)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filtro por Situação (Menu Suspenso) */}
          <div className="lg:col-span-4 flex items-center gap-2">
            <label htmlFor="filtro-situacao-select" className="text-xs font-bold text-[var(--cor-texto)]   shrink-0">
              Situação:
            </label>
            <select
              id="filtro-situacao-select"
              value={filtroSituacao}
              onChange={(e) => setFiltroSituacao(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-lg border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] focus:outline-hidden focus:border-[var(--cor-primaria)] focus:ring-1 focus:ring-[var(--cor-primaria)] transition-all cursor-pointer font-medium"
            >
              <option value="todos">Todas as Situações</option>
              {TODAS_SITUACOES.map((sit) => (
                <option key={sit} value={sit}>
                  {sit}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro por Status da Venda (Menu Suspenso com contagens) */}
          <div className="lg:col-span-3 flex items-center gap-2">
            <label htmlFor="filtro-status-venda-select" className="text-xs font-bold text-[var(--cor-texto)]   shrink-0">
              Status:
            </label>
            <select
              id="filtro-status-venda-select"
              value={filtroStatusVenda}
              onChange={(e) => setFiltroStatusVenda(e.target.value)}
              className="w-full h-9 px-2.5 text-xs rounded-lg border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] focus:outline-hidden focus:border-[var(--cor-primaria)] focus:ring-1 focus:ring-[var(--cor-primaria)] transition-all cursor-pointer font-medium"
            >
              <option value="todos">Todos ({contagensStatus.total})</option>
              <option value="Em processo">Em processo ({contagensStatus.emProcesso})</option>
              <option value="Venda feita">Venda feita ({contagensStatus.vendaFeita})</option>
              <option value="Perdido">Perdido ({contagensStatus.perdido})</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabela de Leads: Cabeçalho com cores configuradas da barra de navegação + Colunas Redimensionáveis estilo Planilha */}
      <div className="overflow-x-auto">
        <table
          id="tabela-leads"
          style={{
            tableLayout: 'fixed',
            width: '100%',
            minWidth: `${totalTableWidth}px`,
          }}
          className="text-left border-collapse text-xs"
        >
          <colgroup>
            {COLUNAS_TABELA_LEADS.map((col) => (
              <col
                key={col.key}
                style={{ width: `${columnWidths[col.key] || col.defaultWidth}px` }}
              />
            ))}
          </colgroup>

          <thead className="tabela-ar-thead bg-[var(--cor-primaria)] text-white select-none border-b border-black/30">
            <tr>
              {COLUNAS_TABELA_LEADS.map((col, idx) => {
                const isSorted = col.sortField && sortField === col.sortField;
                const colWidth = columnWidths[col.key] || col.defaultWidth;

                return (
                  <th
                    key={col.key}
                    style={{
                      width: `${colWidth}px`,
                      backgroundColor: '#1A1A1A',
                      color: '#FFFFFF',
                    }}
                    onClick={() => {
                      if (col.sortField) {
                        handleSort(col.sortField);
                      }
                    }}
                    className={`relative py-3 px-3 transition-colors group select-none font-bold   text-xs text-white border-r border-white/10 ${
                      col.sortField ? 'cursor-pointer hover:bg-[#2A2A2A]' : ''
                    } ${
                      col.align === 'right'
                        ? 'text-right'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    }`}
                  >
                    <div
                      className={`flex items-center gap-1.5 min-w-0 text-white ${
                        col.align === 'right'
                          ? 'justify-end'
                          : col.align === 'center'
                          ? 'justify-center'
                          : 'justify-start'
                      }`}
                    >
                      <span className="truncate text-white font-bold">{col.label}</span>
                      {col.sortField && renderSortIcon(col.sortField)}
                    </div>

                    {/* Divisor de redimensionamento estilo planilha (Arraste para redimensionar / Duplo clique para restaurar) */}
                    <div
                      onMouseDown={(e) => handleMouseDownResize(col.key, col.minWidth, e)}
                      onDoubleClick={(e) => handleDoubleClickReset(col.key, col.defaultWidth, e)}
                      onClick={(e) => e.stopPropagation()}
                      title="Arraste para ajustar a largura da coluna (duplo clique para restaurar)"
                      className={`absolute top-0 bottom-0 -right-1 w-3 cursor-col-resize z-20 flex items-center justify-center group/resizer transition-all ${
                        resizingCol === col.key ? 'opacity-100' : 'opacity-30 hover:opacity-100'
                      }`}
                    >
                      <div
                        className={`w-[2px] h-full transition-all group-hover/resizer:w-[3px] bg-white/40 ${
                          resizingCol === col.key ? 'w-[3px] shadow-sm bg-white' : 'group-hover/resizer:bg-white'
                        }`}
                      />
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#D9D6D0]">
            {leadsFiltradosEOrdenados.length === 0 ? (
              <tr>
                <td colSpan={COLUNAS_TABELA_LEADS.length} className="py-12 text-center text-[#8F887E]">
                  <div className="max-w-xs mx-auto space-y-2">
                    <User className="w-8 h-8 mx-auto text-[#8F887E]" />
                    <p className="text-xs font-semibold text-[var(--cor-texto)]">Nenhum paciente encontrado.</p>
                    <p className="text-xs text-[#6E6E6E]">Cadastre um novo paciente acima ou ajuste os filtros.</p>
                  </div>
                </td>
              </tr>
            ) : (
              leadsFiltradosEOrdenados.map((lead, idx) => {
                const totalComprado = totaisCompradosMap.get(lead.id) || 0;
                const etapaExibida = obterEtapaExibida(lead);
                const statusEstilo = getStatusVendaEstilo(lead.statusVenda);
                const situacaoClass = getSituacaoEstilo(lead.situacao);

                // Linhas alternadas branco e #F2EFEA com borda esquerda colorida discreta
                const isEven = idx % 2 === 1;
                const baseBgClass = isEven ? 'bg-[var(--cor-fundo-destaque)]/40' : 'bg-white';

                return (
                  <tr
                    key={lead.id}
                    id={`lead-row-${lead.id}`}
                    className={`${baseBgClass} ${statusEstilo.hoverBg} ${statusEstilo.borderLeft} border-l-[3px] transition-colors border-b border-[var(--cor-borda)]/60`}
                  >
                    {/* Nome (Clicável para abrir ficha) */}
                    <td className="py-3 px-3 font-bold truncate">
                      <button
                        type="button"
                        onClick={() => handleOpenFichaClick(lead.id)}
                        className="text-left font-bold text-[var(--cor-texto)] hover:text-[var(--cor-primaria)] flex items-center gap-1.5 group cursor-pointer max-w-full truncate"
                      >
                        <span className="truncate">{lead.nome}</span>
                        <ExternalLink className="w-3 h-3 text-[#8F887E] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </button>
                    </td>

                    {/* Situação (Com dropdown rápido estilizado) */}
                    <td className="py-3 px-3">
                      <select
                        value={lead.situacao}
                        onChange={(e) =>
                          handleTrocaSituacao(lead.id, e.target.value as SituacaoLead)
                        }
                        className={`w-full py-1 px-2 rounded-lg border text-xs font-semibold focus:border-[var(--cor-primaria)] focus:outline-hidden cursor-pointer shadow-2xs truncate ${situacaoClass}`}
                      >
                        {TODAS_SITUACOES.map((sit) => (
                          <option key={sit} value={sit} className="bg-white text-[var(--cor-texto)]">
                            {sit}
                          </option>
                        ))}
                      </select>
                    </td>

                    {/* Próxima Etapa (Clicável para abrir: "Etapa realizada? Concluída ou cancelar") */}
                    <td className="py-3 px-3">
                      {etapaExibida === '-' ? (
                        <span className="text-[#8F887E]  text-center block w-6">-</span>
                      ) : (() => {
                        const etapaArmazenada = lead.etapaPorSituacao?.[lead.situacao];
                        const todasConcluidas = verificarSeTodasEtapasConcluidas(lead.situacao, etapaArmazenada);
                        return (
                          <button
                            id={`btn-etapa-lead-${lead.id}`}
                            type="button"
                            onClick={() => handleAbrirModalEtapa(lead)}
                            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer shadow-2xs group max-w-full text-left ${
                              todasConcluidas
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-white text-[var(--cor-texto)] border-[var(--cor-borda)] hover:border-[var(--cor-primaria)] hover:bg-[var(--cor-fundo-destaque)]'
                            }`}
                            title="Clique para responder: Etapa realizada? Concluída ou cancelar"
                          >
                            {todasConcluidas ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-[var(--cor-primaria)] group-hover:text-emerald-700 shrink-0" />
                            )}
                            <span className="truncate">{etapaExibida}</span>
                          </button>
                        );
                      })()}
                    </td>

                    {/* Interesse */}
                    <td className="py-3 px-3 text-[var(--cor-texto)] truncate">
                      <span className="truncate block">
                        {lead.interesse || <span className="text-[#8F887E]">-</span>}
                      </span>
                    </td>

                    {/* Possível Valor */}
                    <td className="py-3 px-3 text-right font-medium text-[var(--cor-texto)]  whitespace-nowrap">
                      {lead.possivelValor > 0 ? (
                        formatarMoeda(lead.possivelValor)
                      ) : (
                        <span className="text-[#8F887E]">-</span>
                      )}
                    </td>

                    {/* Total já comprado */}
                    <td className="py-3 px-3 text-right font-bold  whitespace-nowrap">
                      {totalComprado > 0 ? (
                        <span className="text-[var(--cor-primaria)] bg-[var(--cor-fundo-destaque)] px-2 py-0.5 rounded-lg border border-[var(--cor-primaria)]/20 font-bold">
                          {formatarMoeda(totalComprado)}
                        </span>
                      ) : (
                        <span className="text-[#8F887E] font-normal">-</span>
                      )}
                    </td>

                    {/* Status da venda com badge neutro e de alto contraste */}
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold   border shadow-2xs whitespace-nowrap ${statusEstilo.badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusEstilo.dot}`} />
                        <span>{lead.statusVenda}</span>
                      </span>
                    </td>

                    {/* Data de Entrada */}
                    <td className="py-3 px-3 text-[#6E6E6E] whitespace-nowrap">
                      {formatarDataBR(lead.dataEntrada)}
                    </td>

                    {/* Responsável */}
                    <td className="py-3 px-3 text-[var(--cor-texto)] font-medium truncate">
                      <span className="truncate block">{lead.responsavel}</span>
                    </td>

                    {/* Botão Ação / Ficha */}
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenFichaClick(lead.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--cor-texto)] hover:bg-[var(--cor-primaria)] text-white font-bold text-xs   transition-all cursor-pointer shadow-2xs"
                      >
                        <span>Ficha</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Footer da Tabela com Resumo */}
      <div className="p-4 bg-[var(--cor-fundo-destaque)] border-t border-[var(--cor-borda)] flex flex-col sm:flex-row items-center justify-between text-xs text-[#6E6E6E] gap-2">
        <div className="flex items-center gap-4">
          <span>
            Total em Procedimentos:{' '}
            <strong className="text-[var(--cor-primaria)] font-bold">
              {formatarMoeda(
                compras.reduce((acc, curr) => acc + (curr.deleted_at ? 0 : curr.valor || 0), 0)
              )}
            </strong>
          </span>
          <span className="hidden sm:inline text-[var(--cor-borda)]">|</span>
          <span>
            Potencial em Processo:{' '}
            <strong className="text-[var(--cor-texto)] font-bold">
              {formatarMoeda(
                leads
                  .filter((l) => l.statusVenda === 'Em processo')
                  .reduce((acc, curr) => acc + (curr.possivelValor || 0), 0)
              )}
            </strong>
          </span>
        </div>

        <div className="text-xs text-[#6E6E6E]">
          Exibindo {leadsFiltradosEOrdenados.length} de {leads.length} paciente(s)
        </div>
      </div>

      {/* Feedback Toast */}
      {feedbackToast && (
        <div
          id="toast-feedback-etapa"
          className="fixed bottom-6 right-6 z-50 bg-[var(--cor-primaria)] text-white px-4 py-3 rounded-lg shadow-xl border border-[var(--cor-primaria)] text-xs font-semibold flex items-center gap-2 animate-in slide-in-from-bottom-2 duration-200"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedbackToast}</span>
        </div>
      )}

      {/* Modal de Confirmação: Layout Limpo e Direto */}
      {modalEtapaLead && (
        <div
          id="modal-confirmacao-etapa-backdrop"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setModalEtapaLead(null)}
        >
          <div
            id="modal-confirmacao-etapa-container"
            className="bg-white rounded-lg shadow-2xl border border-[var(--cor-borda)] w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Limpo */}
            <div className="px-5 py-4 bg-[var(--cor-primaria)] text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#C9A882]" />
                <h3 className="text-sm font-bold   text-white">
                  Gerenciar Etapa do Paciente
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalEtapaLead(null)}
                className="text-white/70 hover:text-white cursor-pointer"
                title="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Abas: Avanço Rápido vs Seleção Manual */}
            <div className="px-5 pt-3 border-b border-[var(--cor-borda)] bg-[#F8F7F4] flex items-center gap-4">
              <button
                type="button"
                onClick={() => setAbaModalEtapa('avanco')}
                className={`pb-2.5 text-xs font-bold   border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  abaModalEtapa === 'avanco'
                    ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)]'
                    : 'border-transparent text-[#6E6E6E] hover:text-[var(--cor-texto)]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Avanço Automático</span>
              </button>
              <button
                type="button"
                onClick={() => setAbaModalEtapa('manual')}
                className={`pb-2.5 text-xs font-bold   border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                  abaModalEtapa === 'manual'
                    ? 'border-[var(--cor-primaria)] text-[var(--cor-primaria)]'
                    : 'border-transparent text-[#6E6E6E] hover:text-[var(--cor-texto)]'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editar Manualmente</span>
              </button>
            </div>

            {/* Conteúdo */}
            <div className="p-5 space-y-4">
              {/* Identificação do Paciente */}
              <div className="p-3 bg-[#F8F7F4] rounded-lg border border-[var(--cor-borda)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-[#8F887E]   block">
                    Paciente
                  </span>
                  <span className="text-sm font-bold text-[var(--cor-texto)] truncate block">
                    {modalEtapaLead.nome}
                  </span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-white border border-[var(--cor-borda)] text-[var(--cor-texto)] shrink-0">
                  {modalEtapaLead.situacao}
                </span>
              </div>

              {abaModalEtapa === 'avanco' ? (
                /* ABA 1: AVANÇO AUTOMÁTICO */
                (() => {
                  const situacao = modalEtapaLead.situacao;
                  const etapaArmazenada = modalEtapaLead.etapaPorSituacao?.[situacao];
                  const todasJaConcluidas = verificarSeTodasEtapasConcluidas(situacao, etapaArmazenada);
                  const etapaAtualCalculada = obterProximaEtapa(situacao, etapaArmazenada);
                  const previsaoAvanco = avancarProximaEtapa(situacao, etapaArmazenada);
                  const dadosIntencao = obterIntencaoDaEtapa(situacao, etapaAtualCalculada);

                  if (todasJaConcluidas) {
                    return (
                      <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-center space-y-2">
                        <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto" />
                        <p className="text-xs font-bold text-emerald-900">
                          Todas as etapas da cadência já foram concluídas!
                        </p>
                        <p className="text-xs text-emerald-700">
                          Você pode reiniciar a sequência ou alternar para a aba "Editar Manualmente" para selecionar qualquer etapa.
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {/* Etapa Atual */}
                      <div className="p-3 bg-[var(--cor-fundo-destaque)] border border-[var(--cor-borda)] rounded-lg">
                        <span className="text-xs font-bold text-[var(--cor-secundaria)]   block">
                          Etapa a ser concluída:
                        </span>
                        <span className="text-sm font-bold text-[var(--cor-texto)] block mt-0.5">
                          {etapaAtualCalculada}
                        </span>
                      </div>

                      {/* Intuito e Finalidade Limpos */}
                      <div className="p-3.5 bg-[#FAF8F5] border border-[var(--cor-borda)] rounded-lg space-y-2.5">
                        <div>
                          <span className="text-xs font-bold text-[var(--cor-secundaria)]   block">
                            Intuito da Mensagem
                          </span>
                          <p className="text-xs font-bold text-[var(--cor-texto)] mt-0.5">
                            {dadosIntencao.intencao}
                          </p>
                        </div>

                        <div className="border-t border-[#E8E5DF] pt-2">
                          <span className="text-xs font-bold text-[#8F887E]   block">
                            Finalidade
                          </span>
                          <p className="text-xs text-[#4A4A4A] mt-0.5 leading-relaxed">
                            {dadosIntencao.finalidade}
                          </p>
                        </div>
                      </div>

                      {/* Próximo Passo */}
                      <div className="text-xs text-[#6E6E6E] flex items-center justify-between p-2 rounded-lg bg-emerald-50/70 border border-emerald-200/60">
                        <span>Próxima etapa ao concluir:</span>
                        <strong className="text-emerald-800">{previsaoAvanco.proximaEtapa}</strong>
                      </div>
                    </div>
                  );
                })()
              ) : (
                /* ABA 2: SELEÇÃO MANUAL LIVRE */
                (() => {
                  const situacao = modalEtapaLead.situacao;
                  const opcoesCadencia = obterOpcoesCadenciaPorSituacao(situacao);
                  const dadosIntencaoManual = obterIntencaoDaEtapa(situacao, etapaManualSelecionada);

                  return (
                    <div className="space-y-3.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="select-etapa-manual-lead"
                          className="block text-xs font-bold   text-[var(--cor-texto)]"
                        >
                          Escolha a etapa manualmente para {situacao}:
                        </label>
                        <select
                          id="select-etapa-manual-lead"
                          value={etapaManualSelecionada}
                          onChange={(e) => setEtapaManualSelecionada(e.target.value)}
                          className="w-full h-10 px-3 text-xs font-semibold rounded-lg border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] focus:border-[var(--cor-primaria)] focus:ring-1 focus:ring-[var(--cor-primaria)] focus:outline-hidden cursor-pointer shadow-2xs"
                        >
                          <option value="">Selecione uma etapa...</option>
                          {opcoesCadencia.map((op) => (
                            <option key={op} value={op}>
                              {op}
                            </option>
                          ))}
                          <option value={ETAPAS_CONCLUIDAS_LABEL}>
                            {ETAPAS_CONCLUIDAS_LABEL}
                          </option>
                        </select>
                        <p className="text-xs text-[#6E6E6E]">
                          Define diretamente o status da cadência deste paciente sem passar por etapas intermediárias.
                        </p>
                      </div>

                      {etapaManualSelecionada && (
                        <div className="p-3.5 bg-[#FAF8F5] border border-[var(--cor-borda)] rounded-lg space-y-2">
                          <div>
                            <span className="text-xs font-bold text-[var(--cor-secundaria)]   block">
                              Intuito: {etapaManualSelecionada}
                            </span>
                            <p className="text-xs font-bold text-[var(--cor-texto)] mt-0.5">
                              {dadosIntencaoManual.intencao}
                            </p>
                          </div>
                          {dadosIntencaoManual.finalidade && (
                            <div className="border-t border-[#E8E5DF] pt-1.5">
                              <span className="text-xs font-bold text-[#8F887E]   block">
                                Finalidade
                              </span>
                              <p className="text-xs text-[#4A4A4A] mt-0.5 leading-relaxed">
                                {dadosIntencaoManual.finalidade}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()
              )}
            </div>

            {/* Ações */}
            <div className="px-5 py-3.5 bg-[#F8F7F4] border-t border-[var(--cor-borda)] flex items-center justify-end gap-2">
              <button
                id="btn-cancelar-pergunta-etapa"
                type="button"
                onClick={() => setModalEtapaLead(null)}
                className="px-4 py-2 text-xs font-bold   rounded-lg border border-[var(--cor-borda)] bg-white text-[var(--cor-texto)] hover:bg-[var(--cor-fundo-destaque)] transition-colors cursor-pointer"
              >
                Cancelar
              </button>

              {abaModalEtapa === 'manual' ? (
                <button
                  id="btn-salvar-etapa-manual"
                  type="button"
                  disabled={!etapaManualSelecionada}
                  onClick={handleSalvarEtapaManualLead}
                  className="px-4 py-2 text-xs font-bold   rounded-lg bg-[var(--cor-primaria)] hover:bg-[#4A2E1B] disabled:opacity-50 text-white transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>Salvar Etapa</span>
                </button>
              ) : verificarSeTodasEtapasConcluidas(
                modalEtapaLead.situacao,
                modalEtapaLead.etapaPorSituacao?.[modalEtapaLead.situacao]
              ) ? (
                <button
                  id="btn-reiniciar-pergunta-etapa"
                  type="button"
                  onClick={handleReiniciarCadenciaLead}
                  className="px-4 py-2 text-xs font-bold   rounded-lg bg-[var(--cor-primaria)] hover:bg-[#4A2E1B] text-white transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reiniciar</span>
                </button>
              ) : (
                <button
                  id="btn-confirmar-pergunta-etapa"
                  type="button"
                  onClick={handleConcluirEtapaLead}
                  className="px-4 py-2 text-xs font-bold   rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors cursor-pointer shadow-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  <span>Concluir</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Central de Importação, Exportação e Tabela Modelo */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
        leadsFiltrados={leadsFiltradosEOrdenados}
      />
    </div>
  );
};
