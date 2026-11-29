import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import { respostaErroSchema } from '../../../../src/contratos';
import {
  assinarToken,
  subirAplicacaoAcesso,
} from '../../../apoio/controlador-acesso-teste';
import { SituacaoLojaMemoria } from '../../../apoio/situacao-loja.memoria';

const TENANT = '65a1b2c3d4e5f60718293a4b';
const LOJISTA = {
  sub: '0000000000000000000000aa',
  papel: 'lojista',
  tenantId: TENANT,
};
const SUPER_ADMIN = { sub: '0000000000000000000000bb', papel: 'super_admin' };
const CRIADA_EM = new Date('2026-01-01T00:00:00Z');

describe('guarda do painel somente leitura (HTTP, com o controlador de teste)', () => {
  const lojas = new SituacaoLojaMemoria();
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await subirAplicacaoAcesso(lojas);
  });
  afterAll(async () => {
    await app.close();
  });

  const alterar = (token?: string) => {
    const requisicao = request(app.getHttpServer()).post(
      '/api/painel/teste-alteracao',
    );
    return token === undefined
      ? requisicao
      : requisicao.set('Authorization', `Bearer ${token}`);
  };

  it.each([
    ['bloqueada por falta de pagamento', 'bloqueada', false],
    ['bloqueada pelo Super Admin', 'bloqueada', true],
  ] as const)('recusa com a loja %s', async (_nome, situacao, manual) => {
    lojas.incluir(TENANT, CRIADA_EM, situacao, manual);

    const resposta = await alterar(assinarToken(LOJISTA));

    expect(resposta.status).toBe(403);
    expect(respostaErroSchema.parse(resposta.body)).toMatchObject({
      codigo: 'PAINEL_SOMENTE_LEITURA',
      mensagem:
        'O painel está somente leitura enquanto a loja estiver bloqueada.',
    });
  });

  it.each(['teste', 'ativa', 'inadimplente'] as const)(
    'deixa passar com a loja %s, e passa a recusar quando a situação muda sem novo token',
    async (situacao) => {
      const token = assinarToken(LOJISTA);
      lojas.incluir(TENANT, CRIADA_EM, situacao);
      expect((await alterar(token)).status).toBe(200);

      lojas.incluir(TENANT, CRIADA_EM, 'bloqueada');
      expect((await alterar(token)).status).toBe(403);

      lojas.incluir(TENANT, CRIADA_EM, 'ativa');
      expect((await alterar(token)).status).toBe(200);
    },
  );

  it('sem token continua NAO_AUTENTICADO, e o Super Admin ACESSO_NEGADO', async () => {
    lojas.incluir(TENANT, CRIADA_EM, 'bloqueada');

    const semToken = await alterar();
    const superAdmin = await alterar(assinarToken(SUPER_ADMIN));

    expect([semToken.status, superAdmin.status]).toEqual([401, 403]);
    expect(respostaErroSchema.parse(semToken.body).codigo).toBe(
      'NAO_AUTENTICADO',
    );
    expect(respostaErroSchema.parse(superAdmin.body).codigo).toBe(
      'ACESSO_NEGADO',
    );
  });

  it('com a loja inexistente responde NAO_AUTENTICADO', async () => {
    const resposta = await alterar(
      assinarToken({ ...LOJISTA, tenantId: 'aaaaaaaaaaaaaaaaaaaaaaaa' }),
    );

    expect(resposta.status).toBe(401);
  });

  it('rota de leitura do mesmo painel não passa pela guarda', async () => {
    lojas.incluir(TENANT, CRIADA_EM, 'bloqueada');

    const resposta = await request(app.getHttpServer())
      .get('/api/painel/teste-acesso')
      .set('Authorization', `Bearer ${assinarToken(LOJISTA)}`);

    expect(resposta.status).toBe(200);
  });
});
