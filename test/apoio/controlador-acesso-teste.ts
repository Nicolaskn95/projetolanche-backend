import { Controller, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { sign } from 'jsonwebtoken';
import type { App } from 'supertest/types';

import type { ConteudoTokenAcesso, DefinicaoRota } from '../../src/contratos';
import { AutenticacaoCompartilhadaModule } from '../../src/compartilhado/autenticacao/autenticacao-compartilhada.module';
import { SessaoAtual } from '../../src/compartilhado/autenticacao/sessao-atual';
import { CONFIGURACAO } from '../../src/compartilhado/configuracao/configuracao';
import { ConfiguracaoModule } from '../../src/compartilhado/configuracao/configuracao.module';
import { configurarAplicacao } from '../../src/compartilhado/configurar-aplicacao';
import { Rota } from '../../src/compartilhado/rotas/rota.decorator';
import { TenantAtual } from '../../src/compartilhado/tenant/tenant-atual.decorator';
import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import { RELOGIO } from '../../src/compartilhado/tempo/relogio.porta';
import { TempoModule } from '../../src/compartilhado/tempo/tempo.module';
import { SITUACAO_PAINEL } from '../../src/compartilhado/autenticacao/situacao-painel.porta';
import { SESSAO_ATIVA } from '../../src/compartilhado/autenticacao/sessao-ativa.porta';
import { CONFIGURACAO_TESTE } from './configuracao-teste';
import { SessoesAtivasMemoria } from './sessoes-ativas.memoria';
import { RegistroFalso } from './registro.falso';
import { SituacaoLojaMemoria } from './situacao-loja.memoria';
import { RelogioFixo } from './relogio.fixo';

/**
 * Rotas de mentira para provar as guardas antes de existir rota de lojista (fatia B2).
 * Seguem o formato DefinicaoRota dos contratos, como as rotas reais.
 */
export const rotaTesteLojista = {
  metodo: 'GET',
  caminho: '/api/painel/teste-acesso',
  acesso: 'lojista',
  descricao: 'Só para teste: devolve o tenant e a sessão atuais.',
  entrada: {},
  saida: { status: 200 },
  erros: ['NAO_AUTENTICADO', 'ACESSO_NEGADO'],
} as const satisfies DefinicaoRota;

export const rotaTesteSuperAdmin = {
  ...rotaTesteLojista,
  caminho: '/api/admin/teste-acesso',
  acesso: 'super_admin',
} as const satisfies DefinicaoRota;

export const rotaTesteAlteracaoPainel = {
  ...rotaTesteLojista,
  metodo: 'POST',
  caminho: '/api/painel/teste-alteracao',
  erros: ['NAO_AUTENTICADO', 'ACESSO_NEGADO', 'PAINEL_SOMENTE_LEITURA'],
} as const satisfies DefinicaoRota;

export const rotaTestePublica = {
  ...rotaTesteLojista,
  caminho: '/api/publico/teste-acesso',
  acesso: 'publico',
  erros: [],
} as const satisfies DefinicaoRota;

@Controller()
class ControladorAcessoTeste {
  @Rota(rotaTesteLojista)
  lojista(
    @TenantAtual() tenantId: TenantId,
    @SessaoAtual() sessao: ConteudoTokenAcesso,
  ): object {
    return { tenantId, sessao };
  }

  @Rota(rotaTesteSuperAdmin)
  superAdmin(@SessaoAtual() sessao: ConteudoTokenAcesso): object {
    return { sessao };
  }

  @Rota(rotaTesteAlteracaoPainel)
  alteracao(): object {
    return { alterou: true };
  }

  @Rota(rotaTestePublica)
  publica(): object {
    return { publica: true };
  }
}

/** Instante do relógio da aplicação de teste, em segundos (como o `iat` do JWT). */
export const AGORA_SEGUNDOS = new RelogioFixo().agora().getTime() / 1000;

/** Assina um token como o emissor real, com o `iat` no relógio da aplicação de teste. */
export function assinarToken(
  conteudo: object,
  {
    segredo = CONFIGURACAO_TESTE.jwtSegredo,
    iat = AGORA_SEGUNDOS,
    validadeSegundos = 900,
  } = {},
): string {
  return sign({ ...conteudo, iat }, segredo, {
    algorithm: 'HS256',
    expiresIn: validadeSegundos,
  });
}

/** Sobe só a camada HTTP com as guardas reais e o controlador de teste, sem banco. */
export async function subirAplicacaoAcesso(
  lojas = new SituacaoLojaMemoria(),
  sessoes = new SessoesAtivasMemoria(),
): Promise<INestApplication<App>> {
  const modulo = await Test.createTestingModule({
    imports: [ConfiguracaoModule, TempoModule, AutenticacaoCompartilhadaModule],
    controllers: [ControladorAcessoTeste],
    providers: [
      { provide: SITUACAO_PAINEL, useValue: lojas },
      { provide: SESSAO_ATIVA, useValue: sessoes },
    ],
  })
    .overrideProvider(CONFIGURACAO)
    .useValue(CONFIGURACAO_TESTE)
    .overrideProvider(RELOGIO)
    .useValue(new RelogioFixo())
    .compile();
  const app = modulo.createNestApplication<NestExpressApplication>({
    logger: new RegistroFalso(),
  });
  configurarAplicacao(app, CONFIGURACAO_TESTE);
  await app.init();
  return app;
}
