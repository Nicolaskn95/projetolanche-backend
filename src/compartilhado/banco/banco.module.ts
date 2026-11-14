import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import mongoose from 'mongoose';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';
import { UnidadeTrabalhoMongodb } from './unidade-trabalho.mongodb';
import { UNIDADE_TRABALHO } from './unidade-trabalho.porta';

/**
 * Conexão com o MongoDB (conjunto de réplicas rs0, exigido para transações) e a porta de
 * unidade de trabalho, disponível para todos os módulos.
 */
@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) => {
        // Liga a sessão da transação às operações feitas dentro dela (UnidadeTrabalhoMongodb).
        mongoose.set('transactionAsyncLocalStorage', true);
        return { uri: configuracao.mongodbUrl, serverSelectionTimeoutMS: 5000 };
      },
    }),
  ],
  providers: [{ provide: UNIDADE_TRABALHO, useClass: UnidadeTrabalhoMongodb }],
  exports: [UNIDADE_TRABALHO],
})
export class BancoModule {}
