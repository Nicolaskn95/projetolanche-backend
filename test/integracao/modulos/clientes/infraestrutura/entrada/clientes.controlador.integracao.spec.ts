import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import type { App } from 'supertest/types';

import {
  historicoPedidosClienteSchema,
  listaClientesSchema,
  type ListaClientes,
} from '../../../../../../src/contratos';
import {
  MODELO_CLIENTES,
  type DocumentoCliente,
} from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
} from '../../../../../apoio/painel-http-teste';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';

const SEGUNDO_BASE = Date.UTC(2026, 10, 1, 12, 0, 0);

describe('rotas de clientes do painel (RF13; aplicação inteira, MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let clientes: Model<DocumentoCliente>;
  let pedidos: Model<DocumentoPedido>;
  let ana: string;
  let beto: string;
  let tenantAna: string;
  let tenantBeto: string;
  let sequencia = 0;

  async function tenantDe(token: string): Promise<string> {
    const resposta = await clientePainel(app, '/api/painel/loja').chamar(
      'get',
      '',
      token,
    );
    return (resposta.body as { id: string }).id;
  }

  /** Cliente `n` da loja, com o último pedido `segundos` depois do início fixo. */
  async function gravarCliente(
    tenantId: string,
    n: number,
    segundos: number,
  ): Promise<string> {
    const documento = await clientes.create({
      tenantId: new Types.ObjectId(tenantId),
      nome: `Cliente ${n}`,
      whatsapp: `1399${String(n).padStart(7, '0')}`,
      totalPedidos: n,
      ultimoPedidoEm: new Date(SEGUNDO_BASE + segundos * 1000),
    });
    return documento._id.toHexString();
  }

  async function gravarPedido(
    tenantId: string,
    clienteId: string,
    segundos: number,
    status: DocumentoPedido['status'] = 'novo',
  ): Promise<number> {
    sequencia += 1;
    const { id: _id, ...base } = pedidoDeTeste({
      numero: sequencia,
      status,
      total: 1000 + sequencia,
      tokenAcompanhamento: `token-${sequencia}`,
      chaveIdempotencia: `chave-${sequencia}`,
    });
    await pedidos.create({
      ...base,
      tenantId: new Types.ObjectId(tenantId),
      clienteId: new Types.ObjectId(clienteId),
      criadoEm: new Date(SEGUNDO_BASE + segundos * 1000),
      itens: [],
    } as unknown as DocumentoPedido);
    return sequencia;
  }

  async function lerClientes(token: string, consulta = '') {
    const resposta = await painel.chamar('get', consulta, token);
    expect(resposta.status).toBe(200);
    return listaClientesSchema.parse(resposta.body);
  }

  async function lerHistorico(token: string, id: string, consulta = '') {
    const resposta = await painel.chamar(
      'get',
      `/${id}/pedidos${consulta}`,
      token,
    );
    expect(resposta.status).toBe(200);
    return historicoPedidosClienteSchema.parse(resposta.body);
  }

  async function percorrer<T>(
    pagina: (
      consulta: string,
    ) => Promise<{ itens: T[]; proximo: string | null }>,
  ) {
    const paginas: T[][] = [];
    let consulta = '';
    for (;;) {
      const { itens, proximo } = await pagina(consulta);
      paginas.push(itens);
      if (proximo === null) return paginas;
      consulta = `?cursor=${proximo}`;
    }
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/clientes');
    clientes = app.get(getModelToken(MODELO_CLIENTES), { strict: false });
    pedidos = app.get(getModelToken(MODELO_PEDIDOS), { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_CLIENTES, MODELO_PEDIDOS);
    ana = await painel.cadastrar('cli-ana');
    beto = await painel.cadastrar('cli-beto');
    tenantAna = await tenantDe(ana);
    tenantBeto = await tenantDe(beto);
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(['', `/${INEXISTENTE}/pedidos`])(
    'GET %s: 401 sem token de acesso e 403 para o Super Admin',
    async (caminho) => {
      erroDa(await painel.chamar('get', caminho), 401, 'NAO_AUTENTICADO');
      erroDa(
        await painel.chamar('get', caminho, tokenSuperAdmin()),
        403,
        'ACESSO_NEGADO',
      );
    },
  );

  describe('lista de clientes', () => {
    it('traz nome, WhatsApp, total e último pedido, do mais recente para o mais antigo, sem endereços', async () => {
      const antigo = await gravarCliente(tenantAna, 1, 10);
      const novo = await gravarCliente(tenantAna, 2, 20);

      const { clientes: lista, proximoCursor } = await lerClientes(ana);

      expect(lista).toEqual([
        {
          id: novo,
          nome: 'Cliente 2',
          whatsapp: '13990000002',
          totalPedidos: 2,
          ultimoPedidoEm: '2026-11-01T12:00:20.000Z',
        },
        expect.objectContaining({ id: antigo }),
      ]);
      expect(proximoCursor).toBeNull();
    });

    it('120 clientes dão páginas de 50, 50 e 20, sem repetir nem pular, com ultimoPedidoEm iguais', async () => {
      for (let n = 1; n <= 120; n += 1) {
        await gravarCliente(tenantAna, n, Math.ceil(n / 3));
      }

      const paginas = await percorrer(async (consulta) => {
        const { clientes: itens, proximoCursor } = await lerClientes(
          ana,
          consulta,
        );
        return { itens, proximo: proximoCursor };
      });

      expect(paginas.map((p) => p.length)).toEqual([50, 50, 20]);
      const ids = paginas.flat().map((c) => c.id);
      expect(new Set(ids).size).toBe(120);
      const esperado = [...paginas.flat()].sort(
        (a, b) =>
          b.ultimoPedidoEm.localeCompare(a.ultimoPedidoEm) ||
          b.id.localeCompare(a.id),
      );
      expect(paginas.flat()).toEqual(esperado);
    });

    it('cliente que faz pedido entre uma página e outra sobe ao topo sem quebrar a leitura', async () => {
      const ids: string[] = [];
      for (let n = 1; n <= 60; n += 1) {
        ids.push(await gravarCliente(tenantAna, n, n));
      }
      const primeira = await lerClientes(ana);
      await clientes.updateOne(
        { _id: ids[0] },
        { $set: { ultimoPedidoEm: new Date(SEGUNDO_BASE + 999_000) } },
      );

      const segunda = await lerClientes(
        ana,
        `?cursor=${primeira.proximoCursor}`,
      );

      expect(segunda.clientes.map((c) => c.id)).toEqual(
        ids.slice(1, 10).reverse(),
      );
      expect(segunda.proximoCursor).toBeNull();
    });

    it('cursor alterado à mão responde VALIDACAO no campo cursor', async () => {
      const resposta = await painel.chamar('get', '?cursor=adulterado', ana);

      const erro = erroDa(resposta, 400, 'VALIDACAO');
      expect(erro.detalhes).toEqual([
        { campo: 'cursor', mensagem: 'Página inválida.' },
      ]);
    });

    it('RNF14: cliente da loja A não aparece na loja B, nem com o cursor da A', async () => {
      for (let n = 1; n <= 60; n += 1) await gravarCliente(tenantAna, n, n);
      const doBeto = await gravarCliente(tenantBeto, 99, 5);
      const cursorDaAna = (await lerClientes(ana)).proximoCursor;

      const comCursor: ListaClientes = await lerClientes(
        beto,
        `?cursor=${cursorDaAna}`,
      );

      expect((await lerClientes(beto)).clientes.map((c) => c.id)).toEqual([
        doBeto,
      ]);
      expect(comCursor.clientes.map((c) => c.id)).toEqual([doBeto]);
    });
  });

  describe('histórico de pedidos do cliente', () => {
    it('traz o cliente e todos os pedidos dele em qualquer status, do mais recente para o mais antigo', async () => {
      const carla = await gravarCliente(tenantAna, 1, 10);
      const concluido = await gravarPedido(tenantAna, carla, 1, 'concluido');
      const recusado = await gravarPedido(tenantAna, carla, 2, 'recusado');
      const aguardando = await gravarPedido(
        tenantAna,
        carla,
        3,
        'aguardando_pagamento',
      );
      const cancelado = await gravarPedido(tenantAna, carla, 4, 'cancelado');

      const historico = await lerHistorico(ana, carla);

      expect(historico.cliente).toMatchObject({ id: carla, nome: 'Cliente 1' });
      expect(historico.pedidos.map((p) => [p.numero, p.status])).toEqual([
        [cancelado, 'cancelado'],
        [aguardando, 'aguardando_pagamento'],
        [recusado, 'recusado'],
        [concluido, 'concluido'],
      ]);
      expect(historico.pedidos[3]).toMatchObject({
        criadoEm: '2026-11-01T12:00:01.000Z',
        tipo: 'retirada',
        total: 1000 + concluido,
      });
      expect(historico.proximoCursor).toBeNull();
    });

    it('120 pedidos dão páginas de 50, 50 e 20, sem repetir nem pular, com criadoEm iguais', async () => {
      const carla = await gravarCliente(tenantAna, 1, 10);
      for (let n = 1; n <= 120; n += 1) {
        await gravarPedido(tenantAna, carla, Math.ceil(n / 3));
      }

      const paginas = await percorrer(async (consulta) => {
        const { pedidos: itens, proximoCursor } = await lerHistorico(
          ana,
          carla,
          consulta,
        );
        return { itens, proximo: proximoCursor };
      });

      expect(paginas.map((p) => p.length)).toEqual([50, 50, 20]);
      const todos = paginas.flat();
      expect(new Set(todos.map((p) => p.id)).size).toBe(120);
      expect(todos).toEqual(
        [...todos].sort(
          (a, b) =>
            b.criadoEm.localeCompare(a.criadoEm) || b.id.localeCompare(a.id),
        ),
      );
    });

    it('pedido novo entre uma página e outra não quebra a leitura', async () => {
      const carla = await gravarCliente(tenantAna, 1, 10);
      for (let n = 1; n <= 60; n += 1) await gravarPedido(tenantAna, carla, n);
      const primeira = await lerHistorico(ana, carla);
      await gravarPedido(tenantAna, carla, 999);

      const segunda = await lerHistorico(
        ana,
        carla,
        `?cursor=${primeira.proximoCursor}`,
      );

      expect(segunda.pedidos).toHaveLength(10);
      expect(segunda.proximoCursor).toBeNull();
    });

    it('cursor alterado à mão responde VALIDACAO no campo cursor', async () => {
      const carla = await gravarCliente(tenantAna, 1, 10);

      const resposta = await painel.chamar(
        'get',
        `/${carla}/pedidos?cursor=adulterado`,
        ana,
      );

      expect(erroDa(resposta, 400, 'VALIDACAO').detalhes).toEqual([
        { campo: 'cursor', mensagem: 'Página inválida.' },
      ]);
    });

    it('clienteId inexistente responde CLIENTE_NAO_ENCONTRADO', async () => {
      erroDa(
        await painel.chamar('get', `/${INEXISTENTE}/pedidos`, ana),
        404,
        'CLIENTE_NAO_ENCONTRADO',
      );
    });

    it('RNF14: o clienteId da loja A na sessão da loja B responde CLIENTE_NAO_ENCONTRADO, e pedidos de outra loja nunca entram', async () => {
      const carlaNaAna = await gravarCliente(tenantAna, 1, 10);
      await gravarPedido(tenantAna, carlaNaAna, 1);
      // Um pedido da loja B com o clienteId da A (dado que não deveria existir) também não vaza.
      await gravarPedido(tenantBeto, carlaNaAna, 2);

      erroDa(
        await painel.chamar('get', `/${carlaNaAna}/pedidos`, beto),
        404,
        'CLIENTE_NAO_ENCONTRADO',
      );
      expect((await lerHistorico(ana, carlaNaAna)).pedidos).toHaveLength(1);
    });

    it('RNF14: o cursor montado na loja A, usado na loja B, não traz pedidos da A', async () => {
      const carlaNaAna = await gravarCliente(tenantAna, 1, 10);
      for (let n = 1; n <= 60; n += 1)
        await gravarPedido(tenantAna, carlaNaAna, n);
      const cursorDaAna = (await lerHistorico(ana, carlaNaAna)).proximoCursor;
      const carlaNoBeto = await gravarCliente(tenantBeto, 1, 10);
      const dele = await gravarPedido(tenantBeto, carlaNoBeto, 0);

      const { pedidos: lidos } = await lerHistorico(
        beto,
        carlaNoBeto,
        `?cursor=${cursorDaAna}`,
      );

      expect(lidos.map((p) => p.numero)).toEqual([dele]);
    });
  });
});
