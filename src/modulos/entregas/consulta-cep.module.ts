import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';

import {
  CONFIGURACAO,
  type Configuracao,
} from '../../compartilhado/configuracao/configuracao';
import { CONEXAO_REDIS } from '../../compartilhado/filas/conexao-redis';
import { CONSULTA_CEP } from './aplicacao/portas/consulta-cep.porta';
import { CacheTextoRedis } from './infraestrutura/saida/cache-texto.redis';
import { ConsultaCepEncadeada } from './infraestrutura/saida/consulta-cep.encadeada';
import { FonteCepFetch } from './infraestrutura/saida/fonte-cep.fetch';
import { converterRespostaBrasilApi } from './infraestrutura/saida/resposta-brasilapi';
import { converterRespostaOpenCep } from './infraestrutura/saida/resposta-opencep';
import { converterRespostaViaCep } from './infraestrutura/saida/resposta-viacep';

/**
 * A porta CONSULTA_CEP (cadeia ViaCEP, BrasilAPI e OpenCEP com cache, RNF16) para quem precisa dela: a consulta do
 * cliente no checkout (entregas) e a do endereço da loja no painel (lojas). Fica à parte para o
 * módulo lojas não depender do módulo entregas, que já depende dele.
 */
@Module({
  providers: [
    {
      provide: CONSULTA_CEP,
      inject: [CONFIGURACAO, CONEXAO_REDIS],
      useFactory: (configuracao: Configuracao, redis: Redis) =>
        new ConsultaCepEncadeada(
          [
            {
              fonte: new FonteCepFetch(
                (cep) => `${configuracao.viacepUrl}/${cep}/json/`,
              ),
              converter: converterRespostaViaCep,
            },
            {
              fonte: new FonteCepFetch(
                (cep) => `${configuracao.brasilapiUrl}/${cep}`,
              ),
              converter: converterRespostaBrasilApi,
            },
            {
              fonte: new FonteCepFetch(
                (cep) => `${configuracao.opencepUrl}/${cep}`,
              ),
              converter: converterRespostaOpenCep,
            },
          ],
          new CacheTextoRedis(redis),
        ),
    },
  ],
  exports: [CONSULTA_CEP],
})
export class ConsultaCepModule {}
