import { vencidoParaVarredura } from '../../../../../src/modulos/pagamentos/dominio/varredura';

describe('vencidoParaVarredura (seção 11.18)', () => {
  it('é 1 minuto antes do instante: só o vencido há mais que isso é da varredura', () => {
    expect(vencidoParaVarredura(new Date('2026-11-21T22:20:00.000Z'))).toEqual(
      new Date('2026-11-21T22:19:00.000Z'),
    );
  });
});
