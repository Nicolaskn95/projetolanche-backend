import type { ConfiguracaoPixPlataforma } from '../../../../../src/contratos';
import {
  pixDisponivel,
  pixExigeCpf,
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

const LIGADO = { ativo: true, provedor: 'mercado_pago' } as const;
const DESLIGADO = { ativo: false, provedor: 'mercado_pago' } as const;
/** `PROVEDORES_PIX` tem um valor só; o segundo vale só neste teste (B54). */
const OUTRO_PROVEDOR = {
  ativo: true,
  provedor: 'outro_provedor',
} as unknown as ConfiguracaoPixPlataforma;

describe('situação da conexão com o provedor PIX (seção 11.15)', () => {
  it.each([
    ['sem conexão', null, 'desconectado'],
    ['conexão sem recusa', conexao(), 'conectado'],
    [
      'credenciais recusadas',
      conexao({ credenciaisRecusadasEm: new Date('2026-11-22T00:00:00.000Z') }),
      'reconectar',
    ],
  ] as const)('%s', (_caso, dado, situacao) => {
    expect(situacaoConexaoPix(dado)).toBe(situacao);
  });
});

describe('pixDisponivel (seção 11.40: PIX ligado, loja conectada, mesmo provedor)', () => {
  const recusada = conexao({
    credenciaisRecusadasEm: new Date('2026-11-22T00:00:00.000Z'),
  });
  it.each([
    ['ligado, loja conectada, mesmo provedor', LIGADO, conexao(), true],
    ['desligado, loja conectada', DESLIGADO, conexao(), false],
    ['ligado, loja desconectada', LIGADO, null, false],
    ['ligado, loja a reconectar', LIGADO, recusada, false],
    ['desligado, loja desconectada', DESLIGADO, null, false],
    ['desligado, loja a reconectar', DESLIGADO, recusada, false],
    [
      'ligado, loja conectada a outro provedor',
      OUTRO_PROVEDOR,
      conexao(),
      false,
    ],
    [
      'ligado em outro provedor, loja conectada a ele',
      OUTRO_PROVEDOR,
      conexao({ provedor: 'outro_provedor' as never }),
      true,
    ],
  ] as const)('%s', (_caso, configuracao, dado, esperado) => {
    expect(pixDisponivel(dado, configuracao)).toBe(esperado);
  });
});

describe('pixExigeCpf (R5-5: PIX disponível e provedor que exige o CPF)', () => {
  const recusada = conexao({
    credenciaisRecusadasEm: new Date('2026-11-22T00:00:00.000Z'),
  });
  it.each([
    ['disponível, provedor exige', LIGADO, conexao(), true, true],
    ['disponível, provedor não exige', LIGADO, conexao(), false, false],
    ['desligado, provedor exige', DESLIGADO, conexao(), true, false],
    ['desligado, provedor não exige', DESLIGADO, conexao(), false, false],
    ['loja desconectada, provedor exige', LIGADO, null, true, false],
    ['loja a reconectar, provedor exige', LIGADO, recusada, true, false],
    [
      'loja em outro provedor, provedor exige',
      OUTRO_PROVEDOR,
      conexao(),
      true,
      false,
    ],
  ] as const)('%s', (_caso, configuracao, dado, exige, esperado) => {
    expect(pixExigeCpf(dado, { ...configuracao, exigeCpfPagador: exige })).toBe(
      esperado,
    );
  });
});
