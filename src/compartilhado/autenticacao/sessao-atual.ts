import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

import type { ConteudoTokenAcesso } from '../../contratos';

/** Requisição depois da guarda do token de acesso, que guarda nela o conteúdo do token. */
export interface RequisicaoAutenticada extends Request {
  sessaoAtual?: ConteudoTokenAcesso;
}

export function gravarSessaoAtual(
  requisicao: RequisicaoAutenticada,
  conteudo: ConteudoTokenAcesso,
): void {
  requisicao.sessaoAtual = conteudo;
}

/** Sem sessão é erro de programação: a rota não declara acesso lojista nem super_admin. */
export function lerSessaoAtual(
  requisicao: RequisicaoAutenticada,
): ConteudoTokenAcesso {
  if (requisicao.sessaoAtual === undefined) {
    throw new Error('A rota não passou pela guarda do token de acesso.');
  }
  return requisicao.sessaoAtual;
}

export function sessaoDoContexto(
  contexto: ExecutionContext,
): ConteudoTokenAcesso {
  return lerSessaoAtual(
    contexto.switchToHttp().getRequest<RequisicaoAutenticada>(),
  );
}

/** Entrega ao parâmetro do controlador o conteúdo do token de acesso já validado. */
export const SessaoAtual = createParamDecorator(
  (_dados: unknown, contexto: ExecutionContext) => sessaoDoContexto(contexto),
);
