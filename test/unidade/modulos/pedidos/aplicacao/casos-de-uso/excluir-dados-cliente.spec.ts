import { Logger } from '@nestjs/common';

import { ErroAplicacao } from '../../../../../../src/compartilhado/erros/erro-aplicacao';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoClientes } from '../../../../../../src/modulos/clientes/aplicacao/servico-clientes';
import { ExcluirDadosCliente } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/excluir-dados-cliente.caso-de-uso';
import { CuponsEmMemoria } from '../../../../../apoio/cupons-em-memoria';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { RepositorioClientesMemoria } from '../../../../../apoio/repositorio-clientes.memoria';
import { UnidadeTrabalhoFalsa } from '../../../../../apoio/unidade-trabalho.falsa';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const ENDERECO = {
  cep: '11000000',
  logradouro: 'Rua Fictícia',
  numero: '1',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP' as const,
};

describe('ExcluirDadosCliente (RNF09, E7-1 a E7-3 a)', () => {
  let repositorioClientes: RepositorioClientesMemoria;
  let clientes: ServicoClientes;
  let pedidos: RepositorioPedidosMemoria;
  let cupons: CuponsEmMemoria;
  let unidade: UnidadeTrabalhoFalsa;
  let relogio: RelogioFixo;
  let excluir: ExcluirDadosCliente;
  let carla: string;

  const gravar = (campos: Parameters<typeof pedidoDeTeste>[0] = {}) => {
    const pedido = pedidoDeTeste({
      clienteId: carla,
      status: 'concluido',
      tipo: 'delivery',
      endereco: ENDERECO,
      itens: [{ ...pedidoDeTeste().itens[0], observacao: 'sem cebola' }],
      ...campos,
    });
    pedidos.pedidos.push({ ...pedido, tenantId: ANA });
    return pedido;
  };

  beforeEach(async () => {
    repositorioClientes = new RepositorioClientesMemoria();
    clientes = new ServicoClientes(repositorioClientes);
    pedidos = new RepositorioPedidosMemoria();
    cupons = new CuponsEmMemoria();
    unidade = new UnidadeTrabalhoFalsa();
    relogio = new RelogioFixo();
    excluir = new ExcluirDadosCliente(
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
        endereco: ENDERECO,
        pontoEntrega: null,
      },
      new Date('2026-11-20T22:00:00.000Z'),
    );
  });

  it('apaga os dados do cliente, dos pedidos e dos usos de cupom, e mantém o resto do pedido', async () => {
    const pedido = gravar({ id: 'p-1', total: 2500 });
    await cupons.reservado(ANA, { ...pedido, id: 'p-1' });

    await excluir.executar(ANA, carla);

    expect(repositorioClientes.clientes[0]).toMatchObject({
      nome: null,
      whatsapp: null,
      enderecos: [],
      anonimizadoEm: relogio.agora(),
      totalPedidos: 1,
    });
    expect(pedidos.pedidos[0]).toMatchObject({
      cliente: { nome: null, whatsapp: null },
      endereco: null,
      numero: pedido.numero,
      total: 2500,
      status: 'concluido',
      formaPagamento: 'cartao_entrega',
    });
    expect(pedidos.pedidos[0].itens[0]).toMatchObject({
      observacao: null,
      nome: 'X-Burger',
      total: 1500,
    });
    expect(cupons.usos.usos).toHaveLength(1);
    expect(cupons.usos.usos[0]).not.toHaveProperty('clienteWhatsapp');
    expect(unidade.desfeitas).toBe(0);
  });

  it('RNF09, S6-6: o ponto de entrega do pedido sai, e o resto do cálculo fica; o pedido de outro cliente não muda', async () => {
    const calculo = (pontoEntrega: { latitude: number; longitude: number }) =>
      ({
        modo: 'raio',
        bairro: null,
        cidade: null,
        distanciaMetros: 1500,
        faixaTetoMetros: 3000,
        origemMedicao: 'rota',
        pontoEntrega,
      }) as const;
    const ponto = { latitude: -23.9608, longitude: -46.3336 };
    gravar({ id: 'p-1', calculoEntrega: calculo(ponto) });
    gravar({ id: 'p-2', calculoEntrega: null, tipo: 'retirada' });
    gravar({
      id: 'p-3',
      clienteId: 'outro',
      calculoEntrega: calculo(ponto),
    });

    await excluir.executar(ANA, carla);

    expect(pedidos.pedidos.map((p) => p.calculoEntrega)).toEqual([
      { ...calculo(ponto), pontoEntrega: null },
      null,
      calculo(ponto),
    ]);
  });

  it('RNF09 (G2): apaga também o motivo do cancelamento, mantendo o status', async () => {
    gravar({ status: 'recusado', motivoCancelamento: 'Fora da área, Carla' });

    await excluir.executar(ANA, carla);

    expect(pedidos.pedidos[0]).toMatchObject({
      status: 'recusado',
      motivoCancelamento: null,
    });
  });

  it('RNF13 (G4): registra a exclusão só com tenantId e o id do cliente, sem nome nem número', async () => {
    gravar();
    const registro = new RegistroFalso();
    Logger.overrideLogger(registro);
    try {
      await excluir.executar(ANA, carla);
    } finally {
      Logger.overrideLogger(false);
    }

    expect(registro.infos).toHaveLength(1);
    expect(registro.infos[0]).toContain(`"tenantId":"${ANA}"`);
    expect(registro.infos[0]).toContain(`"clienteId":"${carla}"`);
    expect(registro.infos[0]).not.toContain('Carla');
    expect(registro.infos[0]).not.toContain('13999990000');
  });

  it('tudo roda dentro da unidade de trabalho', async () => {
    gravar();
    const emAndamento: boolean[] = [];
    repositorioClientes.aoGravar = () => emAndamento.push(unidade.emAndamento);
    pedidos.aoGravar = () => emAndamento.push(unidade.emAndamento);

    await excluir.executar(ANA, carla);

    expect(emAndamento).toEqual([true, true]);
  });

  it.each([
    'aguardando_pagamento',
    'novo',
    'confirmado',
    'em_preparo',
    'saiu_para_entrega',
    'pronto_para_retirada',
  ] as const)('recusa com um pedido em %s e nada muda', async (status) => {
    gravar({ id: 'p-1' });
    gravar({ id: 'p-2', status });

    await expect(excluir.executar(ANA, carla)).rejects.toMatchObject({
      codigo: 'CLIENTE_COM_PEDIDO_EM_ANDAMENTO',
      message:
        'Este cliente tem pedido em andamento. Exclua os dados depois que ele terminar.',
    });

    expect(repositorioClientes.clientes[0].nome).toBe('Carla');
    expect(pedidos.pedidos[0].cliente.nome).toBe('Carla');
  });

  it('cliente sem pedido também é excluído', async () => {
    await excluir.executar(ANA, carla);

    expect(repositorioClientes.clientes[0].whatsapp).toBeNull();
  });

  it('o cliente de outra loja responde CLIENTE_NAO_ENCONTRADO e nada muda', async () => {
    gravar();

    await expect(excluir.executar(BETO, carla)).rejects.toMatchObject({
      codigo: 'CLIENTE_NAO_ENCONTRADO',
    });
    expect(repositorioClientes.clientes[0].nome).toBe('Carla');
    expect(pedidos.pedidos[0].cliente.nome).toBe('Carla');
  });

  it('só toca os pedidos do cliente da loja', async () => {
    gravar({ id: 'p-1' });
    pedidos.pedidos.push({
      ...pedidoDeTeste({ id: 'p-2', clienteId: carla }),
      tenantId: BETO,
    });
    pedidos.pedidos.push({
      ...pedidoDeTeste({ id: 'p-3', clienteId: 'outro' }),
      tenantId: ANA,
    });

    await excluir.executar(ANA, carla);

    expect(pedidos.pedidos.map((p) => p.cliente.nome)).toEqual([
      null,
      'Carla',
      'Carla',
    ]);
  });

  it('repetir a exclusão responde CLIENTE_NAO_ENCONTRADO', async () => {
    await excluir.executar(ANA, carla);

    const erro: unknown = await excluir
      .executar(ANA, carla)
      .catch((e: unknown) => e);

    expect(erro).toBeInstanceOf(ErroAplicacao);
    expect(erro).toMatchObject({ codigo: 'CLIENTE_NAO_ENCONTRADO' });
  });

  it('o cliente sai da lista e o mesmo número vira outro cliente num pedido novo', async () => {
    await excluir.executar(ANA, carla);

    expect(await clientes.obter(ANA, carla)).toBeNull();
    const outro = await clientes.registrarPedido(
      ANA,
      {
        nome: 'Carla',
        whatsapp: '13999990000',
        endereco: null,
        pontoEntrega: null,
      },
      new Date('2026-11-25T22:00:00.000Z'),
    );
    expect(outro).not.toBe(carla);
  });

  it('o mesmo número volta a usar o cupom de um uso por cliente, e dois usos anonimizados não colidem', async () => {
    const dani = await clientes.registrarPedido(
      ANA,
      {
        nome: 'Dani',
        whatsapp: '13999990001',
        endereco: null,
        pontoEntrega: null,
      },
      new Date('2026-11-20T22:00:00.000Z'),
    );
    const daCarla = gravar({ id: 'p-1' });
    const daDani = gravar({
      id: 'p-2',
      clienteId: dani,
      cliente: { nome: 'Dani', whatsapp: '13999990001' },
    });
    const { cupomId } = await cupons.reservado(ANA, daCarla);
    await cupons.usos.inserir(ANA, {
      cupomId,
      pedidoId: daDani.id,
      clienteWhatsapp: '13999990001',
      umUsoPorCliente: true,
    });

    await excluir.executar(ANA, carla);
    await excluir.executar(ANA, dani);

    expect(cupons.usos.usos).toHaveLength(2);
    expect(cupons.usos.usos.map((u) => 'clienteWhatsapp' in u)).toEqual([
      false,
      false,
    ]);
    expect(await cupons.usos.clienteJaUsou(ANA, cupomId, '13999990000')).toBe(
      false,
    );
    expect(await cupons.usosRealizados(ANA, cupomId)).toBe(1);
  });

  it('falha no meio desfaz tudo na unidade de trabalho', async () => {
    gravar();
    const falha = new Error('falha simulada');
    jest.spyOn(cupons.servico, 'anonimizarUsos').mockRejectedValue(falha);

    await expect(excluir.executar(ANA, carla)).rejects.toBe(falha);

    expect(unidade.desfeitas).toBe(1);
  });
});
