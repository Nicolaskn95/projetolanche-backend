import type { INestApplication } from '@nestjs/common';
import type { Socket } from 'socket.io-client';
import type { App } from 'supertest/types';

import { tokenSuperAdmin } from '../../../apoio/painel-http-teste';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';
import {
  conectado,
  conectar,
  escutar,
  recusado,
  recusadoCom,
  tokenLojista,
} from '../../../apoio/tempo-real-teste';

const LOJA = '65a1b2c3d4e5f60718293a4b';
const agoraSegundos = () => Math.floor(Date.now() / 1000);

describe('Canal /painel do tempo real (aplicação inteira)', () => {
  let app: INestApplication<App>;
  let base: string;
  const abertos: Socket[] = [];

  const abrir = (...argumentos: Parameters<typeof conectar>) => {
    const socket = conectar(...argumentos);
    abertos.push(socket);
    return socket;
  };

  beforeAll(async () => {
    app = await subirAplicacao();
    base = await escutar(app);
  });

  afterEach(() => {
    abertos.splice(0).forEach((socket) => socket.close());
  });

  afterAll(async () => {
    await app.close();
  });

  it('RF09: o lojista com token válido conecta em CAMINHO_TEMPO_REAL', async () => {
    const socket = await conectado(
      abrir(base, '/painel', {
        tokenAcesso: tokenLojista(LOJA, { iat: agoraSegundos() }),
      }),
    );

    expect(socket.connected).toBe(true);
  });

  it('RNF08: sem auth, VALIDACAO no formato respostaErroSchema, com o campo', async () => {
    const corpo = await recusadoCom(abrir(base, '/painel'), 'VALIDACAO');

    expect(corpo.detalhes.map((d) => d.campo)).toEqual(['tokenAcesso']);
  });

  it.each([
    ['inválido', () => 'nao-e-um-jwt'],
    ['expirado', () => tokenLojista(LOJA, { iat: agoraSegundos() - 901 })],
  ])('RNF08: token %s, NAO_AUTENTICADO', async (_caso, token) => {
    await recusadoCom(
      abrir(base, '/painel', { tokenAcesso: token() }),
      'NAO_AUTENTICADO',
    );
  });

  it('RNF08: token de Super Admin, ACESSO_NEGADO', async () => {
    await recusadoCom(
      abrir(base, '/painel', { tokenAcesso: tokenSuperAdmin() }),
      'ACESSO_NEGADO',
    );
  });

  it('RNF08: o servidor encerra a conexão no exp do token', async () => {
    const iat = agoraSegundos();
    const socket = await conectado(
      abrir(base, '/painel', {
        tokenAcesso: tokenLojista(LOJA, { iat, validadeSegundos: 2 }),
      }),
    );

    const motivo = await new Promise<string>((resolver) =>
      socket.once('disconnect', resolver),
    );

    expect(motivo).toBe('io server disconnect');
    expect(Date.now()).toBeGreaterThanOrEqual((iat + 2) * 1000);
    expect(Date.now()).toBeLessThan((iat + 3) * 1000);
  });

  it('RNF08: recusa a origem diferente de URL_FRONTEND', async () => {
    const { message } = await recusado(
      abrir(
        base,
        '/painel',
        { tokenAcesso: tokenLojista(LOJA, { iat: agoraSegundos() }) },
        { origem: 'http://outro.exemplo' },
      ),
    );

    expect(message).not.toBe('');
  });

  it('não atende no caminho padrão do Socket.io', async () => {
    await expect(
      conectado(
        abrir(
          base,
          '/painel',
          { tokenAcesso: tokenLojista(LOJA, { iat: agoraSegundos() }) },
          { caminho: '/socket.io' },
        ),
      ),
    ).rejects.toThrow();
  });
});
