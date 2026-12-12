import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoClientes } from '../../../../../../src/modulos/clientes/aplicacao/servico-clientes';
import { ReaplicarExclusoes } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/reaplicar-exclusoes.caso-de-uso';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioClientesMemoria } from '../../../../../apoio/repositorio-clientes.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

/** Restauração de backup (RNF09, gap G5): reaplica a exclusão nos clientes já excluídos. */
describe('ReaplicarExclusoes (RNF09, G5)', () => {
  let repositorioClientes: RepositorioClientesMemoria;
  let clientes: ServicoClientes;
  let pedidos: RepositorioPedidosMemoria;
  let cupons: CuponsEmMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let relogio: RelogioFixo;
  let reaplicar: ReaplicarExclusoes;
  let carla: string;

  beforeEach(async () => {
    repositorioClientes = new RepositorioClientesMemoria();
    clientes = new ServicoClientes(repositorioClientes);
    pedidos = new RepositorioPedidosMemoria();
    cupons = new CuponsEmMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    relogio = new RelogioFixo();
    reaplicar = new ReaplicarExclusoes(
      clientes,
      pedidos,
      cupons.servico,
      unidade,
      relogio,
    );
    carla = await clientes.registrarPedido(
      ANA,
      {
        nome: 'Carla',
        whatsapp: '13999990000',
        endereco: null,
        pontoEntrega: null,
      },
      new Date('2026-11-20T22:00:00.000Z'),
    );
  });

  it('anonimiza o cliente e os pedidos dele, mesmo com pedido em andamento no backup', async () => {
    const pedido = pedidoDeTeste({ clienteId: carla, status: 'em_preparo' });
    pedidos.pedidos.push({ ...pedido, tenantId: ANA });
    await cupons.reservado(ANA, pedido);
    const emAndamento: boolean[] = [];
    pedidos.aoGravar = () => emAndamento.push(unidade.emAndamento);

    const reaplicadas = await reaplicar.executar([
      { tenantId: ANA, clienteId: carla },
    ]);

    expect(reaplicadas).toBe(1);
    expect(repositorioClientes.clientes[0]).toMatchObject({
      nome: null,
      whatsapp: null,
      anonimizadoEm: relogio.agora(),
    });
    expect(pedidos.pedidos[0]).toMatchObject({
      cliente: { nome: null, whatsapp: null },
      status: 'em_preparo',
    });
    expect(cupons.usos.usos[0]).not.toHaveProperty('clienteWhatsapp');
    expect(emAndamento).toEqual([true]);
  });

  it('cliente que não está no backup, de outra loja ou já anonimizado não conta', async () => {
    const reaplicadas = await reaplicar.executar([
      { tenantId: BETO, clienteId: carla },
      { tenantId: ANA, clienteId: 'cccccccccccccccccccccccc' },
    ]);
    expect(reaplicadas).toBe(0);
    expect(repositorioClientes.clientes[0]?.nome).toBe('Carla');

    await reaplicar.executar([{ tenantId: ANA, clienteId: carla }]);
    expect(
      await reaplicar.executar([{ tenantId: ANA, clienteId: carla }]),
    ).toBe(0);
  });
});
