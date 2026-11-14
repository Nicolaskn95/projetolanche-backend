import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { LOJAS } from './aplicacao/portas/lojas.porta';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from './aplicacao/portas/repositorio-lojas.porta';
import { ServicoLojas } from './aplicacao/servico-lojas';
import {
  lojasEsquema,
  MODELO_LOJAS,
} from './infraestrutura/saida/lojas.esquema';
import { RepositorioLojasMongodb } from './infraestrutura/saida/repositorio-lojas.mongodb';

/** Na fatia B1, só o necessário para o cadastro: criar a loja e ler nome e slug (porta LOJAS). */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_LOJAS, schema: lojasEsquema }]),
  ],
  providers: [
    provedorRepositorio(
      REPOSITORIO_LOJAS,
      MODELO_LOJAS,
      RepositorioLojasMongodb,
    ),
    {
      provide: LOJAS,
      inject: [REPOSITORIO_LOJAS],
      useFactory: (repositorio: RepositorioLojas) =>
        new ServicoLojas(repositorio),
    },
  ],
  exports: [LOJAS],
})
export class LojasModule {}
