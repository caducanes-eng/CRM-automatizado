import React from 'react';
import { GraduationCap, Play, UserPlus, MessageCircle, CalendarClock, Trash2 } from 'lucide-react';

interface Props {
  ativo: boolean;
  onIniciar: () => void;
}

const passos = [
  { icone: UserPlus, titulo: 'Cadastrar', texto: 'Você cadastra um paciente fictício, só para treinar.' },
  { icone: MessageCircle, titulo: 'Acompanhar', texto: 'Vê a mensagem pronta e marca o que aconteceu em cada contato.' },
  { icone: CalendarClock, titulo: 'Percorrer a jornada', texto: 'O paciente passa da captação até o pós procedimento.' },
  { icone: Trash2, titulo: 'Limpar', texto: 'No fim, o paciente fictício é excluído. Nada fica no sistema.' },
];

export const TutorialView: React.FC<Props> = ({ ativo, onIniciar }) => (
  <div className="max-w-3xl mx-auto p-4 sm:p-8 space-y-6">
    <div className="space-y-2">
      <span className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[var(--cor-primaria)] text-white">
        <GraduationCap className="w-6 h-6" />
      </span>
      <h2 className="text-2xl sm:text-3xl font-bold">Aprenda o sistema em 5 minutos</h2>
      <p className="text-base opacity-80 max-w-xl">
        Um guia mostra cada tela e pede que você faça o primeiro passo. O paciente usado é fictício e é excluído no final. Você pode refazer quando quiser.
      </p>
    </div>

    <ul className="grid sm:grid-cols-2 gap-3">
      {passos.map(({ icone: Icone, titulo, texto }) => (
        <li key={titulo} className="bg-white border border-[var(--cor-borda)] rounded-xl p-4 flex gap-3">
          <Icone className="w-5 h-5 shrink-0 mt-0.5 text-[var(--cor-primaria)]" />
          <div>
            <p className="font-semibold">{titulo}</p>
            <p className="text-sm opacity-80">{texto}</p>
          </div>
        </li>
      ))}
    </ul>

    <button
      id="btn-iniciar-tutorial"
      type="button"
      onClick={onIniciar}
      disabled={ativo}
      className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[var(--cor-primaria)] text-white font-semibold cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--cor-secundaria)]"
    >
      <Play className="w-4 h-4" /> {ativo ? 'Tutorial em andamento' : 'Começar o tutorial'}
    </button>
  </div>
);
