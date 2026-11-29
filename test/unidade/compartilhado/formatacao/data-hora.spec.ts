import { dataEHoraEmSaoPaulo } from '../../../../src/compartilhado/formatacao/data-hora';

describe('dataEHoraEmSaoPaulo (seção 11.37)', () => {
  it('DD/MM/AAAA às HH:mm no fuso de São Paulo', () => {
    expect(dataEHoraEmSaoPaulo(new Date('2026-12-10T18:30:00.000Z'))).toBe(
      '10/12/2026 às 15:30',
    );
  });

  it('meia-noite como 00:00, e o dia de São Paulo quando em UTC já é o seguinte', () => {
    expect(dataEHoraEmSaoPaulo(new Date('2026-12-11T03:00:00.000Z'))).toBe(
      '11/12/2026 às 00:00',
    );
    expect(dataEHoraEmSaoPaulo(new Date('2026-12-11T01:05:00.000Z'))).toBe(
      '10/12/2026 às 22:05',
    );
  });
});
