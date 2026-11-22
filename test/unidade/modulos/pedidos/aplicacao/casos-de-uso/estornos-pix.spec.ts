import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ListarEstornosPix } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-estornos-pix.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import type { SituacaoPagamentoPix } from '../../../../../../src/contratos';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
/** 21/11/2026 10:00 em São Paulo; a meia-noite de hoje é 03:00Z. */
const AGORA = new Date('2026-11-21T13:00:00.000Z');
const MEIA_NOITE = new Date('2026-11-21T03:00:00.000Z');

describe('ListarEstornosPix (RF26, E3-5 b, seção 11.19)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let pagamentos: RepositorioPagamentosMemoria;
  let listar: ListarEstornosPix;

  /** Pedido e pagamento PIX; `estornoEm` null deixa o pagamento sem estorno pedido. */
  async function semear(
    id: string,
    campos: {
      status?: Pedido['status'];
      forma?: Pedido['formaPagamento'];
      situacao?: SituacaoPagamentoPix;
      estornoEm?: Date | null;
      tenantId?: typeof ANA;
    } = {},
  ): Promise<void> {
    const {
      status = 'recusado',
      forma = 'pix',
      situacao = 'estornado',
      estornoEm = new Date('2026-11-21T12:00:00.000Z'),
      tenantId = ANA,
    } = campos;
    pedidos.pedidos.push({
      ...pedidoDeTeste({ id, status, formaPagamento: forma }),
      tenantId,
    });
    await pagamentos.inserir(tenantId, {
      pedidoId: id,
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: `ext-${id}`,
      copiaECola: 'copia-secreta',
      expiraEm: AGORA,
      valor: 1500,
    });
    pagamentos.pagamentos = pagamentos.pagamentos.map((p) =>
      p.pedidoId === id
        ? {
            ...p,
            situacao,
            ...(estornoEm === null ? {} : { estornoSolicitadoEm: estornoEm }),
          }
        : p,
    );
  }

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    pagamentos = new RepositorioPagamentosMemoria();
    listar = new ListarEstornosPix(pedidos, new RelogioFixo(AGORA), pagamentos);
  });

  it('as três situações de estorno, do pedido de estorno mais recente ao mais antigo, com a situação de cada um', async () => {
    await semear('antigo', {
      situacao: 'estornado',
      estornoEm: new Date('2026-11-21T05:00:00.000Z'),
    });
    await semear('novo', {
      status: 'cancelado',
      situacao: 'estorno_pendente',
      estornoEm: new Date('2026-11-21T12:30:00.000Z'),
    });
    await semear('meio', {
      situacao: 'estorno_falhou',
      estornoEm: new Date('2026-11-21T08:00:00.000Z'),
    });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista.map((p) => [p.id, p.pagamento.pix?.situacao])).toEqual([
      ['novo', 'estorno_pendente'],
      ['meio', 'estorno_falhou'],
      ['antigo', 'estornado'],
    ]);
    expect(lista[0]).toMatchObject({
      status: 'cancelado',
      acoes: { proximoStatus: null, podeRecusar: false, podeCancelar: false },
    });
  });

  it('inclui o pagamento tardio: pedido cancelado por expiração e pago depois', async () => {
    await semear('tardio', {
      status: 'cancelado',
      situacao: 'estorno_pendente',
    });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista.map((p) => p.id)).toEqual(['tardio']);
  });

  it('fora da lista: Dinheiro, PIX sem estorno, pedido em andamento e estorno antes de 00:00 de hoje', async () => {
    await semear('dinheiro', { forma: 'dinheiro', situacao: 'estornado' });
    await semear('expirado', {
      status: 'cancelado',
      situacao: 'expirado',
      estornoEm: null,
    });
    await semear('cancelado-sem-pagar', {
      status: 'cancelado',
      situacao: 'cancelado',
      estornoEm: null,
    });
    await semear('andamento', { status: 'em_preparo', situacao: 'estornado' });
    await semear('ontem', {
      estornoEm: new Date(MEIA_NOITE.getTime() - 1),
    });
    await semear('meia-noite', { estornoEm: MEIA_NOITE });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista.map((p) => p.id)).toEqual(['meia-noite']);
  });

  it('sem estornos hoje: lista vazia', async () => {
    expect(await listar.executar(ANA)).toEqual({ pedidos: [] });
  });

  it('RNF14: estornos de outra loja nunca aparecem', async () => {
    await semear('de-beto', { tenantId: BETO });
    await semear('de-ana');

    expect((await listar.executar(ANA)).pedidos.map((p) => p.id)).toEqual([
      'de-ana',
    ]);
    expect((await listar.executar(BETO)).pedidos.map((p) => p.id)).toEqual([
      'de-beto',
    ]);
  });
});
