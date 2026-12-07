import React, { useMemo, useState } from 'react';
import { useCrm } from '../context/CrmContext';
import { StatusGrupoNutricao } from '../types';
import { semAcento, soDigitos } from '../utils/busca';
import { dataDaProximaAcao, paraIso } from '../utils/jornada';
import { AvisoRegistro, botaoAcao, Registro } from './AcoesLead';
import { CampoBusca, CartaoLead, Filtros, suave } from './CartaoLead';

type Filtro = 'Todos' | 'Ativo' | 'Removido';
const dataBr = (iso: string) => iso.split('-').reverse().join('/');

export const NutricaoView: React.FC = () => {
  const { leads, obterFichaPorLead, definirStatusGrupoNutricao } = useCrm();
  const [filtro, setFiltro] = useState<Filtro>('Ativo');
  const [busca, setBusca] = useState('');
  const [limite, setLimite] = useState(30);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const hoje = paraIso(new Date());

  const itens = useMemo(() => leads
    .filter((l) => l.situacao === 'Nutrição' && !l.deleted_at && l.statusVenda !== 'Perdido')
    .map((lead) => ({ lead, quando: dataDaProximaAcao(lead), grupo: (lead.statusGrupoNutricao || 'Ativo') as StatusGrupoNutricao }))
    .sort((a, b) => a.quando.localeCompare(b.quando)), [leads]);

  const termo = semAcento(busca);
  const digitos = soDigitos(busca);
  const visiveis = itens.filter((i) => termo
    ? semAcento(i.lead.nome).includes(termo) || (digitos.length >= 4 && soDigitos(obterFichaPorLead(i.lead.id)?.telefone || '').includes(digitos))
    : filtro === 'Todos' || i.grupo === filtro);
  const conta = (f: string) => itens.filter((i) => i.grupo === f).length;

  const copiarContatos = async () => {
    const linhas = itens.filter((i) => i.grupo === 'Ativo')
      .map((i) => [i.lead.nome, obterFichaPorLead(i.lead.id)?.telefone]).filter(([, t]) => t).map(([n, t]) => `${n}: ${t}`);
    try {
      await navigator.clipboard.writeText(linhas.join('\n'));
      setRegistro({ mensagem: `${linhas.length} contatos copiados.` });
    } catch {
      setRegistro({ mensagem: 'Não foi possível copiar os contatos.' });
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5 text-[var(--cor-texto)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${suave}`}>Quem ainda não decidiu recebe contato leve, sem pressa.</p>
        <button type="button" onClick={copiarContatos} className={botaoAcao}>Copiar contatos do grupo</button>
      </div>
      <CampoBusca valor={busca} onMudar={setBusca} />
      {!termo && <Filtros<Filtro> ativo={filtro} onMudar={setFiltro} opcoes={[['Ativo', 'No grupo', conta('Ativo')], ['Removido', 'Removidos', conta('Removido')], ['Todos', 'Todos', itens.length]]} />}
      <AvisoRegistro registro={registro} onFeito={setRegistro} />
      {visiveis.length === 0 && <p className={`text-sm ${suave}`}>Nenhum lead aqui.</p>}
      <ul className="space-y-2">
        {visiveis.slice(0, limite).map(({ lead, quando, grupo }) => (
          <CartaoLead key={lead.id} lead={lead} onRegistro={setRegistro}
            detalhe={<>{lead.arquivadoEm ? 'arquivado' : quando === hoje ? 'hoje' : dataBr(quando)}{lead.interesse ? ` · ${lead.interesse}` : ''}</>}
            acoes={
              <button type="button" className={botaoAcao} onClick={() => definirStatusGrupoNutricao(lead.id, grupo === 'Ativo' ? 'Removido' : 'Ativo')}>
                {grupo === 'Ativo' ? 'Tirar do grupo' : 'Voltar ao grupo'}
              </button>
            } />
        ))}
      </ul>
      {visiveis.length > limite && <button type="button" onClick={() => setLimite(limite + 30)} className={botaoAcao}>Mostrar mais ({visiveis.length - limite})</button>}
    </div>
  );
};
