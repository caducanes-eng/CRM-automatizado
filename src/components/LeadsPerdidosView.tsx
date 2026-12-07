import React, { useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { Lead } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { paraIso } from '../utils/jornada';
import { obterOpcoesCadenciaPorSituacao } from '../utils/cadencia';
import { AvisoRegistro, botaoAcao, Registro } from './AcoesLead';
import { CampoBusca, CartaoLead, suave } from './CartaoLead';

const dataBr = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : 'sem data');
const SEM_MOTIVO = 'Sem motivo registrado';

export const LeadsPerdidosView: React.FC = () => {
  const { leads, obterFichaPorLead, atualizarLead } = useCrm();
  const [motivo, setMotivo] = useState('');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(30);
  const [registro, setRegistro] = useState<Registro | null>(null);

  const perdidos = useMemo(() => leads.filter((l) => l.statusVenda === 'Perdido' && !l.deleted_at)
    .sort((a, b) => (b.dataPerda || '').localeCompare(a.dataPerda || '')), [leads]);

  const motivos = useMemo(() => {
    const m = new Map<string, number>();
    perdidos.forEach((l) => m.set(l.motivoPerda || SEM_MOTIVO, (m.get(l.motivoPerda || SEM_MOTIVO) || 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [perdidos]);

  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = perdidos.filter((l) => (!motivo || (l.motivoPerda || SEM_MOTIVO) === motivo) && (!termo
    || semAcento(l.nome).includes(termo) || (digitos.length >= 4 && soDigitos(obterFichaPorLead(l.id)?.telefone || '').includes(digitos))));

  const reativar = async (lead: Lead) => {
    const salvo = await atualizarLead(lead.id, {
      statusVenda: 'Em processo', situacao: 'Reativação', proximaAcaoEm: paraIso(new Date()), arquivadoEm: null,
      etapaPorSituacao: { ...(lead.etapaPorSituacao as Record<string, string>), 'Reativação': obterOpcoesCadenciaPorSituacao('Reativação')[0] },
    });
    setRegistro({ mensagem: salvo ? `${lead.nome} voltou para Reativação.` : `Não foi possível reativar ${lead.nome}.` });
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <p className={`text-sm ${suave}`}>Veja por que se perdeu e retome quem fizer sentido.</p>
      <div role="group" aria-label="Motivos de perda" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {motivos.map(([nome, n]) => (
          <button key={nome} type="button" aria-pressed={motivo === nome} onClick={() => { setMotivo(motivo === nome ? '' : nome); setLimite(30); }}
            className={`text-left rounded-lg px-3 py-2 cursor-pointer border ${motivo === nome ? 'border-[var(--cor-primaria)] bg-white' : 'border-transparent bg-[var(--cor-fundo-destaque)]'}`}>
            <span className="block text-xl font-semibold">{n}</span>
            <span className={`text-sm ${suave}`}>{nome}</span>
          </button>
        ))}
      </div>
      <CampoBusca valor={busca} onMudar={setBusca} />
      <AvisoRegistro registro={registro} onFeito={setRegistro} />
      {visiveis.length === 0 && <p className={`text-sm ${suave}`}>Nenhum lead perdido aqui.</p>}
      <ul className="space-y-2">
        {visiveis.slice(0, limite).map((lead) => (
          <CartaoLead key={lead.id} lead={lead} onRegistro={setRegistro} semAcoes
            detalhe={<>{dataBr(lead.dataPerda)} · {lead.motivoPerda || SEM_MOTIVO}{lead.interesse ? ` · ${lead.interesse}` : ''}</>}
            acoes={<button type="button" className={botaoAcao} onClick={() => reativar(lead)}>Reativar</button>} />
        ))}
      </ul>
      {visiveis.length > limite && <button type="button" onClick={() => setLimite(limite + 30)} className={botaoAcao}>Mostrar mais ({visiveis.length - limite})</button>}
    </div>
  );
};
