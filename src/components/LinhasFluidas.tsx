import React from 'react';

/**
 * Assinatura OXY: fitas de linhas fluidas em movimento. A cor segue o tema da clínica.
 * Três camadas (longe, meio, perto) com espessura e velocidade diferentes dão profundidade.
 * Cada onda repete a cada 1200 unidades, então o deslize de metade da largura não tem emenda.
 */
const fita = (linhas: number, base: number, amp: number, afastamento: number, torcao: number) =>
  Array.from({ length: linhas }, (_, i) => {
    const pontos: string[] = [];
    for (let x = 0; x <= 2400; x += 30) {
      const a = (x / 1200) * Math.PI * 2;
      const y = base + i * afastamento + amp * Math.sin(a + i * torcao) + amp * 0.35 * Math.sin(2 * a - i * torcao * 1.7);
      pontos.push(`${x} ${y.toFixed(1)}`);
    }
    return `M${pontos.join(' L')}`;
  });

const CAMADAS = [
  { linhas: fita(9, 90, 45, 7, 0.22), espessura: 0.7, forca: 0.55, segundos: 70 },
  { linhas: fita(12, 440, 75, 9, 0.2), espessura: 1, forca: 0.75, segundos: 46 },
  { linhas: fita(14, 600, 95, 11, 0.17), espessura: 1.5, forca: 1, segundos: 30 },
];

interface Props {
  cor?: string;
  opacidade?: number;
  className?: string;
}

export const LinhasFluidas: React.FC<Props> = ({ cor = 'var(--cor-primaria)', opacidade = 0.12, className = '' }) => (
  <div aria-hidden="true" className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} style={{ opacity: opacidade }}>
    {CAMADAS.map((c, n) => (
      <div key={n} className="linhas-balanco absolute inset-0" style={{ animationDuration: `${c.segundos / 3}s`, animationDelay: `-${n * 3}s` }}>
        <svg focusable="false" viewBox="0 0 2400 800" preserveAspectRatio="none"
          className="linhas-deslize absolute top-0 left-0 h-full w-[200%] min-w-[1600px]"
          style={{ animationDuration: `${c.segundos}s` }}>
          <g fill="none" stroke={cor} strokeWidth={c.espessura} opacity={c.forca}>
            {c.linhas.map((d, i) => <path key={i} d={d} vectorEffect="non-scaling-stroke" />)}
          </g>
        </svg>
      </div>
    ))}
  </div>
);
