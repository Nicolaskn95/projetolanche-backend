import type { DetalheErro } from '../../../contratos';
import { ErroAplicacao } from '../../../compartilhado/erros/erro-aplicacao';
import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';
import { formatarReais } from './reais';

/** Erros de negócio da criação do pedido (ARQUITETURA.md, seção 11.10). */

export const totalAcimaDoMaximo = fabricaErroDeCampo(
  'VALIDACAO',
  'Confira os campos informados.',
  'itens',
  'O valor do pedido é maior que o permitido.',
);

export function trocoInsuficiente(total: number): ErroAplicacao {
  return fabricaErroDeCampo(
    'TROCO_INSUFICIENTE',
    'O troco precisa ser para um valor igual ou maior que o total do pedido.',
    'pagamento.trocoPara',
    `Informe um valor igual ou maior que ${formatarReais(total)}.`,
  )();
}

/** Mensagem com quanto falta (aceite do RF25). */
export function pedidoMinimoNaoAtingido(
  falta: number,
  pedidoMinimo: number,
): ErroAplicacao {
  return new ErroAplicacao(
    'PEDIDO_MINIMO_NAO_ATINGIDO',
    `Faltam ${formatarReais(falta)} para o pedido mínimo de ${formatarReais(pedidoMinimo)}.`,
  );
}

/** Uma divergência por item, no campo `itens.<índice na lista enviada>` (seção 5.6). */
export function carrinhoDesatualizado(
  detalhes: readonly DetalheErro[],
): ErroAplicacao {
  return new ErroAplicacao(
    'CARRINHO_DESATUALIZADO',
    'O cardápio mudou desde que você montou o carrinho. Confira os itens destacados.',
    detalhes,
  );
}

/** A mensagem vem da loja: o motivo e, quando houver, a próxima abertura (RF20). */
export function lojaIndisponivel(mensagem: string): ErroAplicacao {
  return new ErroAplicacao('LOJA_INDISPONIVEL', mensagem);
}

/** Bairro fora da área de entrega: o Delivery é bloqueado e a Retirada é oferecida (RF20). */
export const bairroNaoAtendido = fabricaErroDeCampo(
  'BAIRRO_NAO_ATENDIDO',
  'A loja não entrega neste bairro. Você pode escolher a Retirada no Local.',
  'entrega.endereco.bairro',
  'Bairro fora da área de entrega.',
);
