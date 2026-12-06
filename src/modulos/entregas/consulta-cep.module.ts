import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { CONEXAO_REDIS } from '../../compartilhado/filas/conexao-redis';
import { CONSULTA_CEP } from './aplicacao/portas/consulta-cep.porta';
import { CacheTextoRedis } from './infraestrutura/saida/cache-texto.redis';
import { ConsultaCepViaCep } from './infraestrutura/saida/consulta-cep.viacep';
import { FonteViaCepFetch } from './infraestrutura/saida/fonte-viacep.fetch';

/**
 * A porta CONSULTA_CEP (serviço de CEP com cache, RNF16) para quem precisa dela: a consulta do
 * cliente no checkout (entregas) e a do endereço da loja no painel (lojas). Fica à parte para o
 * módulo lojas não depender do módulo entregas, que já depende dele.
 */
@Module({
  providers: [
    {
      provide: CONSULTA_CEP,
      inject: [CONFIGURACAO, CONEXAO_REDIS],
      useFactory: (configuracao: Configuracao, redis: Redis) =>
        new ConsultaCepViaCep(
          new FonteViaCepFetch(configuracao.viacepUrl),
          new CacheTextoRedis(redis),
        ),
    },
  ],
  exports: [CONSULTA_CEP],
})
export class ConsultaCepModule {}
