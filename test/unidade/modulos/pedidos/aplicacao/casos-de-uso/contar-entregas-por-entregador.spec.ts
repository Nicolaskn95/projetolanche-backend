import { contagemEntregasPeriodoSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { GerirEntregadores } from '../../../../../../src/modulos/entregadores/aplicacao/casos-de-uso/gerir-entregadores.caso-de-uso';
import { ContarEntregasPorEntregador } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/contar-entregas-por-entregador.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RepositorioEntregadoresMemoria } from '../../../../../apoio/repositorio-entregadores.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const DADOS = { nome: 'Zé', whatsapp: '11955554444' };

describe('ContarEntregasPorEntregador (RF28, E4-4 a, E4-5 a)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let entregadores: GerirEntregadores;
  let caso: ContarEntregasPorEntregador;

  const entrega = (
    tenantId: typeof ANA,
    entregadorId: string,
    campos: Partial<Pedido> = {},
  ) =>
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        status: 'concluido',
        concluidoEm: new Date('2026-11-20T15:00:00.000Z'),
        entregador: { entregadorId, nome: 'cópia', whatsapp: '11900000000' },
        ...campos,
      }),
      tenantId,
    });

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    entregadores = new GerirEntregadores(new RepositorioEntregadoresMemoria());
    caso = new ContarEntregasPorEntregador(pedidos, entregadores);
  });

  it('conta só concluídos com entregador no período, em São Paulo, e devolve no formato do contrato', async () => {
    const ze = await entregadores.criar(ANA, DADOS);
    const lu = await entregadores.criar(ANA, { ...DADOS, nome: 'Lu' });
    await entregadores.alterarAtivo(ANA, lu.id, false);
    entrega(ANA, ze.id);
    entrega(ANA, ze.id, {
      concluidoEm: new Date('2026-11-20T03:00:00.000Z'),
    });
    entrega(ANA, ze.id, {
      concluidoEm: new Date('2026-11-20T02:59:59.999Z'),
    });
    entrega(ANA, ze.id, {
      concluidoEm: new Date('2026-11-21T03:00:00.000Z'),
    });
    entrega(ANA, ze.id, { status: 'saiu_para_entrega', concluidoEm: null });
    entrega(ANA, ze.id, { status: 'cancelado', concluidoEm: null });
    entrega(ANA, ze.id, { entregador: null });

    const resposta = await caso.executar(ANA, {
      dataInicio: '2026-11-20',
      dataFim: '2026-11-20',
    });

    expect(contagemEntregasPeriodoSchema.parse(resposta)).toEqual(resposta);
    expect(resposta.entregadores).toEqual([
      { entregadorId: ze.id, nome: 'Zé', ativo: true, entregasConcluidas: 2 },
      { entregadorId: lu.id, nome: 'Lu', ativo: false, entregasConcluidas: 0 },
    ]);
  });

  it('RNF14: pedido e entregador de outra loja não entram nem aparecem', async () => {
    const ze = await entregadores.criar(ANA, DADOS);
    const deBeto = await entregadores.criar(BETO, DADOS);
    entrega(BETO, deBeto.id);
    entrega(BETO, ze.id);

    const resposta = await caso.executar(ANA, {
      dataInicio: '2026-11-20',
      dataFim: '2026-11-20',
    });

    expect(resposta.entregadores).toEqual([
      { entregadorId: ze.id, nome: 'Zé', ativo: true, entregasConcluidas: 0 },
    ]);
  });
});
