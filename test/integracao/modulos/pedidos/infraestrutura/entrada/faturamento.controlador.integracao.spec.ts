import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  faturamentoMesSchema,
  FUSO_HORARIO_PADRAO,
  type FaturamentoMes,
} from '../../../../../../src/contratos';
import { mesCivilNoFuso } from '../../../../../../src/compartilhado/tempo/mes-civil';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { MODELO_PEDIDOS } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import {
  ITEM_DE_TESTE,
  pedidoDeTeste,
} from '../../../../../apoio/pedido-de-teste';

describe('GET /api/painel/faturamento (RF13, E5-2 a E5-4; aplicação inteira, MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let repositorio: RepositorioPedidos;
  let ana: string;
  let beto: string;
  let numero = 0;

  const faturamento = async (consulta: string, token = ana) => {
    const resposta = await painel.chamar('get', consulta, token);
    expect(resposta.status).toBe(200);
    return faturamentoMesSchema.parse(resposta.body);
  };

  async function tenantDe(token: string) {
    const resposta = await clientePainel(app, '/api/painel/loja').chamar(
      'get',
      '',
      token,
    );
    return tenantIdDe((resposta.body as { id: string }).id);
  }

  async function gravar(token: string, campos: Partial<Pedido>) {
    numero += 1;
    const {
      id: _id,
      criadoEm: _criadoEm,
      ...pedido
    } = pedidoDeTeste({
      numero,
      clienteId: 'cccccccccccccccccccccccc',
      itens: [{ ...ITEM_DE_TESTE, produtoId: 'dddddddddddddddddddddddd' }],
      tokenAcompanhamento: String(numero).padStart(43, 'T'),
      chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(numero).padStart(4, '0')}`,
      ...campos,
    });
    await repositorio.inserir(await tenantDe(token), pedido);
  }

  const concluido = (
    em: string,
    total: number,
    taxaEntrega = 0,
  ): Partial<Pedido> => ({
    status: 'concluido',
    concluidoEm: new Date(em),
    total,
    taxaEntrega,
  });

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/faturamento');
    repositorio = app.get(REPOSITORIO_PEDIDOS, { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_PEDIDOS);
    ana = await painel.cadastrar('fat-ana');
    beto = await painel.cadastrar('fat-beto');
  });

  afterAll(async () => {
    await app.close();
  });

  it('401 sem token e 403 para o Super Admin', async () => {
    erroDa(await painel.chamar('get', ''), 401, 'NAO_AUTENTICADO');
    erroDa(
      await painel.chamar('get', '', tokenSuperAdmin()),
      403,
      'ACESSO_NEGADO',
    );
  });

  it('bate com a soma dos concluídos do mês, com os limites do fuso, e nada de outra loja (RNF14)', async () => {
    await gravar(ana, concluido('2026-11-01T03:00:00.000Z', 1000));
    await gravar(ana, concluido('2026-11-01T02:59:59.999Z', 9999, 100));
    await gravar(ana, concluido('2026-11-20T15:00:00.000Z', 3000, 500));
    await gravar(ana, concluido('2026-11-21T02:59:59.999Z', 2001));
    await gravar(ana, concluido('2026-11-21T03:00:00.000Z', 700));
    await gravar(ana, concluido('2026-12-01T02:59:59.999Z', 400, 50));
    await gravar(ana, concluido('2026-12-01T03:00:00.000Z', 8888, 100));
    await gravar(ana, {
      ...concluido('2026-11-20T15:00:00.000Z', 7777),
      status: 'cancelado',
    });
    await gravar(ana, {
      ...concluido('2026-11-20T15:00:00.000Z', 6666),
      status: 'recusado',
    });
    await gravar(ana, {
      ...concluido('2026-11-20T15:00:00.000Z', 5555),
      status: 'aguardando_pagamento',
    });
    await gravar(beto, concluido('2026-11-20T15:00:00.000Z', 4444, 400));

    const resposta: FaturamentoMes = await faturamento('?mes=2026-11');

    expect(resposta.mes).toBe('2026-11');
    expect(resposta.totalMes).toEqual({
      faturamento: 7101,
      taxasEntrega: 550,
      quantidadePedidos: 5,
      ticketMedio: 1420,
    });
    expect(resposta.dias).toHaveLength(30);
    expect(resposta.dias[0]).toMatchObject({
      dia: '2026-11-01',
      faturamento: 1000,
      quantidadePedidos: 1,
    });
    expect(resposta.dias[19]).toEqual({
      dia: '2026-11-20',
      faturamento: 5001,
      taxasEntrega: 500,
      quantidadePedidos: 2,
      ticketMedio: 2500,
    });
    expect(resposta.dias[20]).toMatchObject({
      dia: '2026-11-21',
      faturamento: 700,
    });
    expect(resposta.dias[29]).toMatchObject({
      dia: '2026-11-30',
      faturamento: 400,
      taxasEntrega: 50,
    });
    expect((await faturamento('?mes=2026-12')).dias[0]).toMatchObject({
      dia: '2026-12-01',
      faturamento: 8888,
    });
    expect((await faturamento('?mes=2026-11', beto)).totalMes).toMatchObject({
      faturamento: 4444,
      quantidadePedidos: 1,
    });
  });

  it('mês sem pedido devolve zeros e uma linha por dia; sem mes, o mês atual', async () => {
    const vazio = await faturamento('?mes=2026-02');
    expect(vazio.dias).toHaveLength(28);
    expect(vazio.totalMes).toEqual({
      faturamento: 0,
      taxasEntrega: 0,
      quantidadePedidos: 0,
      ticketMedio: 0,
    });
    expect((await faturamento('')).mes).toBe(
      mesCivilNoFuso(new Date(), FUSO_HORARIO_PADRAO),
    );
  });

  it.each([
    ['formato errado', '?mes=11/2026'],
    ['mês 13', '?mes=2026-13'],
    ['ano fora de 2000 a 2099', '?mes=2100-01'],
  ])('400 VALIDACAO com mes %s', async (_caso, consulta) => {
    const erro = erroDa(
      await painel.chamar('get', consulta, ana),
      400,
      'VALIDACAO',
    );

    expect(erro.detalhes.map((d) => d.campo)).toContain('mes');
  });
});
