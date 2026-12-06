import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { EnviarMensagemEntregadorCancelamento } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador-cancelamento.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { EnvioWhatsappMemoria } from '../../../../../apoio/envio-whatsapp.memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

const CANCELADO: Partial<Pedido> = {
  tipo: 'delivery',
  status: 'cancelado',
  motivoCancelamento: 'Cliente desistiu.',
  total: 4500,
  formaPagamento: 'dinheiro',
  trocoPara: 5000,
  endereco: {
    cep: '01234567',
    logradouro: 'Rua das Flores',
    numero: '123',
    complemento: null,
    pontoReferencia: null,
    bairro: 'Centro',
    cidade: 'São Paulo',
    uf: 'SP',
  },
  entregador: {
    entregadorId: 'e-1',
    nome: 'Zé Moto',
    whatsapp: '11955554444',
  },
};

describe('EnviarMensagemEntregadorCancelamento (RF28 ampliado)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let envio: EnvioWhatsappMemoria;
  let caso: EnviarMensagemEntregadorCancelamento;

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    envio = new EnvioWhatsappMemoria();
    const lojas = {
      obter: () => Promise.resolve({ nome: 'Lanche Ana' }),
    } as unknown as LojasParaPedido;
    caso = new EnviarMensagemEntregadorCancelamento(pedidos, lojas, envio);
    pedidos.pedidos.push({ ...pedidoDeTeste(CANCELADO), tenantId: ANA });
  });

  it('avisa o WhatsApp da cópia do entregador, com o motivo e sem dado do cliente', async () => {
    const resultado = await caso.executar(ANA, 'pedido-1');

    expect(resultado).toEqual({ decisao: 'concluir', numeroPedido: 12 });
    expect(envio.envios).toEqual([
      {
        tenantId: ANA,
        telefone: '11955554444',
        texto:
          'Lanche Ana: a entrega do pedido #12 foi cancelada.\nMotivo: Cliente desistiu.',
      },
    ]);
  });

  it.each([
    ['sem_conexao', 'informar'],
    ['numero_invalido', 'avisar'],
    ['indisponivel', 'repetir'],
  ] as const)('resultado %s: decisão %s', async (resultado, decisao) => {
    envio.resultado = resultado;

    expect(await caso.executar(ANA, 'pedido-1')).toEqual({
      decisao,
      numeroPedido: 12,
    });
  });

  it('pedido sem entregador: nada é enviado', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], entregador: null };

    expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido cancelado sem motivo gravado: nada é enviado', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], motivoCancelamento: null };

    expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido fora de cancelado: nada é enviado', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], status: 'saiu_para_entrega' };

    expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido de outra loja não é lido nem enviado (RNF14)', async () => {
    expect(await caso.executar(BETO, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido inexistente: nada é enviado', async () => {
    expect(await caso.executar(ANA, 'nenhum')).toBeNull();
  });
});
