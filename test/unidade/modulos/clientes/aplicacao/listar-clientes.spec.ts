import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { ListarClientes } from '../../../../../src/modulos/clientes/aplicacao/casos-de-uso/listar-clientes.caso-de-uso';
import { RepositorioClientesMemoria } from '../../../../apoio/repositorio-clientes.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

function cliente(
  repositorio: RepositorioClientesMemoria,
  tenantId: typeof ANA,
  n: number,
  ultimoPedidoEm: Date,
  id = n.toString(16).padStart(24, '0'),
) {
  repositorio.clientes.push({
    id,
    tenantId,
    whatsapp: `1399999${n.toString().padStart(4, '0')}`,
    nome: `Cliente ${n}`,
    enderecos: [],
    totalPedidos: n,
    ultimoPedidoEm,
  });
}

describe('ListarClientes (RF13)', () => {
  let repositorio: RepositorioClientesMemoria;
  let listar: ListarClientes;

  beforeEach(() => {
    repositorio = new RepositorioClientesMemoria();
    listar = new ListarClientes(repositorio);
  });

  it('traz nome, WhatsApp, total e último pedido, do mais recente para o mais antigo', async () => {
    cliente(repositorio, ANA, 1, new Date('2026-11-20T12:00:00.000Z'));
    cliente(repositorio, ANA, 2, new Date('2026-11-22T12:00:00.000Z'));

    const lista = await listar.executar(ANA, {});

    expect(lista).toEqual({
      clientes: [
        {
          id: '000000000000000000000002',
          nome: 'Cliente 2',
          whatsapp: '13999990002',
          totalPedidos: 2,
          ultimoPedidoEm: '2026-11-22T12:00:00.000Z',
        },
        {
          id: '000000000000000000000001',
          nome: 'Cliente 1',
          whatsapp: '13999990001',
          totalPedidos: 1,
          ultimoPedidoEm: '2026-11-20T12:00:00.000Z',
        },
      ],
      proximoCursor: null,
    });
  });

  it('120 clientes dão páginas de 50, 50 e 20, sem repetir nem pular, com datas iguais desempatadas pelo _id', async () => {
    for (let n = 1; n <= 120; n += 1) {
      // De dois em dois clientes, o mesmo instante.
      cliente(
        repositorio,
        ANA,
        n,
        new Date(Date.UTC(2026, 10, 1, 12, 0, Math.ceil(n / 2))),
      );
    }

    const ids: string[] = [];
    const tamanhos: number[] = [];
    let cursor: string | undefined;
    do {
      const pagina = await listar.executar(ANA, { cursor });
      tamanhos.push(pagina.clientes.length);
      ids.push(...pagina.clientes.map((c) => c.id));
      cursor = pagina.proximoCursor ?? undefined;
    } while (cursor !== undefined);

    expect(tamanhos).toEqual([50, 50, 20]);
    expect(new Set(ids).size).toBe(120);
    expect(ids[0]).toBe('000000000000000000000078');
    expect(ids[119]).toBe('000000000000000000000001');
  });

  it('uma página exata de 50 não deixa cursor para uma página vazia', async () => {
    for (let n = 1; n <= 50; n += 1) {
      cliente(repositorio, ANA, n, new Date(Date.UTC(2026, 10, 1, 12, 0, n)));
    }

    expect((await listar.executar(ANA, {})).proximoCursor).toBeNull();
  });

  it('cliente que pede entre uma página e outra sobe ao topo e não quebra a leitura', async () => {
    for (let n = 1; n <= 60; n += 1) {
      cliente(repositorio, ANA, n, new Date(Date.UTC(2026, 10, 1, 12, 0, n)));
    }
    const primeira = await listar.executar(ANA, {});
    // O cliente 1 (o mais antigo) faz um pedido agora.
    repositorio.clientes[0].ultimoPedidoEm = new Date(
      '2026-11-30T12:00:00.000Z',
    );

    const segunda = await listar.executar(ANA, {
      cursor: primeira.proximoCursor ?? undefined,
    });

    expect(segunda.clientes.map((c) => c.id)).toEqual(
      Array.from({ length: 9 }, (_, i) =>
        (10 - i).toString(16).padStart(24, '0'),
      ),
    );
  });

  it('RNF14: cliente de outra loja não aparece, e o cursor da loja A usado na loja B não traz dados da loja A', async () => {
    for (let n = 1; n <= 60; n += 1) {
      cliente(repositorio, ANA, n, new Date(Date.UTC(2026, 10, 1, 12, 0, n)));
    }
    cliente(repositorio, BETO, 100, new Date('2026-10-01T12:00:00.000Z'));
    const cursorDaAna = (await listar.executar(ANA, {})).proximoCursor ?? '';

    const deBeto = await listar.executar(BETO, { cursor: cursorDaAna });
    const semCursor = await listar.executar(BETO, {});

    expect(deBeto.clientes).toEqual([
      expect.objectContaining({ id: '000000000000000000000064' }),
    ]);
    expect(semCursor.clientes.map((c) => c.id)).toEqual([
      '000000000000000000000064',
    ]);
  });

  it('cursor ilegível é VALIDACAO no campo cursor', async () => {
    const erro = await listar
      .executar(ANA, { cursor: 'adulterado' })
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({
      codigo: 'VALIDACAO',
      detalhes: [{ campo: 'cursor', mensagem: 'Página inválida.' }],
    });
  });
});
