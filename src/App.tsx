/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { SectionId } from './types';
import { useAuth } from './context/AuthContext';
import { useEmpresa } from './context/EmpresaContext';
import { iniciarEscutaSupabaseConfigFirestore } from './lib/supabase';
import { LoginView } from './components/LoginView';
import { Sidebar, navigationItems } from './components/Sidebar';
import { Header } from './components/Header';
import { PlaceholderView } from './components/PlaceholderView';
import { LinhasFluidas } from './components/LinhasFluidas';
import { HojeView } from './components/HojeView';
import { CadastroRapidoView } from './components/CadastroRapidoView';
import { TarefasView } from './components/TarefasView';
import { ConsultasAgendadasView } from './components/ConsultasAgendadasView';
import { CadenciaView } from './components/CadenciaView';
import { NutricaoView } from './components/NutricaoView';
import { LeadsPerdidosView } from './components/LeadsPerdidosView';
import { HistoricoComprasView } from './components/HistoricoComprasView';
import { FunilConversaoView } from './components/FunilConversaoView';
import { KpiSecretariaView } from './components/KpiSecretariaView';
import { ControleAcessosView } from './components/ControleAcessosView';
import { ConfiguracoesEmpresaView } from './components/ConfiguracoesEmpresaView';
import { PainelPlataformaView } from './components/PainelPlataformaView';
import { TutorialView } from './components/TutorialView';
import { TutorialGuia } from './components/TutorialGuia';
import { FichaLeadModal } from './components/FichaLeadModal';

// Helper to look up active item meta
function findSectionMeta(sectionId: SectionId) {
  for (const group of navigationItems) {
    for (const item of group.items) {
      if (item.id === sectionId) {
        return item;
      }
    }
  }
  return {
    id: sectionId,
    label: 'Cadastro rápido',
    description: 'Entrada ultra rápida de novos pacientes',
  };
}

export default function App() {
  const { user, isLoading } = useAuth();
  const { config } = useEmpresa();
  const [activeSection, setActiveSection] = useState<SectionId>('hoje');
  const [isOpenMobile, setIsOpenMobile] = useState<boolean>(false);
  const [tutorialAtivo, setTutorialAtivo] = useState<boolean>(false);

  // Inicia a escuta global em tempo real para sincronizar credenciais do Supabase alteradas pelo Gestor Master
  useEffect(() => {
    const unsub = iniciarEscutaSupabaseConfigFirestore();
    return () => unsub();
  }, []);

  const corPrimaria = config.estetica?.corPrimaria || '#5C3A22';
  const corSecundaria = config.estetica?.corSecundaria || '#8A6142';

  // 1. Tela de Carregamento Inicial
  if (isLoading) {
    return (
      <div className="relative min-h-screen overflow-hidden bg-[#651424] text-white flex items-center justify-center">
        <LinhasFluidas cor="#FF5825" opacidade={0.45} />
        <img src="/oxy-logo.png" alt="Carregando OXY.crm" className="relative w-56 h-auto" />
      </div>
    );
  }

  // 2. Se o Responsável não estiver autenticado, exibe a tela de login
  if (!user) {
    return <LoginView />;
  }

  const activeMeta = findSectionMeta(activeSection);

  const renderSectionContent = () => {
    switch (activeSection) {
      case 'tutorial':
        return <TutorialView ativo={tutorialAtivo} onIniciar={() => setTutorialAtivo(true)} />;

      case 'cadastro_rapido':
        return <CadastroRapidoView />;

      case 'tarefas':
        return <TarefasView />;

      case 'em_captacao':
        return (
          <CadenciaView
            situacao="Em captação"
            titulo="Em captação"
            subtitulo="Acompanhamento da cadência de novos contatos e primeiros retornos"
          />
        );

      case 'em_negociacao':
        return (
          <CadenciaView
            situacao="Em negociação"
            titulo="Em negociação"
            subtitulo="Acompanhamento da cadência de orçamentos, propostas e negociações em andamento"
          />
        );

      case 'hoje':
        return <HojeView />;

      case 'consulta_agendada':
        return <ConsultasAgendadasView tipo="consulta" />;

      case 'pos_consulta':
        return (
          <CadenciaView
            situacao="Pós consulta"
            titulo="Pós consulta"
            subtitulo="Acompanhamento da cadência de pós-avaliação e orçamentos apresentados"
          />
        );

      case 'procedimento_agendado':
        return <ConsultasAgendadasView tipo="procedimento" />;

      case 'pos_procedimento':
        return (
          <CadenciaView
            situacao="Pós procedimento"
            titulo="Pós procedimento"
            subtitulo="Acompanhamento pós-procedimento e confirmação do retorno"
          />
        );

      case 'reativacao':
        return (
          <CadenciaView
            situacao="Reativação"
            titulo="Reativação"
            subtitulo="Cadência de reativação e resgate de leads inativos"
          />
        );

      case 'nutricao':
        return <NutricaoView />;

      case 'leads_perdidos':
        return <LeadsPerdidosView />;

      case 'historico_compras':
        return <HistoricoComprasView />;

      case 'funil_conversao':
        return <FunilConversaoView />;

      case 'kpis_comissao':
        return <KpiSecretariaView />;

      case 'controle_acessos':
        return <ControleAcessosView />;

      case 'configuracoes':
        return <ConfiguracoesEmpresaView />;

      case 'painel_plataforma':
        return <PainelPlataformaView />;

      default:
        return (
          <PlaceholderView
            id={activeSection}
            title={activeMeta.label}
            description={activeMeta.description}
          />
        );
    }
  };

  return (
    <div id="app-root" className="h-screen w-screen overflow-hidden flex bg-white text-[#1A1A1A]">
      {/* Sidebar Navigation - Fixed & Non-scrolling */}
      <Sidebar
        activeSection={activeSection}
        onSelectSection={(id) => setActiveSection(id)}
        isOpenMobile={isOpenMobile}
        onCloseMobile={() => setIsOpenMobile(false)}
      />

      {/* Main Content Area - Offset by fixed sidebar width (w-72 / 288px) on desktop */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden lg:pl-72">
        <Header
          activeTitle={activeMeta.label}
          activeDescription={activeMeta.description}
          onOpenMobileSidebar={() => setIsOpenMobile(true)}
          isQuickRegistration={activeSection === 'cadastro_rapido'}
          onNavigateToSection={(id) => setActiveSection(id)}
        />

        <div className="relative flex-1 min-h-0 bg-[#FCFBF9]">
          <LinhasFluidas opacidade={0.1} />
          <main id="main-content-scroll" className="relative h-full overflow-y-auto">
            {renderSectionContent()}
          </main>
        </div>
      </div>

      {/* Modal Global da Ficha do Lead */}
      <FichaLeadModal />

      <TutorialGuia
        ativo={tutorialAtivo}
        onSair={() => setTutorialAtivo(false)}
        irPara={(id) => setActiveSection(id)}
      />
    </div>
  );
}
