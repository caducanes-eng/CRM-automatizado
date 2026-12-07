import React from 'react';

/** Assinatura OXY: feixes de linhas fluidas. A cor segue o tema da clínica. */
const feixe = (n: number, y: number, abertura: number) =>
  Array.from({ length: n }, (_, i) => {
    const d = i * abertura;
    return `M-50 ${y + d} C 220 ${y - 170 + d * 2.1}, 430 ${y + 190 - d * 0.6}, 700 ${y + 10 + d * 0.9} S 1060 ${y - 150 + d * 1.7}, 1260 ${y - 60 + d * 0.5}`;
  });

interface Props {
  cor?: string;
  opacidade?: number;
  className?: string;
}

export const LinhasFluidas: React.FC<Props> = ({ cor = 'var(--cor-primaria)', opacidade = 0.12, className = '' }) => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice"
    className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}>
    <g fill="none" stroke={cor} strokeWidth="1.2" opacity={opacidade}>
      {[...feixe(14, 560, 13), ...feixe(8, 70, 9)].map((d) => <path key={d} d={d} vectorEffect="non-scaling-stroke" />)}
    </g>
  </svg>
);
