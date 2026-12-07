/** Texto sem acentos e em minúsculas, para comparar nomes */
export const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const soDigitos = (t: string) => t.replace(/\D/g, '');
