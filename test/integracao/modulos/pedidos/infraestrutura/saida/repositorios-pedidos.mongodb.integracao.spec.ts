import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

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
  taxaEntrega: 500,
  total: 4300,
  formaPagamento: 'dinheiro',
  trocoPara: 5000,
  status: 'novo',
  historicoStatus: [{ status: 'novo', em: INSTANTE }],
  concluidoEm: null,
  motivoCancelamento: null,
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
    modulo = await compilarComBanco(PedidosModule);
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
        await pedidos.buscarPorChaveIdempotencia(
          ANA,
          pedido().chaveIdempotencia,
        ),
      ).toEqual(gravado);
      const [documento] = await modelo.find({}).lean();
      expect(documento).toMatchObject({
        cupom: null,
        entregadorId: null,
        desconto: 0,
      });
      expect(documento.tenantId.toHexString()).toBe(ANA);
      expect(documento.itens[0].produtoId.toHexString()).toBe(
        'dddddddddddddddddddddddd',
      );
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
        await pedidos.buscarPorChaveIdempotencia(
          BETO,
          pedido().chaveIdempotencia,
        ),
      ).toBeNull();
      await pedidos.inserir(BETO, pedido());
      expect(await modelo.countDocuments()).toBe(2);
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
