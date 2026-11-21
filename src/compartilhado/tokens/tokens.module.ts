import { Global, Module } from '@nestjs/common';

import { TokensAleatoriosCrypto } from './tokens-aleatorios.crypto';
import { TOKENS_ALEATORIOS } from './tokens-aleatorios.porta';

/** Global, como o TempoModule: o gerador serve à autenticação e aos pedidos. */
@Global()
@Module({
  providers: [{ provide: TOKENS_ALEATORIOS, useClass: TokensAleatoriosCrypto }],
  exports: [TOKENS_ALEATORIOS],
})
export class TokensModule {}
