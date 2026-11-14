import type { DynamicModule, Type } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { BancoModule } from '../../src/compartilhado/banco/banco.module';
import { ConfiguracaoModule } from '../../src/compartilhado/configuracao/configuracao.module';

/** Compila os módulos pedidos contra o MongoDB de teste, como a aplicação faria. */
export async function compilarComBanco(
  ...modulos: (Type | DynamicModule)[]
): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [ConfiguracaoModule, BancoModule, ...modulos],
  }).compile();
}

/**
 * Garante a coleção e os índices de cada modelo (o Mongoose os cria em segundo plano)
 * e apaga os documentos, para cada teste começar do zero.
 */
export async function limparColecoes(
  modulo: TestingModule,
  ...nomesModelos: string[]
): Promise<void> {
  for (const nome of nomesModelos) {
    const modelo = modulo.get<Model<unknown>>(getModelToken(nome), {
      strict: false,
    });
    await modelo.init();
    await modelo.deleteMany({});
  }
}
