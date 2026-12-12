import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import {
  UNIDADE_TRABALHO,
  type UnidadeTrabalho,
} from '../../../../../../src/compartilhado/banco/unidade-trabalho.porta';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { MODELO_CLIENTES } from '../../../../../../src/modulos/clientes/infraestrutura/saida/clientes.esquema';
import {
  REPOSITORIO_CONTADORES,
  type RepositorioContadores,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-contadores.porta';
import {
  ChaveIdempotenciaJaUsada,
  REPOSITORIO_PEDIDOS,
  type RepositorioPedidos,
} from '../../../../../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import { filtroKanban } from '../../../../../../src/modulos/pedidos/dominio/kanban';
import {
  cancelamentoPeloCliente,
  cancelamentoPorFaltaDeResposta,
  comMudanca,
  type MudancaDeStatus,
} from '../../../../../../src/modulos/pedidos/dominio/mudanca-status';
import type { PedidoNovo } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { MODELO_CONTADORES } from '../../../../../../src/modulos/pedidos/infraestrutura/saida/contadores.esquema';
import {
  MODELO_PEDIDOS,
  type DocumentoPedido,
} from '../../../../../../src/modulos/pedidos/infraestrutura/saida/pedidos.esquema';
import { PedidosModule } from '../../../../../../src/modulos/pedidos/pedidos.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const INSTANTE = new Date('2026-11-20T22:00:00.000Z');

const pedido = (campos: Partial<PedidoNovo> = {}): PedidoNovo => ({
  numero: 1,
  clienteId: 'cccccccccccccccccccccccc',
  cliente: { nome: 'Carla', whatsapp: '13999990000' },
  itens: [
    {
      produtoId: 'dddddddddddddddddddddddd',
      nome: 'X-Burger',
      precoUnitario: 1500,
      quantidade: 2,
      observacao: 'sem cebola',
      opcoes: [
        {
          grupoId: 'eeeeeeeeeeeeeeeeeeeeeeee',
          nomeGrupo: 'Adicionais',
          opcaoId: 'ffffffffffffffffffffffff',
          nome: 'Bacon',
          precoAdicional: 400,
        },
      ],
      total: 3800,
    },
  ],
  tipo: 'delivery',
  endereco: {
    cep: '11010000',
    logradouro: 'Rua XV de Novembro',
    numero: '10',
    complemento: null,
    pontoReferencia: 'Portão azul',
    bairro: 'Centro',
    cidade: 'Santos',
    uf: null,
  },
  subtotal: 3800,
  desconto: 0,
  cupom: null,
  taxaEntrega: 500,
  calculoEntrega: {
    modo: 'bairro',
    bairro: 'Centro',
    cidade: 'Santos',
    distanciaMetros: null,
    faixaTetoMetros: null,
    origemMedicao: null,
    pontoEntrega: null,
  },
  total: 4300,
  formaPagamento: 'dinheiro',
  trocoPara: 5000,
  status: 'novo',
  historicoStatus: [{ status: 'novo', em: INSTANTE }],
  concluidoEm: null,
  motivoCancelamento: null,
  origemCancelamento: null,
  canceladoEm: null,
  prazoAceiteMinutos: null,
  limiteAceiteEm: null,
  entregador: null,
  previsaoEm: null,
  tokenAcompanhamento: 'A'.repeat(43),
  chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  ...campos,
});

describe('repositórios de pedidos e contadores (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let pedidos: RepositorioPedidos;
  let contadores: RepositorioContadores;
  let unidade: UnidadeTrabalho;
  let modelo: Model<DocumentoPedido>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, PedidosModule);
    pedidos = modulo.get(REPOSITORIO_PEDIDOS, { strict: false });
    contadores = modulo.get(REPOSITORIO_CONTADORES, { strict: false });
    unidade = modulo.get(UNIDADE_TRABALHO, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_PEDIDOS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(
      modulo,
      MODELO_PEDIDOS,
      MODELO_CONTADORES,
      MODELO_CLIENTES,
    );
  });

  afterAll(async () => {
    await modulo.close();
  });

  describe('RepositorioPedidosMongodb', () => {
    it('grava o pedido com cópias e o lê de volta pela chave, igual ao gravado', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());

      expect(gravado).toEqual({
        ...pedido(),
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        criadoEm: expect.any(Date) as Date,
      });
      expect(
        await pedidos.buscarPorChave(ANA, {
          chaveIdempotencia: pedido().chaveIdempotencia,
        }),
      ).toEqual(gravado);
      const [documento] = await modelo.find({}).lean();
      expect(documento).toMatchObject({
        cupom: null,
        entregador: null,
        desconto: 0,
      });
      expect(documento.tenantId.toHexString()).toBe(ANA);
      expect(documento.itens[0].produtoId.toHexString()).toBe(
        'dddddddddddddddddddddddd',
      );
    });

    it('B40: grava o desconto e a cópia do cupom, com cupomId como ObjectId, e os devolve como estavam', async () => {
      const comCupom = pedido({
        subtotal: 3800,
        desconto: 500,
        total: 3800,
        cupom: { cupomId: 'cccccccccccccccccccccccc', codigo: 'BEMVINDO' },
      });

      const gravado = await pedidos.inserir(ANA, comCupom);

      expect(gravado).toMatchObject({ desconto: 500, cupom: comCupom.cupom });
      expect(await pedidos.buscar(ANA, gravado.id)).toEqual(gravado);
      const [documento] = await modelo.find({}).lean();
      expect(documento.cupom?.cupomId).toBeInstanceOf(Types.ObjectId);
    });

    it('Retirada, sem endereço nem troco', async () => {
      const retirada = pedido({
        tipo: 'retirada',
        endereco: null,
        taxaEntrega: 0,
        formaPagamento: 'cartao_entrega',
        trocoPara: null,
      });

      expect(await pedidos.inserir(ANA, retirada)).toMatchObject(retirada);
    });

    it('RNF10: a mesma chave na mesma loja é ChaveIdempotenciaJaUsada', async () => {
      await pedidos.inserir(ANA, pedido());

      await expect(
        pedidos.inserir(
          ANA,
          pedido({ numero: 2, tokenAcompanhamento: 'B'.repeat(43) }),
        ),
      ).rejects.toBeInstanceOf(ChaveIdempotenciaJaUsada);
    });

    it('outra chave repetida (o número) não é traduzida', async () => {
      await pedidos.inserir(ANA, pedido());

      const erro: unknown = await pedidos
        .inserir(
          ANA,
          pedido({
            chaveIdempotencia: '8c9e6679-7425-40de-944b-e07fc1f90ae7',
            tokenAcompanhamento: 'B'.repeat(43),
          }),
        )
        .catch((e: unknown) => e);
      expect(erro).not.toBeInstanceOf(ChaveIdempotenciaJaUsada);
      expect(erro).toMatchObject({ code: 11000 });
    });

    it('RNF14: o pedido de outra loja não é lido pela chave, e a mesma chave nela é outro pedido', async () => {
      await pedidos.inserir(ANA, pedido());

      expect(
        await pedidos.buscarPorChave(BETO, {
          chaveIdempotencia: pedido().chaveIdempotencia,
        }),
      ).toBeNull();
      await pedidos.inserir(BETO, pedido());
      expect(await modelo.countDocuments()).toBe(2);
    });
  });

  describe('RepositorioPedidosMongodb: exclusão dos dados do cliente (RNF09, S6-6)', () => {
    const ponto = { latitude: -23.9608, longitude: -46.3336 };
    const noRaio = {
      modo: 'raio',
      bairro: null,
      cidade: null,
      distanciaMetros: 1500,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
      pontoEntrega: ponto,
    } as const;

    it('zera o ponto dos pedidos do cliente, mantém o resto do cálculo e não toca os de outro cliente nem de outra loja', async () => {
      const dele = await pedidos.inserir(
        ANA,
        pedido({ calculoEntrega: noRaio }),
      );
      const retirada = await pedidos.inserir(
        ANA,
        pedido({
          numero: 2,
          tipo: 'retirada',
          endereco: null,
          calculoEntrega: null,
          chaveIdempotencia: 'chave-2',
          tokenAcompanhamento: 'B'.repeat(43),
        }),
      );
      const deOutro = await pedidos.inserir(
        ANA,
        pedido({
          numero: 3,
          clienteId: 'dddddddddddddddddddddddd',
          calculoEntrega: noRaio,
          chaveIdempotencia: 'chave-3',
          tokenAcompanhamento: 'C'.repeat(43),
        }),
      );
      const deOutraLoja = await pedidos.inserir(
        BETO,
        pedido({ calculoEntrega: noRaio }),
      );

      await pedidos.anonimizarDoCliente(ANA, pedido().clienteId);

      expect((await pedidos.buscar(ANA, dele.id))?.calculoEntrega).toEqual({
        ...noRaio,
        pontoEntrega: null,
      });
      expect(
        (await pedidos.buscar(ANA, retirada.id))?.calculoEntrega,
      ).toBeNull();
      expect((await pedidos.buscar(ANA, deOutro.id))?.calculoEntrega).toEqual(
        noRaio,
      );
      expect(
        (await pedidos.buscar(BETO, deOutraLoja.id))?.calculoEntrega,
      ).toEqual(noRaio);
    });
  });

  describe('RepositorioPedidosMongodb: acompanhamento e mudança de status (seção 11.11)', () => {
    const TOKEN = pedido().tokenAcompanhamento;
    const MAIS_TARDE = new Date('2026-11-20T22:05:00.000Z');
    const confirmacao: MudancaDeStatus = {
      de: 'novo',
      registro: { status: 'confirmado', em: MAIS_TARDE },
      campos: { previsaoEm: new Date('2026-11-20T22:45:00.000Z') },
    };

    it('lê o pedido pelo token, igual ao gravado', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());

      expect(
        await pedidos.buscarPorChave(ANA, { tokenAcompanhamento: TOKEN }),
      ).toEqual(gravado);
      expect(
        await pedidos.buscarPorChave(ANA, {
          tokenAcompanhamento: 'B'.repeat(43),
        }),
      ).toBeNull();
    });

    it('grava status, campos e um registro novo no histórico, como comMudanca', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());
      const cancelamento = cancelamentoPeloCliente(gravado, MAIS_TARDE);

      expect(await pedidos.mudarStatus(ANA, gravado.id, cancelamento)).toBe(
        true,
      );
      expect(
        await pedidos.buscarPorChave(ANA, { tokenAcompanhamento: TOKEN }),
      ).toEqual(comMudanca(gravado, cancelamento));
    });

    it('RF28: o despacho grava a cópia do entregador junto com o status e a devolve como estava', async () => {
      const gravado = await pedidos.inserir(
        ANA,
        pedido({ status: 'em_preparo' }),
      );
      const copia = {
        entregadorId: 'aabbccddeeff001122334455',
        nome: 'Zé Moto',
        whatsapp: '11955554444',
      };

      await pedidos.mudarStatus(ANA, gravado.id, {
        de: 'em_preparo',
        registro: { status: 'saiu_para_entrega', em: MAIS_TARDE },
        campos: { entregador: copia },
      });

      expect(await pedidos.buscar(ANA, gravado.id)).toMatchObject({
        status: 'saiu_para_entrega',
        entregador: copia,
      });
      const [documento] = await modelo.find({}).lean();
      expect(documento.entregador?.entregadorId.toHexString()).toBe(
        copia.entregadorId,
      );
    });

    it('RF28: pedido anterior à etapa 4 (entregadorId: null, sem entregador) lê como entregador null', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());
      await modelo.collection.updateOne(
        { _id: new Types.ObjectId(gravado.id) },
        { $unset: { entregador: '' }, $set: { entregadorId: null } },
      );

      const lido = await pedidos.buscar(ANA, gravado.id);

      expect(lido).toEqual(gravado);
      expect(lido).not.toHaveProperty('entregadorId');
    });

    it('grava os campos da confirmação (previsaoEm) e da conclusão (concluidoEm)', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());

      await pedidos.mudarStatus(ANA, gravado.id, confirmacao);
      await pedidos.mudarStatus(ANA, gravado.id, {
        de: 'confirmado',
        registro: { status: 'concluido', em: MAIS_TARDE },
        campos: { concluidoEm: MAIS_TARDE },
      });

      expect(
        await pedidos.buscarPorChave(ANA, { tokenAcompanhamento: TOKEN }),
      ).toMatchObject({
        status: 'concluido',
        previsaoEm: confirmacao.campos.previsaoEm,
        concluidoEm: MAIS_TARDE,
        motivoCancelamento: null,
      });
    });

    it('o status lido já mudou: false, e nada é gravado', async () => {
      const gravado = await pedidos.inserir(
        ANA,
        pedido({ status: 'confirmado' }),
      );

      expect(await pedidos.mudarStatus(ANA, gravado.id, confirmacao)).toBe(
        false,
      );
      expect(
        await pedidos.buscarPorChave(ANA, { tokenAcompanhamento: TOKEN }),
      ).toEqual(gravado);
    });

    it('cancelamento e confirmação simultâneos: só um vale e o histórico tem um único registro novo', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());

      const resultados = await Promise.all([
        pedidos.mudarStatus(
          ANA,
          gravado.id,
          cancelamentoPeloCliente(gravado, MAIS_TARDE),
        ),
        pedidos.mudarStatus(ANA, gravado.id, confirmacao),
      ]);

      expect(resultados.filter(Boolean)).toHaveLength(1);
      const [documento] = await modelo.find({}).lean();
      expect(documento.historicoStatus).toHaveLength(2);
      expect(documento.status).toBe(documento.historicoStatus[1].status);
    });

    it('RNF14: outra loja não lê o pedido pelo token nem muda o status dele', async () => {
      const gravado = await pedidos.inserir(ANA, pedido());

      expect(
        await pedidos.buscarPorChave(BETO, { tokenAcompanhamento: TOKEN }),
      ).toBeNull();
      expect(await pedidos.mudarStatus(BETO, gravado.id, confirmacao)).toBe(
        false,
      );
      expect(
        await pedidos.buscarPorChave(ANA, { tokenAcompanhamento: TOKEN }),
      ).toEqual(gravado);
    });
  });

  describe('RepositorioPedidosMongodb: Kanban (seção 11.11, E2-3)', () => {
    // 19:05 de 20/11 em São Paulo; o dia começou às 03:00 UTC.
    const FILTRO = filtroKanban(new Date('2026-11-20T22:05:00.000Z'));
    let numero = 0;

    async function gravar(
      tenantId: typeof ANA,
      campos: Partial<PedidoNovo> = {},
    ) {
      numero += 1;
      return pedidos.inserir(
        tenantId,
        pedido({
          numero,
          chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(numero).padStart(4, '0')}`,
          tokenAcompanhamento: String(numero).padStart(43, 'T'),
          ...campos,
        }),
      );
    }

    it('lê pelo id o pedido da loja, igual ao gravado; de outra loja ou inexistente, null (RNF14)', async () => {
      const gravado = await gravar(ANA);

      expect(await pedidos.buscar(ANA, gravado.id)).toEqual(gravado);
      expect(await pedidos.buscar(BETO, gravado.id)).toBeNull();
      expect(await pedidos.buscar(ANA, 'ffffffffffffffffffffffff')).toBeNull();
    });

    it('listarPorIds: só os pedidos da loja com esses ids (RNF14)', async () => {
      const a1 = await gravar(ANA);
      const a2 = await gravar(ANA);
      await gravar(ANA);
      const beto = await gravar(BETO);

      const lista = await pedidos.listarPorIds(ANA, [a1.id, a2.id, beto.id]);

      expect(lista.map((p) => p.id).sort()).toEqual([a1.id, a2.id].sort());
      expect(await pedidos.listarPorIds(ANA, [])).toEqual([]);
    });

    it('em andamento e concluídos desde o início do dia, por criadoEm, só da loja', async () => {
      const primeiro = await gravar(ANA, { status: 'em_preparo' });
      const concluidoHoje = await gravar(ANA, {
        status: 'concluido',
        concluidoEm: new Date('2026-11-20T03:00:00.000Z'),
      });
      await gravar(ANA, {
        status: 'concluido',
        concluidoEm: new Date('2026-11-20T02:59:59.999Z'),
      });
      for (const status of [
        'aguardando_pagamento',
        'recusado',
        'cancelado',
      ] as const) {
        await gravar(ANA, { status });
      }
      await gravar(BETO, { status: 'novo' });
      const ultimo = await gravar(ANA, { status: 'pronto_para_retirada' });
      // criadoEm é imutável no Mongoose: muda direto na coleção.
      await modelo.collection.updateOne(
        { _id: new Types.ObjectId(ultimo.id) },
        { $set: { criadoEm: new Date('2026-11-20T21:00:00.000Z') } },
      );

      const lista = await pedidos.listarKanban(ANA, FILTRO);

      expect(lista.map((p) => p.id)).toEqual([
        ultimo.id,
        primeiro.id,
        concluidoHoje.id,
      ]);
      expect(await pedidos.listarKanban(BETO, FILTRO)).toHaveLength(1);
    });
  });

  describe('RepositorioPedidosMongodb: histórico do cliente (RF13)', () => {
    const CLIENTE = 'cccccccccccccccccccccccc';

    async function gravar(
      tenantId: typeof ANA,
      numero: number,
      segundos: number,
      clienteId = CLIENTE,
    ) {
      const { id } = await pedidos.inserir(
        tenantId,
        pedido({
          numero,
          clienteId,
          tokenAcompanhamento: String(numero).padStart(43, 'T'),
          chaveIdempotencia: `chave-${tenantId}-${numero}`,
        }),
      );
      await modelo.updateOne(
        { _id: id },
        {
          $set: { criadoEm: new Date(Date.UTC(2026, 10, 1, 12, 0, segundos)) },
        },
      );
      return id;
    }

    it('devolve os pedidos do cliente, do mais recente para o mais antigo, com o _id desempatando, e só os depois da posição', async () => {
      await gravar(ANA, 1, 1);
      const b = await gravar(ANA, 2, 5);
      const c = await gravar(ANA, 3, 5);
      await gravar(ANA, 4, 9, 'dddddddddddddddddddddddd');

      const primeira = await pedidos.listarPorCliente(ANA, CLIENTE, null, 2);
      const seguinte = await pedidos.listarPorCliente(
        ANA,
        CLIENTE,
        { data: primeira[1].criadoEm, id: primeira[1].id },
        10,
      );

      expect(primeira.map((p) => p.id)).toEqual([c, b].sort().reverse());
      expect(seguinte.map((p) => p.numero)).toEqual([1]);
    });

    it('RNF14: pedido de outra loja não entra, mesmo com o mesmo clienteId', async () => {
      await gravar(ANA, 1, 1);
      await gravar(BETO, 1, 2);

      const deAna = await pedidos.listarPorCliente(ANA, CLIENTE, null, 10);

      expect(deAna).toHaveLength(1);
      expect(
        await pedidos.listarPorCliente(
          BETO,
          CLIENTE,
          { data: new Date('2030-01-01T00:00:00.000Z'), id: deAna[0].id },
          10,
        ),
      ).toHaveLength(1);
    });
  });

  describe('RepositorioPedidosMongodb: contagem de entregas (RF28, E4-4 a, E4-5 a)', () => {
    const E1 = 'e1e1e1e1e1e1e1e1e1e1e1e1';
    const E2 = 'e2e2e2e2e2e2e2e2e2e2e2e2';
    const INICIO = new Date('2026-11-20T03:00:00.000Z');
    const FIM = new Date('2026-11-21T03:00:00.000Z');
    let numero = 0;

    function gravar(
      tenantId: typeof ANA,
      entregadorId: string | null,
      campos: Partial<PedidoNovo>,
    ) {
      numero += 1;
      return pedidos.inserir(
        tenantId,
        pedido({
          numero,
          chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(numero).padStart(4, '0')}`,
          tokenAcompanhamento: String(numero).padStart(43, 'T'),
          entregador:
            entregadorId === null
              ? null
              : { entregadorId, nome: 'Zé', whatsapp: '11955554444' },
          ...campos,
        }),
      );
    }
    const concluido = (em: string): Partial<PedidoNovo> => ({
      status: 'concluido',
      concluidoEm: new Date(em),
    });

    it('conta por entregador só concluídos da loja em [inicio, fim), nos limites de 00:00 de São Paulo', async () => {
      await gravar(ANA, E1, concluido('2026-11-20T03:00:00.000Z'));
      await gravar(ANA, E1, concluido('2026-11-21T02:59:59.999Z'));
      await gravar(ANA, E2, concluido('2026-11-20T15:00:00.000Z'));
      await gravar(ANA, E1, concluido('2026-11-20T02:59:59.999Z'));
      await gravar(ANA, E1, concluido('2026-11-21T03:00:00.000Z'));
      await gravar(ANA, E1, { status: 'saiu_para_entrega' });
      await gravar(ANA, E1, { status: 'cancelado' });
      await gravar(ANA, null, concluido('2026-11-20T15:00:00.000Z'));
      await gravar(BETO, E1, concluido('2026-11-20T15:00:00.000Z'));

      const totais = await pedidos.contarConcluidosPorEntregador(
        ANA,
        INICIO,
        FIM,
      );

      expect(totais).toHaveLength(2);
      expect(totais).toEqual(
        expect.arrayContaining([
          { entregadorId: E1, entregasConcluidas: 2 },
          { entregadorId: E2, entregasConcluidas: 1 },
        ]),
      );
    });

    it('RNF14: loja sem entrega no período recebe lista vazia, mesmo havendo de outra loja', async () => {
      await gravar(BETO, E1, concluido('2026-11-20T15:00:00.000Z'));

      expect(
        await pedidos.contarConcluidosPorEntregador(ANA, INICIO, FIM),
      ).toEqual([]);
    });

    it('declara o índice { tenantId, entregador.entregadorId, concluidoEm } (seção 4.10)', async () => {
      const indices = await modelo.collection.indexes();

      expect(indices.map((i) => i.key)).toContainEqual({
        tenantId: 1,
        'entregador.entregadorId': 1,
        concluidoEm: -1,
      });
    });
  });

  describe('RepositorioPedidosMongodb: cancelamento automático (RF37, seção 5.7)', () => {
    const LIMITE = new Date('2026-11-20T22:15:00.000Z');
    const DEPOIS = new Date('2026-11-20T22:16:00.000Z');
    const comPrazo = (campos: Partial<PedidoNovo> = {}) =>
      pedido({ prazoAceiteMinutos: 15, limiteAceiteEm: LIMITE, ...campos });

    it('lista os novo com o limite até agora, de todas as lojas, cada um com o tenantId e o número do pedido', async () => {
      const ana = await pedidos.inserir(ANA, comPrazo());
      const beto = await pedidos.inserir(
        BETO,
        comPrazo({ numero: 7, limiteAceiteEm: DEPOIS }),
      );
      await pedidos.inserir(
        ANA,
        comPrazo({
          numero: 2,
          chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90ae8',
          tokenAcompanhamento: 'B'.repeat(43),
          limiteAceiteEm: new Date('2026-11-20T22:16:00.001Z'),
        }),
      );
      await pedidos.inserir(
        ANA,
        comPrazo({
          numero: 3,
          status: 'confirmado',
          chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90ae9',
          tokenAcompanhamento: 'C'.repeat(43),
        }),
      );
      await pedidos.inserir(
        ANA,
        pedido({
          numero: 4,
          chaveIdempotencia: '7c9e6679-7425-40de-944b-e07fc1f90aea',
          tokenAcompanhamento: 'D'.repeat(43),
        }),
      );

      const lista = await pedidos.listarComAceiteVencido(DEPOIS);

      expect(lista.sort((a, b) => a.numero - b.numero)).toEqual([
        { tenantId: ANA, pedidoId: ana.id, numero: 1, limiteAceiteEm: LIMITE },
        {
          tenantId: BETO,
          pedidoId: beto.id,
          numero: 7,
          limiteAceiteEm: DEPOIS,
        },
      ]);
    });

    it('RF38: cancelados por falta de resposta desde o instante, mais recente primeiro, só da loja; declara o índice (seção 4.10)', async () => {
      const DESDE = new Date('2026-11-20T03:00:00.000Z');
      const cancelado = (n: number, campos: Partial<PedidoNovo>) =>
        pedido({
          numero: n,
          chaveIdempotencia: `7c9e6679-7425-40de-944b-e07fc1f9${String(n).padStart(4, '0')}`,
          tokenAcompanhamento: String(n).padStart(43, 'K'),
          status: 'cancelado',
          origemCancelamento: 'falta_resposta',
          ...campos,
        });
      const antigo = await pedidos.inserir(
        ANA,
        cancelado(1, { canceladoEm: DESDE }),
      );
      const recente = await pedidos.inserir(
        ANA,
        cancelado(2, { canceladoEm: new Date('2026-11-20T21:00:00.000Z') }),
      );
      await pedidos.inserir(
        ANA,
        cancelado(3, { canceladoEm: new Date(DESDE.getTime() - 1) }),
      );
      await pedidos.inserir(
        ANA,
        cancelado(4, { origemCancelamento: 'lojista', canceladoEm: DESDE }),
      );
      await pedidos.inserir(BETO, cancelado(5, { canceladoEm: DESDE }));

      const lista = await pedidos.listarCanceladosAutomaticamenteDesde(
        ANA,
        DESDE,
      );

      expect(lista.map((p) => p.id)).toEqual([recente.id, antigo.id]);
      expect(
        (await modelo.collection.indexes()).map((i) => i.key),
      ).toContainEqual({ tenantId: 1, origemCancelamento: 1, canceladoEm: -1 });
    });

    it('a mudança exige o limite até o instante: limite depois dele não grava', async () => {
      const gravado = await pedidos.inserir(ANA, comPrazo());
      const mudanca = cancelamentoPorFaltaDeResposta(gravado, DEPOIS)!;

      expect(
        await pedidos.mudarStatus(ANA, gravado.id, {
          ...mudanca,
          limiteAceiteAte: new Date('2026-11-20T22:14:59.999Z'),
        }),
      ).toBe(false);
      expect(await pedidos.mudarStatus(ANA, gravado.id, mudanca)).toBe(true);
      expect(await pedidos.buscar(ANA, gravado.id)).toEqual(
        comMudanca(gravado, mudanca),
      );
    });

    it('declara o índice { status, limiteAceiteEm } (seção 4.10)', async () => {
      const indices = await modelo.collection.indexes();

      expect(indices.map((i) => i.key)).toContainEqual({
        status: 1,
        limiteAceiteEm: 1,
      });
    });
  });

  describe('RepositorioContadoresMongodb', () => {
    it('numera a partir de 1, por loja', async () => {
      expect(await contadores.proximoNumeroPedido(ANA)).toBe(1);
      expect(await contadores.proximoNumeroPedido(ANA)).toBe(2);
      expect(await contadores.proximoNumeroPedido(BETO)).toBe(1);
      expect(await contadores.proximoNumeroPedido(ANA)).toBe(3);
    });

    it('a transação que falha depois do contador não consome o número', async () => {
      await expect(
        unidade.executar(async () => {
          await contadores.proximoNumeroPedido(ANA);
          throw new Error('falhou depois do contador');
        }),
      ).rejects.toThrow('falhou depois do contador');

      expect(
        await unidade.executar(() => contadores.proximoNumeroPedido(ANA)),
      ).toBe(1);
    });

    it('10 números simultâneos na mesma loja, cada um na sua transação: 1 a 10, sem repetir nem pular', async () => {
      const numeros = await Promise.all(
        Array.from({ length: 10 }, () =>
          unidade.executar(() => contadores.proximoNumeroPedido(ANA)),
        ),
      );

      expect([...numeros].sort((a, b) => a - b)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
      ]);
    });
  });
});
