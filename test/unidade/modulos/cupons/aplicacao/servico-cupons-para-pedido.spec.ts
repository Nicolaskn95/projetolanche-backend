import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import { ServicoCuponsParaPedido } from '../../../../../src/modulos/cupons/aplicacao/servico-cupons-para-pedido';
import type { DadosCupom } from '../../../../../src/modulos/cupons/dominio/cupom';
import { UsoDoClienteJaReservado } from '../../../../../src/modulos/cupons/aplicacao/portas/repositorio-usos-cupom.porta';
import { RepositorioCuponsMemoria } from '../../../../apoio/repositorio-cupons.memoria';
import { RepositorioUsosCupomMemoria } from '../../../../apoio/repositorio-usos-cupom.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const AGORA = new Date('2026-11-28T15:00:00.000Z');
const CARLA = '13999990000';
const BEMVINDO: DadosCupom = {
  codigo: 'BEMVINDO',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: null,
  subtotalMinimo: 3000,
  limiteUsos: null,
  umUsoPorCliente: true,
};

describe('ServicoCuponsParaPedido: reserva e devolução do uso (seções 5.5 e 11.29)', () => {
  let cupons: RepositorioCuponsMemoria;
  let usos: RepositorioUsosCupomMemoria;
  let servico: ServicoCuponsParaPedido;
  let cupomId: string;

  const reserva = (
    campos: Partial<{ pedidoId: string; whatsapp: string }>,
  ) => ({
    cupomId,
    pedidoId: 'p1',
    whatsapp: CARLA,
    subtotal: 4000,
    desconto: 500,
    ...campos,
  });
  const usosRealizados = async (tenantId = ANA) =>
    (await cupons.buscar(tenantId, cupomId))?.usosRealizados;
  const avaliarCarla = (whatsapp: string | null = CARLA) =>
    servico.avaliar(
      ANA,
      { codigo: 'bemvindo', whatsapp, subtotal: 4000 },
      AGORA,
    );

  beforeEach(async () => {
    cupons = new RepositorioCuponsMemoria();
    usos = new RepositorioUsosCupomMemoria();
    servico = new ServicoCuponsParaPedido(cupons, usos);
    cupomId = (await cupons.inserir(ANA, BEMVINDO)).id;
  });

  it('reserva: soma um uso e grava a linha com o WhatsApp e a opção do cupom', async () => {
    expect(await servico.reservar(ANA, reserva({}), AGORA)).toEqual({
      tipo: 'reservado',
    });
    expect(await usosRealizados()).toBe(1);
    expect(usos.usos).toEqual([
      {
        tenantId: ANA,
        cupomId,
        pedidoId: 'p1',
        clienteWhatsapp: CARLA,
        umUsoPorCliente: true,
      },
    ]);
  });

  it('linha 6: com uso reservado, a avaliação com o WhatsApp recusa; sem WhatsApp, vale', async () => {
    await servico.reservar(ANA, reserva({}), AGORA);

    expect(await avaliarCarla()).toEqual({
      tipo: 'invalido',
      mensagem: 'Você já usou este cupom.',
    });
    expect((await avaliarCarla(null)).tipo).toBe('valido');
    expect((await avaliarCarla('13988887777')).tipo).toBe('valido');
  });

  it('ligar a opção num cupom que já tinha usos conta os usos anteriores', async () => {
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      umUsoPorCliente: false,
    });
    await servico.reservar(ANA, reserva({}), AGORA);
    await cupons.atualizar(ANA, cupomId, BEMVINDO);

    expect(await avaliarCarla()).toMatchObject({
      mensagem: 'Você já usou este cupom.',
    });
  });

  it('o mesmo cliente reserva de novo num cupom sem a opção', async () => {
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      umUsoPorCliente: false,
    });
    await servico.reservar(ANA, reserva({}), AGORA);

    expect(
      await servico.reservar(ANA, reserva({ pedidoId: 'p2' }), AGORA),
    ).toEqual({ tipo: 'reservado' });
    expect(await usosRealizados()).toBe(2);
  });

  it('reserva recusada pela reavaliação (cupom desativado no meio-tempo), sem somar uso', async () => {
    await cupons.alterarAtivo(ANA, cupomId, false);

    expect(await servico.reservar(ANA, reserva({}), AGORA)).toEqual({
      tipo: 'invalido',
      mensagem: 'Este cupom não está disponível.',
    });
    expect(usos.usos).toEqual([]);
  });

  it('reserva recusada quando o desconto reavaliado mudou (cupom editado no meio-tempo)', async () => {
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      desconto: { tipo: 'valor_fixo', valor: 400 },
    });

    expect(await servico.reservar(ANA, reserva({}), AGORA)).toEqual({
      tipo: 'invalido',
      mensagem: 'O desconto do cupom BEMVINDO mudou de R$ 5,00 para R$ 4,00.',
    });
    expect(await usosRealizados()).toBe(0);
  });

  it('o cliente com uso reservado é recusado também na reserva', async () => {
    await servico.reservar(ANA, reserva({}), AGORA);

    expect(
      await servico.reservar(ANA, reserva({ pedidoId: 'p2' }), AGORA),
    ).toEqual({ tipo: 'invalido', mensagem: 'Você já usou este cupom.' });
    expect(await usosRealizados()).toBe(1);
  });

  it('limite: o uso que não cabe responde "Este cupom esgotou."', async () => {
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      umUsoPorCliente: false,
      limiteUsos: 1,
    });
    await servico.reservar(ANA, reserva({}), AGORA);

    expect(
      await servico.reservar(ANA, reserva({ pedidoId: 'p2' }), AGORA),
    ).toEqual({ tipo: 'invalido', mensagem: 'Este cupom esgotou.' });
    expect(await usosRealizados()).toBe(1);
  });

  it('o limite conferido pela gravação condicional (corrida): "Este cupom esgotou."', async () => {
    cupons.somarUso = () => Promise.resolve(false);

    expect(await servico.reservar(ANA, reserva({}), AGORA)).toEqual({
      tipo: 'invalido',
      mensagem: 'Este cupom esgotou.',
    });
    expect(usos.usos).toEqual([]);
  });

  it('o índice de um uso por cliente barrou um pedido simultâneo: "Você já usou este cupom."', async () => {
    usos.inserir = () => Promise.reject(new UsoDoClienteJaReservado());

    expect(await servico.reservar(ANA, reserva({}), AGORA)).toEqual({
      tipo: 'invalido',
      mensagem: 'Você já usou este cupom.',
    });
  });

  it('outro erro na gravação do uso chega a quem chamou', async () => {
    const falha = new Error('banco fora do ar');
    usos.inserir = () => Promise.reject(falha);

    await expect(servico.reservar(ANA, reserva({}), AGORA)).rejects.toBe(falha);
  });

  it('o uso do cliente só é consultado com WhatsApp e cupom de um uso por cliente', async () => {
    const consultas: string[] = [];
    const consultar = usos.clienteJaUsou.bind(usos);
    usos.clienteJaUsou = (tenantId, id, whatsapp) => {
      consultas.push(whatsapp);
      return consultar(tenantId, id, whatsapp);
    };

    await avaliarCarla(null);
    await servico.avaliar(
      ANA,
      { codigo: 'NADA', whatsapp: CARLA, subtotal: 4000 },
      AGORA,
    );
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      umUsoPorCliente: false,
    });
    await avaliarCarla();
    expect(consultas).toEqual([]);

    await cupons.atualizar(ANA, cupomId, BEMVINDO);
    await avaliarCarla();
    expect(consultas).toEqual([CARLA]);
  });

  it('devolução: remove a linha e desconta o uso; o cliente pode usar de novo', async () => {
    await servico.reservar(ANA, reserva({}), AGORA);

    await servico.devolver(ANA, cupomId, 'p1');

    expect(await usosRealizados()).toBe(0);
    expect(usos.usos).toEqual([]);
    expect((await avaliarCarla()).tipo).toBe('valido');
  });

  it('devolver de novo, ou um pedido sem uso, não desconta', async () => {
    await cupons.atualizar(ANA, cupomId, {
      ...BEMVINDO,
      umUsoPorCliente: false,
    });
    await servico.reservar(ANA, reserva({}), AGORA);
    await servico.reservar(ANA, reserva({ pedidoId: 'p2' }), AGORA);

    await servico.devolver(ANA, cupomId, 'p1');
    await servico.devolver(ANA, cupomId, 'p1');
    await servico.devolver(ANA, cupomId, 'p9');

    expect(await usosRealizados()).toBe(1);
  });

  it('cupom excluído: a devolução não faz nada e não lança', async () => {
    await servico.reservar(ANA, reserva({}), AGORA);
    await cupons.excluir(ANA, cupomId);

    await expect(servico.devolver(ANA, cupomId, 'p1')).resolves.toBeUndefined();
  });

  it('RNF14: reserva e devolução com o tenantId de outra loja não acham nem mudam cupom nem uso', async () => {
    await servico.reservar(ANA, reserva({}), AGORA);

    expect(
      await servico.reservar(BETO, reserva({ pedidoId: 'p2' }), AGORA),
    ).toEqual({ tipo: 'invalido', mensagem: 'Cupom não encontrado.' });
    await servico.devolver(BETO, cupomId, 'p1');

    expect(await usosRealizados()).toBe(1);
    expect(usos.usos).toHaveLength(1);
  });
});
