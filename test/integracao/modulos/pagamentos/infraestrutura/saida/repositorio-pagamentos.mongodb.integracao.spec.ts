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

  it('seção 4.11: os quatro índices, um pagamento por pedido e um por cobrança no provedor', async () => {
    const indices = (await modelo.listIndexes()) as {
      key: Record<string, number>;
      unique?: boolean;
    }[];
    expect(indices.map(({ key, unique }) => [key, unique === true])).toEqual(
      expect.arrayContaining([
        [{ tenantId: 1, pedidoId: 1 }, true],
        [{ provedor: 1, idExterno: 1 }, true],
        [{ situacao: 1, expiraEm: 1 }, false],
        [{ tenantId: 1, situacao: 1, estornoSolicitadoEm: -1 }, false],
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

  describe('buscarPorIdExternoDaNotificacao (seção 4.11)', () => {
    it('acha o pagamento pelo provedor e pelo idExterno, com a loja dona, sem as datas do banco', async () => {
      await repositorio.inserir(BETO, NOVO);

      expect(
        await repositorio.buscarPorIdExternoDaNotificacao(
          'mercado_pago',
          NOVO.idExterno,
        ),
      ).toEqual({
        ...NOVO,
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        situacao: 'pendente',
        tenantId: BETO,
      });
    });

    it('idExterno desconhecido: null', async () => {
      await repositorio.inserir(ANA, NOVO);

      expect(
        await repositorio.buscarPorIdExternoDaNotificacao('mercado_pago', '1'),
      ).toBeNull();
    });
  });

  describe('buscarPorId (job de expiração)', () => {
    it('acha o pagamento da loja e não o de outra (RNF14)', async () => {
      await repositorio.inserir(ANA, NOVO);
      const id = (await repositorio.buscarPorPedido(ANA, PEDIDO))!.id;

      expect(await repositorio.buscarPorId(ANA, id)).toMatchObject({
        id,
        pedidoId: PEDIDO,
        situacao: 'pendente',
      });
      expect(await repositorio.buscarPorId(BETO, id)).toBeNull();
    });
  });

  describe('listarParaVarredura (seção 4.11, sem tenantId de propósito)', () => {
    const LIMITE = new Date('2026-11-21T22:20:00.000Z');
    const OUTRO_PEDIDO = 'dddddddddddddddddddddddd';

    it('traz o pendente vencido antes do limite e o estorno_pendente, de todas as lojas, e deixa o resto', async () => {
      await repositorio.inserir(ANA, NOVO);
      await repositorio.inserir(BETO, {
        ...NOVO,
        pedidoId: OUTRO_PEDIDO,
        idExterno: '2',
        expiraEm: new Date('2026-11-21T22:30:00.000Z'),
      });
      await repositorio.inserir(BETO, {
        ...NOVO,
        pedidoId: 'eeeeeeeeeeeeeeeeeeeeeeee',
        idExterno: '3',
        expiraEm: new Date('2026-11-21T22:30:00.000Z'),
      });
      const estornando = await repositorio.buscarPorPedido(BETO, OUTRO_PEDIDO);
      await repositorio.mudarSituacao(BETO, estornando!.id, {
        de: 'pendente',
        para: 'estorno_pendente',
        em: LIMITE,
      });
      await repositorio.inserir(ANA, {
        ...NOVO,
        pedidoId: 'ffffffffffffffffffffffff',
        idExterno: '4',
      });
      const pago = await repositorio.buscarPorPedido(
        ANA,
        'ffffffffffffffffffffffff',
      );
      await repositorio.mudarSituacao(ANA, pago!.id, {
        de: 'pendente',
        para: 'aprovado',
        em: LIMITE,
      });

      const lista = await repositorio.listarParaVarredura(LIMITE);

      expect(
        lista.map((p) => [p.tenantId, p.pedidoId, p.situacao]).sort(),
      ).toEqual(
        [
          [ANA, PEDIDO, 'pendente'],
          [BETO, OUTRO_PEDIDO, 'estorno_pendente'],
        ].sort(),
      );
    });
  });

  describe('listarEstornosDesde (lista "Estornos de hoje", seção 11.19)', () => {
    const DESDE = new Date('2026-11-21T03:00:00.000Z');
    let seq = 0;

    async function pagamento(
      tenantId: typeof ANA,
      campos: Record<string, unknown>,
    ): Promise<string> {
      seq += 1;
      const pedidoId = String(seq).padStart(24, 'a');
      await repositorio.inserir(tenantId, {
        ...NOVO,
        pedidoId,
        idExterno: `ext-${seq}`,
      });
      await modelo.updateOne({ pedidoId }, campos);
      return pedidoId;
    }

    it('as três situações de estorno desde o instante (inclusive nele), o mais recente primeiro, sem as datas do banco', async () => {
      const antigo = await pagamento(ANA, {
        situacao: 'estornado',
        estornoSolicitadoEm: DESDE,
      });
      const recente = await pagamento(ANA, {
        situacao: 'estorno_pendente',
        estornoSolicitadoEm: new Date('2026-11-21T12:00:00.000Z'),
      });
      const falho = await pagamento(ANA, {
        situacao: 'estorno_falhou',
        estornoSolicitadoEm: new Date('2026-11-21T08:00:00.000Z'),
      });
      await pagamento(ANA, {
        situacao: 'estornado',
        estornoSolicitadoEm: new Date(DESDE.getTime() - 1),
      });
      await pagamento(ANA, { situacao: 'aprovado' });
      await pagamento(ANA, { situacao: 'expirado' });

      const lista = await repositorio.listarEstornosDesde(ANA, DESDE);

      expect(lista.map((p) => [p.pedidoId, p.situacao])).toEqual([
        [recente, 'estorno_pendente'],
        [falho, 'estorno_falhou'],
        [antigo, 'estornado'],
      ]);
      expect(lista[0]).toEqual({
        ...NOVO,
        id: expect.stringMatching(/^[0-9a-f]{24}$/) as string,
        pedidoId: recente,
        idExterno: expect.any(String) as string,
        situacao: 'estorno_pendente',
      });
    });

    it('isolamento (RNF14): estorno de outra loja não aparece', async () => {
      await pagamento(BETO, {
        situacao: 'estornado',
        estornoSolicitadoEm: DESDE,
      });

      expect(await repositorio.listarEstornosDesde(ANA, DESDE)).toEqual([]);
      expect(await repositorio.listarEstornosDesde(BETO, DESDE)).toHaveLength(
        1,
      );
    });
  });

  describe('contarPendentes (desconexão, E3-6 (b))', () => {
    it('conta só os pendentes da loja; outras situações e outra loja não entram (RNF14)', async () => {
      await repositorio.inserir(ANA, NOVO);
      await repositorio.inserir(ANA, {
        ...NOVO,
        pedidoId: 'dddddddddddddddddddddddd',
        idExterno: '2',
      });
      await repositorio.inserir(ANA, {
        ...NOVO,
        pedidoId: 'eeeeeeeeeeeeeeeeeeeeeeee',
        idExterno: '3',
      });
      await repositorio.inserir(BETO, {
        ...NOVO,
        pedidoId: 'ffffffffffffffffffffffff',
        idExterno: '4',
      });
      await modelo.updateOne({ idExterno: '3' }, { situacao: 'aprovado' });

      expect(await repositorio.contarPendentes(ANA)).toBe(2);
      expect(await repositorio.contarPendentes(BETO)).toBe(1);
      expect(
        await repositorio.contarPendentes(
          tenantIdDe('111111111111111111111111'),
        ),
      ).toBe(0);
    });
  });

  describe('mudarSituacao (atualização condicional, seção 4.11)', () => {
    const EM = new Date('2026-11-21T22:05:00.000Z');

    async function idDoPagamento(): Promise<string> {
      return (await repositorio.buscarPorPedido(ANA, PEDIDO))!.id;
    }

    it('muda a situação, grava a data dela e só vale uma vez (RNF10)', async () => {
      await repositorio.inserir(ANA, NOVO);
      const id = await idDoPagamento();
      const mudanca = { de: 'pendente', para: 'aprovado', em: EM } as const;

      expect(await repositorio.mudarSituacao(ANA, id, mudanca)).toBe(true);
      expect(await repositorio.mudarSituacao(ANA, id, mudanca)).toBe(false);

      expect(await modelo.findById(id).lean()).toMatchObject({
        situacao: 'aprovado',
        aprovadoEm: EM,
      });
      expect((await repositorio.buscarPorPedido(ANA, PEDIDO))?.situacao).toBe(
        'aprovado',
      );
    });

    it('situação lida diferente da gravada: false e nada muda', async () => {
      await repositorio.inserir(ANA, NOVO);
      const id = await idDoPagamento();

      expect(
        await repositorio.mudarSituacao(ANA, id, {
          de: 'expirado',
          para: 'estorno_pendente',
          em: EM,
        }),
      ).toBe(false);

      expect(await modelo.findById(id).lean()).toMatchObject({
        situacao: 'pendente',
      });
    });

    it('estorno_pendente grava estornoSolicitadoEm e expirado não grava data', async () => {
      await repositorio.inserir(ANA, NOVO);
      const id = await idDoPagamento();

      await repositorio.mudarSituacao(ANA, id, {
        de: 'pendente',
        para: 'expirado',
        em: EM,
      });
      const expirado = await modelo.findById(id).lean();
      expect(expirado?.situacao).toBe('expirado');
      expect(expirado).not.toHaveProperty('aprovadoEm');
      expect(expirado).not.toHaveProperty('estornoSolicitadoEm');
      await repositorio.mudarSituacao(ANA, id, {
        de: 'expirado',
        para: 'estorno_pendente',
        em: EM,
      });
      expect(await modelo.findById(id).lean()).toMatchObject({
        situacao: 'estorno_pendente',
        estornoSolicitadoEm: EM,
      });
    });

    it('isolamento (RNF14): com o tenantId de outra loja não muda nada', async () => {
      await repositorio.inserir(ANA, NOVO);
      const id = await idDoPagamento();

      expect(
        await repositorio.mudarSituacao(BETO, id, {
          de: 'pendente',
          para: 'aprovado',
          em: EM,
        }),
      ).toBe(false);

      expect(await modelo.findById(id).lean()).toMatchObject({
        situacao: 'pendente',
      });
    });
  });
});
