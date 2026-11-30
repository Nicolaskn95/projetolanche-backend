import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ligarServicoDeErros,
  versaoDoPacote,
} from '../../../../src/compartilhado/observabilidade/ligar-registro-erros';
import {
  ligarRegistroErros,
  registrarErro,
} from '../../../../src/compartilhado/observabilidade/registrar-erro';
import { GlitchTipSimulado } from '../../../apoio/glitchtip-simulado';

describe('versaoDoPacote', () => {
  it('lê a versão do package.json da pasta', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'pacote-'));
    writeFileSync(join(pasta, 'package.json'), '{"version":"3.4.5"}');
    expect(versaoDoPacote(pasta)).toBe('3.4.5');
  });

  it('sem arquivo, JSON inválido ou sem versão: undefined', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'pacote-'));
    expect(versaoDoPacote(pasta)).toBeUndefined();
    writeFileSync(join(pasta, 'package.json'), 'não é json');
    expect(versaoDoPacote(pasta)).toBeUndefined();
    writeFileSync(join(pasta, 'package.json'), '{"version":3}');
    expect(versaoDoPacote(pasta)).toBeUndefined();
  });
});

describe('ligarServicoDeErros', () => {
  const servidor = new GlitchTipSimulado();
  beforeAll(() => servidor.iniciar());
  afterAll(() => servidor.parar());
  beforeEach(() => {
    servidor.corpos.length = 0;
    servidor.eventos.length = 0;
  });
  afterEach(() => ligarRegistroErros(null));

  it('com DSN, o erro registrado chega ao GlitchTip com o ambiente e a versão do pacote', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'pacote-'));
    writeFileSync(join(pasta, 'package.json'), '{"version":"1.0.0"}');
    ligarServicoDeErros(
      { ambiente: 'production', registroErrosDsn: servidor.dsn },
      pasta,
    );

    registrarErro({ error: () => undefined }, 'Falha.', new Error('x'));
    await servidor.esperarEventos(1);

    expect(servidor.eventos[0]).toMatchObject({
      environment: 'production',
      release: '1.0.0',
    });
  });

  it('sem DSN, nada é ligado e nenhum evento sai', async () => {
    ligarServicoDeErros({ ambiente: 'test', registroErrosDsn: null }, '.');
    registrarErro({ error: () => undefined }, 'Falha.', new Error('x'));
    await new Promise((ok) => setTimeout(ok, 100));
    expect(servidor.corpos).toHaveLength(0);
  });
});
