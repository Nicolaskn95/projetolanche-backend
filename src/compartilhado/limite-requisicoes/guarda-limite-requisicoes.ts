import {
  Inject,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
  type Type,
} from '@nestjs/common';
import type { Request } from 'express';

import type { DefinicaoRota } from '../../contratos';
import { comTempoLimite } from '../tempo/com-tempo-limite';
import {
  CONTADOR_REQUISICOES,
  TEMPO_LIMITE_CONTADOR_MS,
  type ContadorRequisicoes,
} from './contador-requisicoes.porta';
import {
  chaveContador,
  CONTAGEM_INDISPONIVEL,
  conferirContagem,
  LIMITE_REQUISICOES,
  maximoDaRota,
  rotaTemLimite,
} from './limite-requisicoes';

/**
 * Guardas que o decorador Rota aplica antes das de acesso: a de limite de requisições, quando o
 * contrato da rota prevê LIMITE_REQUISICOES. Uma classe por rota, para cada uma ter seu contador
 * e ainda receber o ContadorRequisicoes por injeção.
 */
const registro = new Logger('LimiteRequisicoes');

export function guardasDoLimite(definicao: DefinicaoRota): Type<CanActivate>[] {
  if (!rotaTemLimite(definicao)) return [];

  @Injectable()
  class GuardaLimiteRequisicoes implements CanActivate {
    constructor(
      @Inject(CONTADOR_REQUISICOES)
      private readonly contador: ContadorRequisicoes,
      @Inject(TEMPO_LIMITE_CONTADOR_MS)
      private readonly tempoLimiteMs: number,
    ) {}

    async canActivate(contexto: ExecutionContext): Promise<boolean> {
      const ip = String(contexto.switchToHttp().getRequest<Request>().ip);
      const contagem = await comTempoLimite(
        this.contador.contar(
          chaveContador(definicao, ip),
          LIMITE_REQUISICOES.janelaSegundos,
        ),
        this.tempoLimiteMs,
      ).catch(() => {
        // Sem a mensagem do erro: ela pode trazer a chave, que leva o IP (RNF13).
        registro.error(
          `Contador do limite de requisições indisponível em ${definicao.metodo} ${definicao.caminho}; a requisição segue sem limite.`,
        );
        return CONTAGEM_INDISPONIVEL;
      });
      conferirContagem(contagem, maximoDaRota(definicao));
      return true;
    }
  }
  return [GuardaLimiteRequisicoes];
}
