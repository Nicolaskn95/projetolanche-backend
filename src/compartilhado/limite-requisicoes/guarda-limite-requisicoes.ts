import {
  Inject,
  Injectable,
  type CanActivate,
  type ExecutionContext,
  type Type,
} from '@nestjs/common';
import type { Request } from 'express';

import type { DefinicaoRota } from '../../contratos';
import {
  CONTADOR_REQUISICOES,
  type ContadorRequisicoes,
} from './contador-requisicoes.porta';
import {
  chaveContador,
  conferirContagem,
  LIMITE_REQUISICOES,
  rotaTemLimite,
} from './limite-requisicoes';

/**
 * Guardas que o decorador Rota aplica antes das de acesso: a de limite de requisições, quando o
 * contrato da rota prevê LIMITE_REQUISICOES. Uma classe por rota, para cada uma ter seu contador
 * e ainda receber o ContadorRequisicoes por injeção.
 */
export function guardasDoLimite(definicao: DefinicaoRota): Type<CanActivate>[] {
  if (!rotaTemLimite(definicao)) return [];

  @Injectable()
  class GuardaLimiteRequisicoes implements CanActivate {
    constructor(
      @Inject(CONTADOR_REQUISICOES)
      private readonly contador: ContadorRequisicoes,
    ) {}

    async canActivate(contexto: ExecutionContext): Promise<boolean> {
      const ip = String(contexto.switchToHttp().getRequest<Request>().ip);
      const contagem = await this.contador.contar(
        chaveContador(definicao, ip),
        LIMITE_REQUISICOES.janelaSegundos,
      );
      conferirContagem(contagem);
      return true;
    }
  }
  return [GuardaLimiteRequisicoes];
}
