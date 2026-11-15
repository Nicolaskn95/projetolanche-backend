import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { GravacaoImagens } from '../../compartilhado/imagens/gravacao-imagens';
import { ImagensModule } from '../../compartilhado/imagens/imagens.module';
import { ConfigurarLoja } from './aplicacao/casos-de-uso/configurar-loja.caso-de-uso';
import { TrocarLogo } from './aplicacao/casos-de-uso/trocar-logo.caso-de-uso';
import { LOJAS } from './aplicacao/portas/lojas.porta';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from './aplicacao/portas/repositorio-lojas.porta';
import { ServicoLojas } from './aplicacao/servico-lojas';
import { LojaControlador } from './infraestrutura/entrada/loja.controlador';
import {
  lojasEsquema,
  MODELO_LOJAS,
} from './infraestrutura/saida/lojas.esquema';
import { RepositorioLojasMongodb } from './infraestrutura/saida/repositorio-lojas.mongodb';

/**
 * Loja: a porta LOJAS para os outros módulos (o cadastro cria a loja por ela) e as rotas do painel
 * de dados, horários e cor (fatia B5) e do logo (fatia B6).
 */
@Module({
  imports: [
    MongooseModule.forFeature([{ name: MODELO_LOJAS, schema: lojasEsquema }]),
    ImagensModule,
  ],
  controllers: [LojaControlador],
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
    ...[ConfigurarLoja, TrocarLogo].map((CasoDeUso) => ({
      provide: CasoDeUso,
      inject: [REPOSITORIO_LOJAS, GravacaoImagens],
      useFactory: (repositorio: RepositorioLojas, imagens: GravacaoImagens) =>
        new CasoDeUso(repositorio, imagens),
    })),
  ],
  exports: [LOJAS],
})
export class LojasModule {}
