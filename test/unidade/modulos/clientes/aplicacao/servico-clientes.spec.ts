import type { EnderecoEntrega } from '../../../../../src/contratos';
import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoClientes } from '../../../../../src/modulos/clientes/aplicacao/servico-clientes';
import { RepositorioClientesMemoria } from '../../../../apoio/repositorio-clientes.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CASA: EnderecoEntrega = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  numero: '10',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
};
const PRIMEIRO = new Date('2026-11-20T22:00:00.000Z');
const SEGUNDO = new Date('2026-11-21T22:00:00.000Z');

describe('ServicoClientes (porta Clientes; RF04, RF16)', () => {
  let repositorio: RepositorioClientesMemoria;
  let clientes: ServicoClientes;

  beforeEach(() => {
    repositorio = new RepositorioClientesMemoria();
    clientes = new ServicoClientes(repositorio);
  });

  it('primeiro pedido: cria o cliente da loja com o nome, um pedido e o endereço do Delivery', async () => {
    const id = await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: CASA },
      PRIMEIRO,
    );

    expect(repositorio.clientes).toEqual([
      {
        id,
        tenantId: ANA,
        whatsapp: '13999990000',
        nome: 'Carla',
        enderecos: [CASA],
        totalPedidos: 1,
        ultimoPedidoEm: PRIMEIRO,
      },
    ]);
  });

  it('segundo pedido com o mesmo WhatsApp: o mesmo cliente, com o último nome, sem repetir o endereço', async () => {
    const id = await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: CASA },
      PRIMEIRO,
    );
    const outra = { ...CASA, numero: '20' };

    expect(
      await clientes.registrarPedido(
        ANA,
        {
          nome: 'Carla Souza',
          whatsapp: '13999990000',
          endereco: { ...CASA, pontoReferencia: 'Portão azul' },
        },
        SEGUNDO,
      ),
    ).toBe(id);
    await clientes.registrarPedido(
      ANA,
      { nome: 'Carla Souza', whatsapp: '13999990000', endereco: outra },
      SEGUNDO,
    );

    expect(repositorio.clientes).toEqual([
      expect.objectContaining({
        id,
        nome: 'Carla Souza',
        enderecos: [CASA, outra],
        totalPedidos: 3,
        ultimoPedidoEm: SEGUNDO,
      }),
    ]);
  });

  it('Retirada: conta o pedido sem guardar endereço', async () => {
    await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: null },
      PRIMEIRO,
    );

    expect(repositorio.clientes[0]).toMatchObject({
      enderecos: [],
      totalPedidos: 1,
    });
  });

  it('RNF14: o mesmo WhatsApp em outra loja é outro cliente', async () => {
    const deAna = await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: CASA },
      PRIMEIRO,
    );
    const deBeto = await clientes.registrarPedido(
      BETO,
      { nome: 'Carla B', whatsapp: '13999990000', endereco: null },
      SEGUNDO,
    );

    expect(deBeto).not.toBe(deAna);
    expect(
      repositorio.clientes.map((c) => [
        c.tenantId,
        c.totalPedidos,
        c.enderecos,
      ]),
    ).toEqual([
      [ANA, 1, [CASA]],
      [BETO, 1, []],
    ]);
  });
});

describe('ServicoClientes.obter (histórico do lojista, RF13)', () => {
  it('devolve o cliente da loja como o painel o vê, sem endereços', async () => {
    const repositorio = new RepositorioClientesMemoria();
    const clientes = new ServicoClientes(repositorio);
    const id = await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: CASA },
      PRIMEIRO,
    );

    expect(await clientes.obter(ANA, id)).toEqual({
      id,
      nome: 'Carla',
      whatsapp: '13999990000',
      totalPedidos: 1,
      ultimoPedidoEm: PRIMEIRO.toISOString(),
    });
  });

  it('RNF14: o cliente de outra loja e o inexistente são null', async () => {
    const repositorio = new RepositorioClientesMemoria();
    const clientes = new ServicoClientes(repositorio);
    const id = await clientes.registrarPedido(
      ANA,
      { nome: 'Carla', whatsapp: '13999990000', endereco: null },
      PRIMEIRO,
    );

    expect(await clientes.obter(BETO, id)).toBeNull();
    expect(await clientes.obter(ANA, 'ffffffffffffffffffffffff')).toBeNull();
  });
});
