import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { provedorRepositorio } from '../../compartilhado/banco/repositorio-mongoose';
import { CLIENTES } from './aplicacao/portas/clientes.porta';
import {
  REPOSITORIO_CLIENTES,
  type RepositorioClientes,
} from './aplicacao/portas/repositorio-clientes.porta';
import { ListarClientes } from './aplicacao/casos-de-uso/listar-clientes.caso-de-uso';
import { ServicoClientes } from './aplicacao/servico-clientes';
import { ClientesControlador } from './infraestrutura/entrada/clientes.controlador';
import {
  clientesEsquema,
  MODELO_CLIENTES,
} from './infraestrutura/saida/clientes.esquema';
import { RepositorioClientesMongodb } from './infraestrutura/saida/repositorio-clientes.mongodb';

/**
 * Clientes da loja (fatia B17, RF04, RF16): criados ou atualizados com cada pedido pela porta
 * CLIENTES (ARQUITETURA-BACKEND.md, seção 2.6); a lista do painel (fatia B41, RF13).
 */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MODELO_CLIENTES, schema: clientesEsquema },
    ]),
  ],
  controllers: [ClientesControlador],
  providers: [
    provedorRepositorio(
      REPOSITORIO_CLIENTES,
      MODELO_CLIENTES,
      RepositorioClientesMongodb,
    ),
    {
      provide: CLIENTES,
      inject: [REPOSITORIO_CLIENTES],
      useFactory: (repositorio: RepositorioClientes) =>
        new ServicoClientes(repositorio),
    },
    {
      provide: ListarClientes,
      inject: [REPOSITORIO_CLIENTES],
      useFactory: (repositorio: RepositorioClientes) =>
        new ListarClientes(repositorio),
    },
  ],
  exports: [CLIENTES],
})
export class ClientesModule {}
