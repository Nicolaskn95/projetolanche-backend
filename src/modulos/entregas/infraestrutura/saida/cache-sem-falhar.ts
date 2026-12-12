import type { Logger } from '@nestjs/common';

import {
  comTempoLimite,
  TEMPO_LIMITE_CURTO_MS,
} from '../../../../compartilhado/tempo/com-tempo-limite';
import type { CacheTexto } from './consulta-cep.encadeada';

/**
 * Base dos decoradores de cache dos mapas (S6-16): guarda a porta decorada e o cache, e nunca deixa uma falha do cache
 * derrubar a consulta: erro ou demora vira o valor padrão, com log fixo (falha aberta).
 */
export abstract class DecoradorComCache<Porta> {
  constructor(
    protected readonly interna: Porta,
    protected readonly cache: CacheTexto,
  ) {}

  protected semFalhar<T>(
    operacao: Promise<T>,
    padrao: T,
    registro: Logger,
  ): Promise<T> {
    return comTempoLimite(operacao, TEMPO_LIMITE_CURTO_MS).catch(() => {
      registro.error('Cache de mapas indisponível; a consulta segue sem ele.');
      return padrao;
    });
  }
}
