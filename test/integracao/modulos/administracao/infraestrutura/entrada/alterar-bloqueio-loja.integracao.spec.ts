import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  lojaAdminSchema,
  type LojaAdmin,
} from '../../../../../../src/contratos';
import { MODELO_ASSINATURAS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import { MODELO_LOJAS } from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

const UM_DIA_MS = 86_400_000;

describe('PATCH /api/admin/lojas/:lojaId/bloqueio (aplicação inteira, contra o MongoDB de teste; RF14, E6-1 (a), E6-2 (a))', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let admin: string;
  let lojista: string;
  let lojaId: string;
  let lojas: Model<{ _id: unknown; slug: string }>;
  let assinaturas: Model<{ vencimentoEm: Date; tenantId: unknown }>;

  const bloquear = (bloqueada: unknown, token: string | undefined = admin) =>
    painel.chamar('patch', `/${lojaId}/bloqueio`, token, { bloqueada });

  async function alterar(bloqueada: boolean): Promise<LojaAdmin> {
    const resposta = await bloquear(bloqueada);
    expect(resposta.status).toBe(200);
    return lojaAdminSchema.parse(resposta.body);
  }

  const cardapioPublico = async () =>
    (
      await request(app.getHttpServer())
        .get('/api/publico/lojas/lanche-ana/cardapio')
        .expect(200)
    ).body as {
      loja: {
        recebendoPedidos: boolean;
        motivoIndisponibilidade: string | null;
      };
      categorias: unknown[];
    };

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/admin/lojas');
    admin = tokenSuperAdmin();
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    assinaturas = app.get(getModelToken(MODELO_ASSINATURAS), {
      strict: false,
    });
  });
  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS);
    lojista = await painel.cadastrar('ana');
    lojaId = String((await lojas.findOne({ slug: 'lanche-ana' }))!._id);
  });
  afterAll(async () => {
    await app.close();
  });

  it('401 NAO_AUTENTICADO sem token e 403 ACESSO_NEGADO com token de lojista', async () => {
    erroDa(await bloquear(true, ''), 401, 'NAO_AUTENTICADO');
    erroDa(await bloquear(true, lojista), 403, 'ACESSO_NEGADO');
  });

  it('400 VALIDACAO com corpo inválido e com identificador inválido', async () => {
    erroDa(await bloquear('sim'), 400, 'VALIDACAO');
    erroDa(
      await painel.chamar('patch', '/nao-e-id/bloqueio', admin, {
        bloqueada: true,
      }),
      400,
      'VALIDACAO',
    );
  });

  it('404 LOJA_NAO_ENCONTRADA para loja inexistente', async () => {
    erroDa(
      await painel.chamar('patch', `/${INEXISTENTE}/bloqueio`, admin, {
        bloqueada: true,
      }),
      404,
      'LOJA_NAO_ENCONTRADA',
    );
  });

  it('bloquear: a resposta já vem bloqueada, o cardápio continua visível com motivo bloqueada e o painel fica somente leitura; desbloquear desfaz', async () => {
    const bloqueada = await alterar(true);

    expect(bloqueada).toEqual(
      expect.objectContaining({
        id: lojaId,
        situacao: 'bloqueada',
        bloqueadaPeloSuperAdmin: true,
      }),
    );
    const cardapio = await cardapioPublico();
    expect(cardapio.loja).toEqual(
      expect.objectContaining({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'bloqueada',
      }),
    );
    erroDa(
      await request(app.getHttpServer())
        .post('/api/painel/cardapio/categorias')
        .set('Authorization', `Bearer ${lojista}`)
        .send({}),
      403,
      'PAINEL_SOMENTE_LEITURA',
    );

    const liberada = await alterar(false);

    expect(liberada).toEqual(
      expect.objectContaining({
        situacao: 'teste',
        bloqueadaPeloSuperAdmin: false,
      }),
    );
    expect((await cardapioPublico()).loja.motivoIndisponibilidade).not.toBe(
      'bloqueada',
    );
  });

  it('repetir com o mesmo valor responde 200 com a mesma loja', async () => {
    const primeira = await alterar(true);

    expect(await alterar(true)).toEqual(primeira);
  });

  it('desbloquear uma loja sem pagamento depois da tolerância a deixa bloqueada com bloqueadaPeloSuperAdmin false; mensalidade em dia volta ativa', async () => {
    const passado = new Date(Date.now() - 30 * UM_DIA_MS);
    await lojas.collection.updateOne(
      { slug: 'lanche-ana' },
      { $set: { criadoEm: passado } },
    );
    await assinaturas.collection.updateOne(
      {},
      {
        $set: {
          fimTeste: new Date(passado.getTime() + 7 * UM_DIA_MS),
          vencimentoEm: new Date(passado.getTime() + 7 * UM_DIA_MS),
        },
      },
    );
    await alterar(true);

    const semPagamento = await alterar(false);

    expect(semPagamento).toEqual(
      expect.objectContaining({
        situacao: 'bloqueada',
        bloqueadaPeloSuperAdmin: false,
      }),
    );

    await assinaturas.collection.updateOne(
      {},
      { $set: { vencimentoEm: new Date(Date.now() + 10 * UM_DIA_MS) } },
    );
    await alterar(true);
    expect(await alterar(false)).toEqual(
      expect.objectContaining({ situacao: 'ativa' }),
    );
  });

  it('só a loja pedida muda (RNF14)', async () => {
    await painel.cadastrar('bia');

    await alterar(true);

    const bia = await lojas.collection.findOne({ slug: 'lanche-bia' });
    expect(bia?.bloqueadaPeloSuperAdmin).not.toBe(true);
    expect(bia?.situacao).toBe('teste');
  });
});
