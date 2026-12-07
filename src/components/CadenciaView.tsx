import React, { useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { SituacaoLead } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';
import { obterOpcoesCadenciaPorSituacao, obterProximaEtapa } from '../utils/cadencia';
import { AvisoRegistro, botaoAcao, Registro } from './AcoesLead';
import { CampoBusca, CartaoLead, Filtros, suave } from './CartaoLead';

interface CadenciaViewProps {
  situacao: SituacaoLead;
  titulo: string;
  subtitulo: string;
}

type Filtro = 'todos' | 'atrasados' | 'hoje' | 'proximos';
const POR_PAGINA = 30;
const dataBr = (iso: string) => iso.split('-').reverse().join('/');

/** Lista de uma etapa da jornada */
export const CadenciaView: React.FC<CadenciaViewProps> = ({ situacao, subtitulo }) => {
  const { leads, obterFichaPorLead, definirEtapaPorSituacao } = useCrm();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(POR_PAGINA);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const hoje = paraIso(new Date());
  const etapas = obterOpcoesCadenciaPorSituacao(situacao);

  const itens = useMemo(() => leads
    .filter((l) => l.situacao === situacao && !l.deleted_at && !l.arquivadoEm && l.statusVenda !== 'Perdido')
    .map((lead) => {
      const quando = dataDaProximaAcao(lead);
      const grupo: Filtro = quando < hoje ? 'atrasados' : quando === hoje ? 'hoje' : 'proximos';
      return { lead, quando, grupo };
    })
    .sort((a, b) => a.quando.localeCompare(b.quando)), [leads, situacao, hoje]);

  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = itens.filter(({ lead, grupo }) => (termo
    ? semAcento(lead.nome).includes(termo) || (digitos.length >= 4 && soDigitos(obterFichaPorLead(lead.id)?.telefone || '').includes(digitos))
    : filtro === 'todos' || grupo === filtro));
  const conta = (g: Filtro) => itens.filter((i) => i.grupo === g).length;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <p className={`text-sm ${suave}`}>{subtitulo}</p>
      <CampoBusca valor={busca} onMudar={(v) => { setBusca(v); setLimite(POR_PAGINA); }} />
      {!termo && (
        <Filtros<Filtro> ativo={filtro} onMudar={(f) => { setFiltro(f); setLimite(POR_PAGINA); }}
          opcoes={[['todos', 'Todos', itens.length], ['atrasados', 'Atrasados', conta('atrasados')], ['hoje', 'Para hoje', conta('hoje')], ['proximos', 'Próximos', conta('proximos')]]} />
      )}
      <AvisoRegistro registro={registro} onFeito={setRegistro} />
      {visiveis.length === 0 && <p className={`text-sm ${suave}`}>{termo ? 'Nenhum lead desta etapa com esse nome ou telefone.' : 'Nenhum lead aqui.'}</p>}

      <ul className="space-y-2">
        {visiveis.slice(0, limite).map(({ lead, quando, grupo }) => {
          const etapa = obterProximaEtapa(situacao, lead.etapaPorSituacao?.[situacao]);
          return (
            <CartaoLead key={lead.id} lead={lead} onRegistro={setRegistro}
              detalhe={<>
                <span className={grupo === 'atrasados' ? 'text-rose-700 font-semibold' : ''}>{grupo === 'hoje' ? 'hoje' : dataBr(quando)}</span>
                {lead.interesse ? ` · ${lead.interesse}` : ''}
              </>}
              extraMensagem={etapas.length > 0 && (
                <label className="inline-flex items-center gap-2">
                  <span>Contato da sequência</span>
                  <select value={etapa} onChange={(e) => definirEtapaPorSituacao(lead.id, situacao, e.target.value)} className={botaoAcao}>
                    {!etapas.includes(etapa) && <option value={etapa}>{etapa}</option>}
                    {etapas.map((o) => <option key={o}>{o}</option>)}
                  </select>
                </label>
              )} />
          );
        })}
      </ul>

      {visiveis.length > limite && (
        <button type="button" onClick={() => setLimite(limite + POR_PAGINA)} className={botaoAcao}>Mostrar mais ({visiveis.length - limite})</button>
      )}
    </div>
  );
};
