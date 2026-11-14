import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { CONFIGURACAO, type Configuracao } from '../configuracao/configuracao';

/** Conexão com o MongoDB (conjunto de réplicas rs0, exigido para transações). */
@Module({
  imports: [
    MongooseModule.forRootAsync({
      inject: [CONFIGURACAO],
      useFactory: (configuracao: Configuracao) => ({
        uri: configuracao.mongodbUrl,
        serverSelectionTimeoutMS: 5000,
      }),
    }),
  ],
})
export class BancoModule {}
