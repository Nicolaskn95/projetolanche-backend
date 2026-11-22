import {
  ROTULOS_STATUS_PEDIDO,
  type DetalheErro,
  type StatusPedido,
} from '../../../contratos';
import {
  ErroAplicacao,
  fabricaErro,
} from '../../../compartilhado/erros/erro-aplicacao';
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

/** Forma `pix` com a loja sem o provedor conectado (RF06, RF29; seção 11.16, passo 8a). */
export const pixIndisponivel = fabricaErroDeCampo(
  'PIX_INDISPONIVEL',
  'Esta loja não está aceitando PIX agora. Escolha outra forma de pagamento.',
  'pagamento.forma',
  'Escolha outra forma de pagamento.',
);

/** Bairro fora da área de entrega: o Delivery é bloqueado e a Retirada é oferecida (RF20). */
export const bairroNaoAtendido = fabricaErroDeCampo(
  'BAIRRO_NAO_ATENDIDO',
  'A loja não entrega neste bairro. Você pode escolher a Retirada no Local.',
  'entrega.endereco.bairro',
  'Bairro fora da área de entrega.',
);

/** Token inexistente ou de outra loja (seção 5.3 do ARQUITETURA.md, RNF14). */
export const pedidoNaoEncontrado = fabricaErro(
  'PEDIDO_NAO_ENCONTRADO',
  'Pedido não encontrado.',
);

/** O cliente só cancela antes da confirmação (RF19; ARQUITETURA.md, seção 11.11, passo 2). */
export const clienteNaoPodeCancelar = fabricaErro(
  'TRANSICAO_STATUS_INVALIDA',
  'O pedido já foi confirmado pela loja. Para cancelar, fale com a loja.',
);

/** O lojista pediu uma mudança fora da seção 5.1 (seção 11.11, passo 2): a mensagem diz o status atual. */
export function transicaoInvalida(atual: StatusPedido): ErroAplicacao {
  return new ErroAplicacao(
    'TRANSICAO_STATUS_INVALIDA',
    `Esta mudança não é permitida: o pedido está em ${ROTULOS_STATUS_PEDIDO[atual]}.`,
  );
}
