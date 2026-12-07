import { Lead } from '../types';
import { obterOpcoesCadenciaPorSituacao, obterProximaEtapa } from './cadencia';
import { somarDias } from './jornada';

/**
 * Mensagem de WhatsApp para o momento real do lead.
 * Regras: só afirma o que o CRM sabe; não inventa vaga, horário, desconto nem resultado.
 */
export interface Mensagem {
  momento: string; // em que ponto a pessoa está
  objetivo: string;
  texto: string;
}

const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/');

export function montarMensagem(lead: Lead, clinica: string, hoje: string): Mensagem {
  const nome = (lead.nome || '').trim().split(/\s+/)[0] || '';
  const oi = `Oi, ${nome}!`;
  const equipe = `Aqui é da equipe da ${clinica}.`;
  const tema = (lead.interesse || '').trim();
  const sobre = tema ? ` sobre ${tema}` : '';
  const m = (momento: string, objetivo: string, texto: string): Mensagem => ({ momento, objetivo, texto });
  const opcoes = obterOpcoesCadenciaPorSituacao(lead.situacao);
  const n = Math.max(0, opcoes.indexOf(obterProximaEtapa(lead.situacao, lead.etapaPorSituacao?.[lead.situacao])));
  const passo = opcoes.length ? `, contato ${n + 1} de ${opcoes.length}` : '';
  const de = (momento: string, lista: [string, string][]) => {
    const [objetivo, texto] = lista[Math.min(n, lista.length - 1)];
    return m(`${momento}${passo}`, objetivo, texto);
  };

  if (lead.statusVenda === 'Perdido') {
    if (lead.dataPerda && lead.dataPerda.slice(0, 10) > somarDias(hoje, -30)) {
      return m('Recusou há pouco', 'Agradecer e não insistir.', `${oi} Obrigado por me responder. Sem problema nenhum. Se mudar de ideia, é só me chamar por aqui.`);
    }
    return m('Perdido', 'Retomar sem cobrar, deixando a escolha com a pessoa.',
      `${oi} ${equipe} Faz um tempo que conversamos${sobre}. Se ainda fizer sentido para você, posso te atualizar e tirar dúvidas. Se preferir não receber mensagens, é só me avisar.`);
  }

  if (lead.situacao === 'Consulta agendada' || lead.situacao === 'Procedimento agendado') {
    const o = lead.situacao === 'Consulta agendada' ? 'sua consulta' : 'seu procedimento';
    const data = (lead.dataAgendamento || lead.proximaAcaoEm || '').slice(0, 10);
    const hora = lead.horarioAgendamento ? ` às ${lead.horarioAgendamento}` : '';
    const com = lead.profissionalAgendamento ? ` com ${lead.profissionalAgendamento}` : '';
    if (lead.statusConfirmacaoAgendamento === 'Cancelada') {
      return m('Agendamento cancelado', 'Remarcar.', `${oi} ${equipe} Vi que ${o} foi cancelado. Quer que eu procure um novo horário? Me diga os dias e períodos que funcionam melhor.`);
    }
    if (!data) return m('Agendado sem data', 'Combinar a data.', `${oi} ${equipe} Vamos fechar a data de ${o}? Me diga os dias e períodos que funcionam melhor para você.`);
    if (data < hoje) {
      return m('Data já passou', 'Registre antes se compareceu ou faltou. Use a mensagem se a pessoa não veio.',
        `${oi} ${equipe} Não conseguimos nos encontrar no dia ${dataCurta(data)}. Está tudo bem? Se quiser, remarco para um horário melhor para você.`);
    }
    if (data === hoje) return m('É hoje', 'Garantir a presença.', `${oi} Passando para lembrar de ${o} hoje${hora}${com}. Se acontecer algum imprevisto, me avise por aqui.`);
    if (data === somarDias(hoje, 1)) {
      return m('Véspera', 'Confirmar a presença.', `${oi} ${equipe} Confirmando ${o} amanhã, ${dataCurta(data)}${hora}${com}. Posso confirmar sua presença?`);
    }
    return m('Agendado', 'Registrar o combinado.', `${oi} ${equipe} ${o.charAt(0).toUpperCase() + o.slice(1)} está marcad${o.startsWith('sua') ? 'a' : 'o'} para ${dataCurta(data)}${hora}${com}. Qualquer dúvida até lá, é só me chamar.`);
  }

  if (lead.situacao === 'Em captação') {
    return de('Primeiro interesse, ainda sem conversa', [
      ['Receber e entender o que a pessoa busca.', `${oi} ${equipe} Recebemos seu contato${sobre}. Para te orientar melhor: o que você gostaria de melhorar?`],
      ['Facilitar a resposta.', `${oi} Conseguiu ver minha mensagem? Pode responder do seu jeito: é uma primeira vez${tema ? ` com ${tema}` : ''} ou você já fez antes?`],
      ['Explicar o próximo passo.', `${oi} O primeiro passo aqui é uma avaliação, para entender o seu caso e indicar o que faz sentido. Quer que eu te explique como funciona?`],
      ['Descobrir a dúvida que está travando.', `${oi} Ficou alguma dúvida${sobre}, como valores, tempo ou cuidados? Me conta que eu te respondo.`],
      ['Encerrar com a porta aberta.', `${oi} Não quero encher suas mensagens, então vou parar por aqui. Quando quiser conversar${sobre}, é só me chamar.`],
    ]);
  }

  if (lead.situacao === 'Em negociação') {
    const marcada = (lead.dataAgendamento || '').slice(0, 10);
    if (n === 0 && marcada && marcada <= hoje && marcada > somarDias(hoje, -30) && !lead.etapaPorSituacao?.['Pós consulta']) {
      return m('Faltou à consulta', 'Remarcar sem constranger.',
        `${oi} ${equipe} Sentimos sua falta no dia ${dataCurta(lead.dataAgendamento)}. Acontece! Quer remarcar? Me diga se prefere manhã ou tarde.`);
    }
    return de('Já respondeu, falta marcar', [
      ['Convidar para a avaliação.', `${oi} Pelo que conversamos${sobre}, o ideal é fazer uma avaliação. Você prefere manhã ou tarde?`],
      ['Tirar a dúvida antes de marcar.', `${oi} Ficou alguma dúvida para marcar sua avaliação? Posso te explicar como ela funciona e quanto tempo leva.`],
      ['Facilitar a escolha do dia.', `${oi} Quais dias da semana costumam ser mais tranquilos para você? Procuro um horário que caiba na sua rotina.`],
      ['Entender o que está impedindo.', `${oi} Quero entender: o que está pesando mais agora, o momento, o horário ou o investimento? Assim vejo como te ajudar.`],
      ['Encerrar com a porta aberta.', `${oi} Vou deixar você à vontade. Quando for um bom momento para a avaliação, me chame por aqui.`],
    ]);
  }

  if (lead.situacao === 'Pós consulta') {
    return de('Consultou, ainda não fechou', [
      ['Agradecer e abrir para dúvidas.', `${oi} Foi muito bom receber você. Ficou alguma dúvida da sua avaliação${sobre}?`],
      ['Conferir o entendimento do plano.', `${oi} Conseguiu pensar no plano apresentado? Se alguma parte não ficou clara, posso explicar ou levar a pergunta para a profissional.`],
      ['Descobrir a objeção.', `${oi} Para eu te ajudar: o que falta para decidir? Valor, forma de pagamento, receio sobre o procedimento ou agenda?`],
      ['Propor o próximo passo.', `${oi} Se fizer sentido para você, podemos escolher uma data e revisar as condições juntos. Quer que eu veja as opções?`],
      ['Encerrar com a porta aberta.', `${oi} Vou parar de insistir, combinado? O que conversamos na sua avaliação fica registrado, e quando quiser retomar é só chamar.`],
    ]);
  }

  if (lead.situacao === 'Pós procedimento') {
    return de('Fez o procedimento', [
      ['Saber como a pessoa está.', `${oi} ${equipe} Como você está depois do procedimento? Ficou alguma dúvida sobre os cuidados? Se notar algo diferente, me conte que levo à profissional.`],
      ['Acompanhar a primeira semana.', `${oi} Já faz cerca de uma semana. Como está sendo a recuperação? Alguma coisa te incomodando ou gerando dúvida?`],
      ['Ouvir a percepção do resultado.', `${oi} Passando para saber o que você está achando até aqui. Pode falar com toda a sinceridade.`],
      ['Marcar o retorno.', `${oi} Chegou a época do seu retorno. Vamos marcar? Me diga se prefere manhã ou tarde.`],
    ]);
  }

  if (lead.situacao === 'Reativação') {
    const jaFez = Boolean(lead.dataEntradaSituacao?.['Pós procedimento'] || lead.etapaPorSituacao?.['Pós procedimento'] || lead.statusVenda === 'Venda feita');
    return jaFez
      ? de('Já é paciente, hora de voltar', [
          ['Retomar o relacionamento.', `${oi} ${equipe} Faz um tempo desde o seu último atendimento. Como você está se sentindo com o resultado?`],
          ['Sugerir reavaliação.', `${oi} Que tal uma reavaliação para ver se é hora de algum cuidado de manutenção? Posso ver um horário.`],
          ['Abrir para outro interesse.', `${oi} Tem alguma coisa que você anda querendo melhorar? Posso levar para a avaliação.`],
          ['Facilitar a agenda.', `${oi} Se quiser voltar, me diga os dias que funcionam melhor e eu organizo para você.`],
          ['Encerrar com a porta aberta.', `${oi} Fico por aqui. Quando quiser voltar, será um prazer te receber.`],
        ])
      : de('Conversou há tempos e não avançou', [
          ['Retomar o assunto.', `${oi} ${equipe} Há um tempo você falou com a gente${sobre}. Isso ainda está nos seus planos?`],
          ['Atualizar o que mudou.', `${oi} Se quiser, te explico como está funcionando a avaliação hoje. Quer saber?`],
          ['Entender o momento.', `${oi} Agora é um momento melhor para pensar nisso, ou prefere que eu volte mais para frente?`],
          ['Convidar para avaliação.', `${oi} Quer marcar uma avaliação sem compromisso de fechar nada no dia? Me diga o melhor período.`],
          ['Encerrar com a porta aberta.', `${oi} Não vou insistir. Quando quiser retomar, é só me chamar.`],
        ]);
  }

  // Nutrição: contato leve, de relacionamento
  return de('Sem decisão agora, manter relacionamento', [
    ['Avisar que vai manter contato leve.', `${oi} ${equipe} Tudo bem não decidir agora. Posso te mandar de vez em quando informações${sobre}? Se não quiser, é só avisar.`],
    ['Abrir para dúvidas.', `${oi} Qual é a sua maior dúvida${sobre}? Posso trazer a resposta para você.`],
    ['Explicar a avaliação.', `${oi} Muita gente não sabe como é a avaliação. Quer que eu te conte o passo a passo?`],
    ['Falar de cuidado diário.', `${oi} Como está sua rotina de cuidados em casa? Se tiver dúvida, pergunto à profissional para você.`],
    ['Saber o que interessa hoje.', `${oi} Seu interesse continua o mesmo ou mudou? Assim só te mando o que fizer sentido.`],
    ['Tratar receios comuns.', `${oi} Tem algum receio que te faz adiar? Pode falar à vontade.`],
    ['Perguntar sobre o momento.', `${oi} Existe alguma data ou ocasião para a qual você queira se preparar? Podemos planejar com antecedência.`],
    ['Falar de investimento.', `${oi} Se o que pesa é o investimento, posso explicar as formas de pagamento. Quer saber?`],
    ['Convidar.', `${oi} Quer vir conhecer a clínica e fazer uma avaliação? Me diga o melhor período.`],
    ['Encerrar com a porta aberta.', `${oi} Vou encerrar os envios por aqui. Quando quiser, a conversa continua.`],
  ]);
}

export const linkWhatsApp = (telefone: string, texto?: string) => {
  const d = telefone.replace(/\D/g, '');
  return `https://wa.me/${d.length <= 11 ? '55' : ''}${d}${texto ? `?text=${encodeURIComponent(texto)}` : ''}`;
};
