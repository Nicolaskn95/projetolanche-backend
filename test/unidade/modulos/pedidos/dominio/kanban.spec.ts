import { filtroKanban } from '../../../../../src/modulos/pedidos/dominio/kanban';

describe('filtroKanban (seção 5.1, E2-3)', () => {
  it('os status em andamento das colunas e os concluídos desde 00:00 de hoje em São Paulo', () => {
    expect(filtroKanban(new Date('2026-11-20T22:05:00.000Z'))).toEqual({
      emAndamento: [
        'novo',
        'confirmado',
        'em_preparo',
        'saiu_para_entrega',
        'pronto_para_retirada',
      ],
      concluidosDesde: new Date('2026-11-20T03:00:00.000Z'),
    });
  });

  it('às 23:59 de São Paulo (02:59 UTC do dia seguinte) o dia ainda é o de São Paulo', () => {
    expect(
      filtroKanban(new Date('2026-11-21T02:59:00.000Z')).concluidosDesde,
    ).toEqual(new Date('2026-11-20T03:00:00.000Z'));
  });
});
