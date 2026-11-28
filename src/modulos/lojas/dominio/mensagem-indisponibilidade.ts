import type { DiaSemana } from '../../../contratos';
import type { DisponibilidadeParaPedidos } from './disponibilidade';
import { diaEHoraEm } from './horario-funcionamento';

/** Como o dia aparece na mensagem ao cliente. */
const NOMES_DIAS: Record<DiaSemana, string> = {
  domingo: 'domingo',
  segunda: 'segunda',
  terca: 'terça',
  quarta: 'quarta',
  quinta: 'quinta',
  sexta: 'sexta',
  sabado: 'sábado',
};

const FECHADA = 'A loja está fechada agora.';

const SEM_HORA_PARA_ACABAR = {
  sem_endereco: 'A loja ainda não está recebendo pedidos.',
  pausada: 'A loja pausou o recebimento de pedidos.',
  bloqueada: 'Esta loja não está recebendo pedidos no momento.',
} as const;

function mensagemFechada(proximaAberturaEm: Date | null): string {
  if (proximaAberturaEm === null) return FECHADA;
  const { dia, hora } = diaEHoraEm(proximaAberturaEm);
  return `${FECHADA} Abre ${NOMES_DIAS[dia]} às ${hora}.`;
}

/**
 * Mensagem de LOJA_INDISPONIVEL (ARQUITETURA.md, seção 11.10, passo 4): o motivo e, quando houver,
 * a próxima abertura no fuso da loja (RF20). `null` quando a loja recebe pedidos.
 */
export function mensagemIndisponibilidade(
  disponibilidade: DisponibilidadeParaPedidos,
): string | null {
  if (disponibilidade.recebendoPedidos) return null;
  if (disponibilidade.motivoIndisponibilidade === 'fechada') {
    return mensagemFechada(disponibilidade.proximaAberturaEm);
  }
  return SEM_HORA_PARA_ACABAR[disponibilidade.motivoIndisponibilidade];
}
