import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type { App } from 'supertest/types';

import {
  metricasPlataformaSchema,
  type MetricasPlataforma,
} from '../../../../../../src/contratos';
import { MODELO_ASSINATURAS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import { novaLoja } from '../../../../../../src/modulos/lojas/dominio/loja';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';

const AGORA = new Date('2026-11-20T12:00:00.000Z');

describe('GET /api/admin/metricas (aplicação inteira, contra o MongoDB de teste; RF34, E6-10 (a))', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let admin: string;
  let lojas: Model<DocumentoLoja>;
  let assinaturas: Model<unknown>;
  let pedidos: Model<unknown>;

  async function loja(
    slug: string,
    situacao: string,
    valorMensal: number | null,
    assinatura = 'autorizada',
  ): Promise<string> {
    const { insertedId } = await lojas.collection.insertOne({
      ...novaLoja({ nome: slug, slug }),
      situacao,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    });
    await assinaturas.collection.insertOne({
      tenantId: insertedId,
      situacao: assinatura,
      fimTeste: AGORA,
      planoId: null,
      valorMensal,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      criadoEm: AGORA,
      atualizadoEm: AGORA,
    });
    return insertedId.toString();
  }

  let gravados = 0;
  async function pedido(tenantId: string, status: string) {
    gravados += 1;
    await pedidos.collection.insertOne({
      tenantId: new Types.ObjectId(tenantId),
      numero: gravados,
      chaveIdempotencia: `chave-${gravados}`,
      tokenAcompanhamento: `token-${gravados}`,
      status,
      criadoEm: AGORA,
    });
  }

  async function metricas(): Promise<MetricasPlataforma> {
    const resposta = await painel.chamar('get', '', admin);
    expect(resposta.status).toBe(200);
    return metricasPlataformaSchema.parse(resposta.body);
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/admin/metricas');
    admin = tokenSuperAdmin();
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    assinaturas = app.get(getModelToken(MODELO_ASSINATURAS), { strict: false });
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
  });
  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS, MODELO_PEDIDOS);
  });
  afterAll(async () => {
    await app.close();
  });

  it('401 NAO_AUTENTICADO sem token e 403 ACESSO_NEGADO com token de lojista', async () => {
    erroDa(await painel.chamar('get', ''), 401, 'NAO_AUTENTICADO');
    const lojista = await painel.cadastrar('ana');
    erroDa(await painel.chamar('get', '', lojista), 403, 'ACESSO_NEGADO');
  });

  it('plataforma vazia: tudo zero', async () => {
    expect(await metricas()).toEqual({
      lojas: { teste: 0, ativa: 0, inadimplente: 0, bloqueada: 0, total: 0 },
      receitaMensalRecorrente: 0,
      totalPedidos: 0,
    });
  });

  it('cada número bate com a contagem feita à mão; só as lojas ativas entram na receita; plano editado depois não muda a soma', async () => {
    await loja('t1', 'teste', 4990, 'autorizada');
    await loja('t2', 'teste', null, 'sem_assinatura');
    const a1 = await loja('a1', 'ativa', 4990);
    const a2 = await loja('a2', 'ativa', 9990);
    await loja('a3', 'ativa', null, 'sem_assinatura');
    const i1 = await loja('i1', 'inadimplente', 4990);
    await loja('b1', 'bloqueada', 4990);
    const b2 = await loja('b2', 'bloqueada', 9990, 'pausada');
    const statuses = [
      'aguardando_pagamento',
      'novo',
      'em_preparo',
      'pronto',
      'saiu_para_entrega',
      'concluido',
      'recusado',
      'cancelado',
    ];
    for (const status of statuses) await pedido(a1, status);
    await pedido(a2, 'novo');
    await pedido(i1, 'cancelado');
    await pedido(b2, 'aguardando_pagamento');

    expect(await metricas()).toEqual({
      lojas: { teste: 2, ativa: 3, inadimplente: 1, bloqueada: 2, total: 8 },
      receitaMensalRecorrente: 14980,
      totalPedidos: 11,
    });
  });

  it('sem cache: a loja que muda de situação muda o número na consulta seguinte', async () => {
    const id = await loja('a1', 'ativa', 4990);
    await pedido(id, 'novo');
    expect(await metricas()).toMatchObject({
      lojas: { ativa: 1, bloqueada: 0, total: 1 },
      receitaMensalRecorrente: 4990,
      totalPedidos: 1,
    });

    await lojas.updateOne({ _id: id }, { $set: { situacao: 'bloqueada' } });
    await pedido(id, 'novo');

    expect(await metricas()).toMatchObject({
      lojas: { ativa: 0, bloqueada: 1, total: 1 },
      receitaMensalRecorrente: 0,
      totalPedidos: 2,
    });
  });
});
