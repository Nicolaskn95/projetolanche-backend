import {
  createParamDecorator,
  type ExecutionContext,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';

import type { ProvedorPix } from '../../../../contratos';
import type { RequisicaoNotificacao } from '../../aplicacao/portas/provedor-pix.porta';

/**
 * Cabeçalhos, query string e bytes exatos do corpo da notificação do webhook, para o adaptador
 * conferir a assinatura (seção 11.17, RNF08). Sem corpo, o corpo bruto é vazio.
 */
export function notificacaoPixDe(
  requisicao: RawBodyRequest<Request>,
): RequisicaoNotificacao {
  return {
    cabecalhos: requisicao.headers,
    consulta: requisicao.query,
    corpoBruto:
      requisicao.rawBody === undefined ? Buffer.alloc(0) : requisicao.rawBody,
  };
}

/** A notificação do webhook do provedor da rota. */
export interface NotificacaoDoProvedor {
  readonly provedor: ProvedorPix;
  readonly requisicao: RequisicaoNotificacao;
}

/** `@NotificacaoPix('pagbank') notificacao: NotificacaoDoProvedor` */
export const NotificacaoPix = createParamDecorator(
  (
    provedor: ProvedorPix,
    contexto: ExecutionContext,
  ): NotificacaoDoProvedor => ({
    provedor,
    requisicao: notificacaoPixDe(
      contexto.switchToHttp().getRequest<RawBodyRequest<Request>>(),
    ),
  }),
);
