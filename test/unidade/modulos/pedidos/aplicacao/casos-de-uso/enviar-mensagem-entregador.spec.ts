import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { LojasParaPedido } from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-pedido.porta';
import { EnviarMensagemEntregador } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/enviar-mensagem-entregador.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { EnvioWhatsappMemoria } from '../../../../../apoio/envio-whatsapp.memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

const DESPACHADO: Partial<Pedido> = {
  tipo: 'delivery',
  status: 'saiu_para_entrega',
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

describe('EnviarMensagemEntregador (RF28; seção 11.25)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let envio: EnvioWhatsappMemoria;
  let caso: EnviarMensagemEntregador;

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    envio = new EnvioWhatsappMemoria();
    const lojas = {
      obter: () => Promise.resolve({ nome: 'Lanche Ana' }),
    } as unknown as LojasParaPedido;
    caso = new EnviarMensagemEntregador(pedidos, lojas, envio);
    pedidos.pedidos.push({ ...pedidoDeTeste(DESPACHADO), tenantId: ANA });
  });

  it('envia ao WhatsApp da cópia do entregador o texto com endereço, cliente e troco (seção 5.3)', async () => {
    const resultado = await caso.executar(ANA, 'pedido-1');

    expect(resultado).toEqual({ decisao: 'concluir', numeroPedido: 12 });
    expect(envio.envios).toEqual([
      {
        tenantId: ANA,
        telefone: '11955554444',
        texto:
          'Lanche Ana: entrega do pedido #12\n' +
          'Cliente: Carla, (13) 99999-0000\n' +
          'Endereço: Rua das Flores, 123 - Centro, São Paulo/SP - CEP 01234-567\n' +
          'Cobrar: R$ 45,00 em dinheiro. Levar troco de R$ 5,00 (troco para R$ 50,00).',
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

  describe('link do mapa (p24)', () => {
    const RAIO = {
      modo: 'raio',
      bairro: null,
      cidade: null,
      distanciaMetros: 2500,
      faixaTetoMetros: 3000,
      origemMedicao: 'rota',
    } as const;

    it('modo raio com ponto: a mensagem leva o link do mapa', async () => {
      pedidos.pedidos[0] = {
        ...pedidos.pedidos[0],
        calculoEntrega: {
          ...RAIO,
          pontoEntrega: { latitude: -23.55052, longitude: -46.633308 },
        },
      };

      await caso.executar(ANA, 'pedido-1');

      expect(envio.envios[0].texto).toContain(
        'CEP 01234-567\nMapa: https://www.google.com/maps/search/?api=1&query=-23.550520,-46.633308\nCobrar:',
      );
    });

    it('modo raio com ponto excluído: só o endereço em texto', async () => {
      pedidos.pedidos[0] = {
        ...pedidos.pedidos[0],
        calculoEntrega: { ...RAIO, pontoEntrega: null },
      };

      await caso.executar(ANA, 'pedido-1');

      expect(envio.envios[0].texto).not.toContain('Mapa');
    });
  });

  it('pedido sem entregador: nada é enviado', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], entregador: null };

    expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido sem endereço (Retirada): nada é enviado', async () => {
    pedidos.pedidos[0] = { ...pedidos.pedidos[0], endereco: null };

    expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it.each([
    { nome: null, whatsapp: null },
    { nome: 'Carla', whatsapp: null },
    { nome: null, whatsapp: '13999990000' },
  ])(
    'dados do cliente excluídos (%j, RNF09): nada é enviado',
    async (cliente) => {
      pedidos.pedidos[0] = { ...pedidos.pedidos[0], cliente };

      expect(await caso.executar(ANA, 'pedido-1')).toBeNull();
      expect(envio.envios).toEqual([]);
    },
  );

  it('pedido de outra loja não é lido nem enviado (RNF14)', async () => {
    expect(await caso.executar(BETO, 'pedido-1')).toBeNull();
    expect(envio.envios).toEqual([]);
  });

  it('pedido inexistente: nada é enviado', async () => {
    expect(await caso.executar(ANA, 'nenhum')).toBeNull();
  });
});
