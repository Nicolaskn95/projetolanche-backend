import type { Redis } from 'ioredis';

import type { ContadorRequisicoes } from './contador-requisicoes.porta';

/**
 * Soma e, só na primeira requisição da janela, define a validade, num único passo atômico:
 * a janela não é empurrada pelas requisições seguintes e a chave nunca fica sem validade.
 */
const SCRIPT_CONTAR = `
local total = redis.call('INCR', KEYS[1])
if total == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return total
`;

/** Contadores do limite de requisições no Redis (RNF08), com janela fixa por chave. */
export class ContadorRequisicoesRedis implements ContadorRequisicoes {
  constructor(private readonly redis: Redis) {}

  async contar(chave: string, janelaSegundos: number): Promise<number> {
    return Number(
      await this.redis.eval(SCRIPT_CONTAR, 1, chave, janelaSegundos),
    );
  }
}
