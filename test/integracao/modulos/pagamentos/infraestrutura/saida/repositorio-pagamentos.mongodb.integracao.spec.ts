import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_PAGAMENTOS,
  type RepositorioPagamentos,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-pagamentos.porta';
import type { PagamentoPixNovo } from '../../../../../../src/modulos/pagamentos/dominio/pagamento-pix';
import {
  MODELO_PAGAMENTOS,
  type DocumentoPagamento,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/pagamentos.esquema';
import { PagamentosModule } from '../../../../../../src/modulos/pagamentos/pagamentos.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const PEDIDO = 'cccccccccccccccccccccccc';
const NOVO: PagamentoPixNovo = {
  pedidoId: PEDIDO,
  provedor: 'mercado_pago',
  idConta: '998877',
  idExterno: '1234567890',
  copiaECola: '00020126580014br.gov.bcb.pix',
  expiraEm: new Date('2026-11-21T22:15:00.000Z'),
  valor: 3500,
};

describe('RepositorioPagamentosMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioPagamentos;
  let modelo: Model<DocumentoPagamento>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, PagamentosModule);
    repositorio = modulo.get(REPOSITORIO_PAGAMENTOS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_PAGAMENTOS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_PAGAMENTOS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o pagamento pendente e o pedido o acha de volta (seção 4.11)', async () => {
    await repositorio.inserir(ANA, NOVO);

    expect(await repositorio.buscarPorPedido(ANA, PEDIDO)).toEqual({
      ...NOVO,
      id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
      situacao: 'pendente',
    });
    expect(await modelo.findOne({}).lean()).toMatchObject({
      tenantId: expect.anything() as unknown,
      valor: 3500,
      situacao: 'pendente',
    });
  });

  it('pedido sem pagamento: null', async () => {
    expect(await repositorio.buscarPorPedido(ANA, PEDIDO)).toBeNull();
  });

  it('isolamento (RNF14): o pagamento de uma loja não é achado com o tenantId de outra', async () => {
    await repositorio.inserir(ANA, NOVO);

    expect(await repositorio.buscarPorPedido(BETO, PEDIDO)).toBeNull();
  });

  it('seção 4.11: os três índices, um pagamento por pedido e um por cobrança no provedor', async () => {
    const indices = (await modelo.listIndexes()) as {
      key: Record<string, number>;
      unique?: boolean;
    }[];
    expect(indices.map(({ key, unique }) => [key, unique === true])).toEqual(
      expect.arrayContaining([
        [{ tenantId: 1, pedidoId: 1 }, true],
        [{ provedor: 1, idExterno: 1 }, true],
        [{ situacao: 1, expiraEm: 1 }, false],
      ]),
    );
    await repositorio.inserir(ANA, NOVO);
    await expect(
      repositorio.inserir(ANA, { ...NOVO, idExterno: 'outro' }),
    ).rejects.toThrow(/duplicate key/);
    await expect(
      repositorio.inserir(BETO, {
        ...NOVO,
        pedidoId: 'dddddddddddddddddddddddd',
      }),
    ).rejects.toThrow(/duplicate key/);
  });
});
