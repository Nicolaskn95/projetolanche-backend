import type { DynamicModule, Type } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, type TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { AutenticacaoCompartilhadaModule } from '../../src/compartilhado/autenticacao/autenticacao-compartilhada.module';
import { BancoModule } from '../../src/compartilhado/banco/banco.module';
import { ConfiguracaoModule } from '../../src/compartilhado/configuracao/configuracao.module';
import { FilasModule } from '../../src/compartilhado/filas/filas.module';
import { LimiteRequisicoesModule } from '../../src/compartilhado/limite-requisicoes/limite-requisicoes.module';
import { TempoModule } from '../../src/compartilhado/tempo/tempo.module';
import { TokensModule } from '../../src/compartilhado/tokens/tokens.module';
import { SESSAO_ATIVA } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';
import {
  RELOGIO,
  type Relogio,
} from '../../src/compartilhado/tempo/relogio.porta';
import { SessaoAtiva } from '../../src/modulos/autenticacao/aplicacao/sessao-ativa';
import {
  REPOSITORIO_SESSOES,
  type RepositorioSessoes,
} from '../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import { comSessaoFixaDeTeste } from './sessao-ativa-de-teste';
import { SessaoAtivaModule } from '../../src/modulos/autenticacao/sessao-ativa.module';
import { SituacaoPainelModule } from '../../src/modulos/lojas/situacao-painel.module';

/**
 * Compila os módulos pedidos contra o MongoDB de teste, como a aplicação faria. O FilasModule
 * aponta as filas que algum módulo registre para o Redis de teste; o LimiteRequisicoesModule dá às
 * rotas com limite o contador no mesmo Redis. O TokensModule dá o gerador de tokens aleatórios. O TempoModule e o
 * AutenticacaoCompartilhadaModule dão às guardas das rotas de qualquer módulo com controlador o relógio e o verificador de token; o SituacaoPainelModule, a situação da loja
 * para a guarda do painel somente leitura; o SessaoAtivaModule, a sessão do `sid` para a guarda do token (RF39).
 */
export async function compilarComBanco(
  ...modulos: (Type | DynamicModule)[]
): Promise<TestingModule> {
  return Test.createTestingModule({
    imports: [
      ConfiguracaoModule,
      BancoModule,
      FilasModule,
      LimiteRequisicoesModule,
      TempoModule,
      TokensModule,
      AutenticacaoCompartilhadaModule,
      SituacaoPainelModule,
      SessaoAtivaModule,
      ...modulos,
    ],
  })
    .overrideProvider(SESSAO_ATIVA)
    .useFactory({
      inject: [REPOSITORIO_SESSOES, RELOGIO],
      factory: (sessoes: RepositorioSessoes, relogio: Relogio) =>
        comSessaoFixaDeTeste(new SessaoAtiva(sessoes, relogio)),
    })
    .compile();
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
