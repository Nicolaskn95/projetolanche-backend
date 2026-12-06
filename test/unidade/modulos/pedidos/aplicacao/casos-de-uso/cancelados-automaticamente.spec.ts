import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ListarCanceladosAutomaticamente } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-cancelados-automaticamente.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioPagamentosMemoria } from '../../../../../apoio/repositorio-pagamentos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
/** 21/11/2026 10:00 em São Paulo; a meia-noite de hoje é 03:00Z. */
const AGORA = new Date('2026-11-21T13:00:00.000Z');
const MEIA_NOITE = new Date('2026-11-21T03:00:00.000Z');

describe('ListarCanceladosAutomaticamente (RF38, R3-6 a)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let pagamentos: RepositorioPagamentosMemoria;
  let listar: ListarCanceladosAutomaticamente;

  function semear(id: string, campos: Partial<Pedido> = {}, tenantId = ANA) {
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        id,
        status: 'cancelado',
        origemCancelamento: 'falta_resposta',
        canceladoEm: new Date('2026-11-21T12:00:00.000Z'),
        ...campos,
      }),
      tenantId,
    });
  }

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    pagamentos = new RepositorioPagamentosMemoria();
    listar = new ListarCanceladosAutomaticamente(
      pedidos,
      new RelogioFixo(AGORA),
      pagamentos,
    );
  });

  it('de Dinheiro, Cartão e PIX, do cancelamento mais recente ao mais antigo', async () => {
    semear('d', {
      formaPagamento: 'dinheiro',
      canceladoEm: new Date('2026-11-21T05:00:00.000Z'),
    });
    semear('c', {
      formaPagamento: 'cartao_entrega',
      canceladoEm: new Date('2026-11-21T12:30:00.000Z'),
    });
    semear('p', {
      formaPagamento: 'pix',
      canceladoEm: new Date('2026-11-21T08:00:00.000Z'),
    });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista.map((p) => p.id)).toEqual(['c', 'p', 'd']);
    expect(lista[0]).toMatchObject({
      status: 'cancelado',
      origemCancelamento: 'falta_resposta',
    });
  });

  it('o PIX sai com a situação do pagamento', async () => {
    semear('p', { formaPagamento: 'pix' });
    await pagamentos.inserir(ANA, {
      pedidoId: 'p',
      provedor: 'mercado_pago',
      idConta: 'conta-1',
      idExterno: 'ext-p',
      copiaECola: 'copia-secreta',
      expiraEm: AGORA,
      valor: 1500,
    });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista[0].pagamento.pix?.situacao).toBe('pendente');
  });

  it('fora da lista: outras origens, outros status, cancelados antes de 00:00 de hoje', async () => {
    for (const origem of ['lojista', 'cliente', 'pix_expirado'] as const) {
      semear(`origem-${origem}`, { origemCancelamento: origem });
    }
    semear('sem-origem', { origemCancelamento: null });
    semear('ontem', { canceladoEm: new Date(MEIA_NOITE.getTime() - 1) });
    semear('meia-noite', { canceladoEm: MEIA_NOITE });

    const { pedidos: lista } = await listar.executar(ANA);

    expect(lista.map((p) => p.id)).toEqual(['meia-noite']);
  });

  it('sem cancelados hoje: lista vazia', async () => {
    expect(await listar.executar(ANA)).toEqual({ pedidos: [] });
  });

  it('RNF14: cancelados de outra loja nunca aparecem', async () => {
    semear('de-beto', {}, BETO);
    semear('de-ana');

    expect((await listar.executar(ANA)).pedidos.map((p) => p.id)).toEqual([
      'de-ana',
    ]);
  });
});
