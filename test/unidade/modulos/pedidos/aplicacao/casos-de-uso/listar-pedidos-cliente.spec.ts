import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoClientes } from '../../../../../../src/modulos/clientes/aplicacao/servico-clientes';
import { ListarPedidosCliente } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/listar-pedidos-cliente.caso-de-uso';
import { RepositorioClientesMemoria } from '../../../../../apoio/repositorio-clientes.memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const PRIMEIRO = new Date('2026-11-20T22:00:00.000Z');

describe('ListarPedidosCliente (histórico do cliente, RF13)', () => {
  let clientes: ServicoClientes;
  let pedidos: RepositorioPedidosMemoria;
  let listar: ListarPedidosCliente;
  let carla: string;

  const gravar = (
    tenantId: typeof ANA,
    n: number,
    clienteId: string,
    campos: Parameters<typeof pedidoDeTeste>[0] = {},
  ) =>
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        id: n.toString(16).padStart(24, '0'),
        numero: n,
        clienteId,
        criadoEm: new Date(Date.UTC(2026, 10, 1, 12, 0, n)),
        ...campos,
      }),
      tenantId,
    });

  beforeEach(async () => {
    const repositorio = new RepositorioClientesMemoria();
    clientes = new ServicoClientes(repositorio);
    pedidos = new RepositorioPedidosMemoria();
    listar = new ListarPedidosCliente(clientes, pedidos);
    carla = await clientes.registrarPedido(
      ANA,
      {
        nome: 'Carla',
        whatsapp: '13999990000',
        endereco: null,
        pontoEntrega: null,
      },
      PRIMEIRO,
    );
  });

  it('traz o cliente e todos os pedidos dele em qualquer status, do mais recente para o mais antigo', async () => {
    gravar(ANA, 1, carla, { status: 'concluido', total: 2000 });
    gravar(ANA, 2, carla, { status: 'recusado', tipo: 'delivery' });
    gravar(ANA, 3, carla, { status: 'aguardando_pagamento' });
    gravar(ANA, 4, carla, { status: 'cancelado' });

    const historico = await listar.executar(ANA, carla, {});

    expect(historico.cliente).toEqual({
      id: carla,
      nome: 'Carla',
      whatsapp: '13999990000',
      totalPedidos: 1,
      ultimoPedidoEm: PRIMEIRO.toISOString(),
    });
    expect(historico.pedidos.map((p) => [p.numero, p.status])).toEqual([
      [4, 'cancelado'],
      [3, 'aguardando_pagamento'],
      [2, 'recusado'],
      [1, 'concluido'],
    ]);
    expect(historico.pedidos[3]).toEqual({
      id: '000000000000000000000001',
      numero: 1,
      criadoEm: '2026-11-01T12:00:01.000Z',
      status: 'concluido',
      tipo: 'retirada',
      total: 2000,
    });
    expect(historico.pedidos[2].tipo).toBe('delivery');
    expect(historico.proximoCursor).toBeNull();
  });

  it('120 pedidos dão páginas de 50, 50 e 20, sem repetir nem pular, com criadoEm iguais desempatados pelo _id', async () => {
    for (let n = 1; n <= 120; n += 1) {
      gravar(ANA, n, carla, {
        criadoEm: new Date(Date.UTC(2026, 10, 1, 12, 0, Math.ceil(n / 2))),
      });
    }

    const numeros: number[] = [];
    const tamanhos: number[] = [];
    let cursor: string | undefined;
    do {
      const pagina = await listar.executar(ANA, carla, { cursor });
      tamanhos.push(pagina.pedidos.length);
      numeros.push(...pagina.pedidos.map((p) => p.numero));
      cursor = pagina.proximoCursor ?? undefined;
    } while (cursor !== undefined);

    expect(tamanhos).toEqual([50, 50, 20]);
    expect(numeros).toEqual(Array.from({ length: 120 }, (_, i) => 120 - i));
  });

  it('cliente sem pedidos: lista vazia', async () => {
    expect(await listar.executar(ANA, carla, {})).toMatchObject({
      pedidos: [],
      proximoCursor: null,
    });
  });

  it('RNF14: pedido de outra loja nunca entra no histórico', async () => {
    gravar(ANA, 1, carla);
    gravar(BETO, 2, carla);

    const { pedidos: lidos } = await listar.executar(ANA, carla, {});

    expect(lidos.map((p) => p.numero)).toEqual([1]);
  });

  it('RNF14: o clienteId da loja A na loja B, e o inexistente, são CLIENTE_NAO_ENCONTRADO', async () => {
    gravar(ANA, 1, carla);

    for (const [tenantId, clienteId] of [
      [BETO, carla],
      [ANA, 'ffffffffffffffffffffffff'],
    ] as const) {
      const erro = await listar
        .executar(tenantId, clienteId, {})
        .catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect(erro).toMatchObject({ codigo: 'CLIENTE_NAO_ENCONTRADO' });
    }
  });

  it('RNF14: o cursor montado na loja A, usado na loja B, não traz pedidos da A', async () => {
    for (let n = 1; n <= 60; n += 1) gravar(ANA, n, carla);
    const cursorDaAna =
      (await listar.executar(ANA, carla, {})).proximoCursor ?? '';
    const carlaNoBeto = await clientes.registrarPedido(
      BETO,
      {
        nome: 'Carla',
        whatsapp: '13999990000',
        endereco: null,
        pontoEntrega: null,
      },
      PRIMEIRO,
    );
    gravar(BETO, 100, carlaNoBeto, {
      criadoEm: new Date('2026-10-01T12:00:00.000Z'),
    });

    const { pedidos: lidos } = await listar.executar(BETO, carlaNoBeto, {
      cursor: cursorDaAna,
    });

    expect(lidos.map((p) => p.numero)).toEqual([100]);
  });

  it('cursor ilegível é VALIDACAO no campo cursor', async () => {
    const erro = await listar
      .executar(ANA, carla, { cursor: 'adulterado' })
      .catch((e: unknown) => e);

    expect(erro).toMatchObject({
      codigo: 'VALIDACAO',
      detalhes: [{ campo: 'cursor', mensagem: 'Página inválida.' }],
    });
  });
});
