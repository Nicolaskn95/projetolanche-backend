import {
  pixDisponivel,
  situacaoConexaoPix,
  type ConexaoPix,
} from '../../../../../src/modulos/lojas/dominio/conexao-pix';

const conexao = (campos: Partial<ConexaoPix> = {}): ConexaoPix => ({
  provedor: 'mercado_pago',
  idConta: '123',
  tokenAcessoCifrado: 'v1.a.b.c',
  tokenRenovacaoCifrado: 'v1.d.e.f',
  expiraEm: new Date('2027-05-20T00:00:00.000Z'),
  conectadoEm: new Date('2026-11-21T00:00:00.000Z'),
  credenciaisRecusadasEm: null,
  ...campos,
});

describe('situação da conexão com o provedor PIX (seção 11.15)', () => {
  it.each([
    ['sem conexão', null, 'desconectado', false],
    ['conexão sem recusa', conexao(), 'conectado', true],
    [
      'credenciais recusadas',
      conexao({ credenciaisRecusadasEm: new Date('2026-11-22T00:00:00.000Z') }),
      'reconectar',
      false,
    ],
  ] as const)('%s', (_caso, dado, situacao, disponivel) => {
    expect(situacaoConexaoPix(dado)).toBe(situacao);
    expect(pixDisponivel(dado)).toBe(disponivel);
  });
});
