import { Logger } from '@nestjs/common';
import { z } from 'zod';

import { respostaErroSchema } from '../../../../src/contratos';
import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';
import {
  erroDeConexao,
  protegerCanal,
  type CanalProtegido,
  type ConexaoAceita,
  type SocketDoCanal,
} from '../../../../src/compartilhado/tempo-real/conexao-canal';
import { RegistroFalso } from '../../../apoio/registro.falso';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

const AGORA = new Date('2026-11-20T22:00:00.000Z');

/** O namespace guarda o middleware, que o teste chama como o Socket.io no handshake. */
class CanalFalso implements CanalProtegido {
  middleware?: Parameters<CanalProtegido['use']>[0];

  use(middleware: Parameters<CanalProtegido['use']>[0]): void {
    this.middleware = middleware;
  }

  /** Faz o handshake de `socket` e devolve o que o middleware passou ao `next`. */
  conectar(socket: SocketFalso): Promise<Error | undefined> {
    return new Promise((resolver) => this.middleware?.(socket, resolver));
  }
}

class SocketFalso implements SocketDoCanal {
  readonly salas: string[] = [];
  desconectado = false;
  private aoDesconectar: () => void = () => undefined;

  constructor(readonly handshake: { readonly auth: unknown }) {}

  join(salas: string[]): void {
    this.salas.push(...salas);
  }

  disconnect(fechar: boolean): void {
    this.desconectado = fechar;
    this.aoDesconectar();
  }

  once(_evento: 'disconnect', ouvinte: () => void): void {
    this.aoDesconectar = ouvinte;
  }
}

const esquema = z.object({ nome: z.string().min(1) });

function canalCom(
  autenticar: (auth: {
    nome: string;
  }) => Promise<ConexaoAceita> | ConexaoAceita,
): CanalFalso {
  const canal = new CanalFalso();
  protegerCanal(canal, esquema, autenticar, new RelogioFixo(AGORA));
  return canal;
}

describe('protegerCanal (ARQUITETURA.md, seção 11.12)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('aceita a conexão e a põe nas salas escolhidas pelo servidor a partir da autenticação', async () => {
    const vistos: string[] = [];
    const canal = canalCom(({ nome }) => {
      vistos.push(nome);
      return { salas: [`sala-${nome}`, `outra-${nome}`], expiraEm: null };
    });
    const socket = new SocketFalso({ auth: { nome: 'ana' } });

    expect(await canal.conectar(socket)).toBeUndefined();
    expect(vistos).toEqual(['ana']);
    expect(socket.salas).toEqual(['sala-ana', 'outra-ana']);
  });

  it('auth fora do esquema: recusa com VALIDACAO, sem autenticar', async () => {
    const vistos: string[] = [];
    const canal = canalCom(({ nome }) => {
      vistos.push(nome);
      return { salas: ['s'], expiraEm: null };
    });
    const socket = new SocketFalso({ auth: {} });

    const erro = await canal.conectar(socket);

    expect(erro?.message).toBe('VALIDACAO');
    expect(vistos).toEqual([]);
    expect(socket.salas).toEqual([]);
  });

  it('autenticação recusada: o erro dela, no formato da seção 6', async () => {
    const canal = canalCom(() =>
      Promise.reject(
        new ErroAplicacao('PEDIDO_NAO_ENCONTRADO', 'Pedido não encontrado.'),
      ),
    );

    const erro = await canal.conectar(new SocketFalso({ auth: { nome: 'a' } }));

    expect(erro?.message).toBe('PEDIDO_NAO_ENCONTRADO');
  });

  it('RNF08: encerra a conexão no instante de expiraEm, nem antes nem depois', async () => {
    const canal = canalCom(() => ({
      salas: ['s'],
      expiraEm: new Date(AGORA.getTime() + 5000),
    }));
    const socket = new SocketFalso({ auth: { nome: 'a' } });
    await canal.conectar(socket);

    jest.advanceTimersByTime(4999);
    expect(socket.desconectado).toBe(false);
    jest.advanceTimersByTime(1);
    expect(socket.desconectado).toBe(true);
  });

  it('sem expiraEm a conexão não tem prazo', async () => {
    const canal = canalCom(() => ({ salas: ['s'], expiraEm: null }));
    const socket = new SocketFalso({ auth: { nome: 'a' } });
    await canal.conectar(socket);

    jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(socket.desconectado).toBe(false);
  });

  it('a conexão que cai antes do prazo não deixa temporizador pendente', async () => {
    const canal = canalCom(() => ({
      salas: ['s'],
      expiraEm: new Date(AGORA.getTime() + 5000),
    }));
    const socket = new SocketFalso({ auth: { nome: 'a' } });
    await canal.conectar(socket);

    socket.disconnect(false);

    expect(jest.getTimerCount()).toBe(0);
  });
});

describe('erroDeConexao', () => {
  let registro: RegistroFalso;

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('message é o código e data é o corpo de respostaErroSchema', () => {
    const erro = erroDeConexao(
      new ErroAplicacao('LOJA_NAO_ENCONTRADA', 'Loja não encontrada.'),
    );

    expect(erro.message).toBe('LOJA_NAO_ENCONTRADA');
    expect(respostaErroSchema.parse(erro.data)).toEqual({
      codigo: 'LOJA_NAO_ENCONTRADA',
      mensagem: 'Loja não encontrada.',
      detalhes: [],
    });
    expect(registro.erros).toEqual([]);
  });

  it('VALIDACAO traz um detalhe por campo do auth', () => {
    const resultado = esquema.safeParse({ nome: '' });
    if (resultado.success) throw new Error('Era esperado um erro.');

    const { detalhes } = erroDeConexao(resultado.error).data;
    expect(detalhes.map((detalhe) => detalhe.campo)).toEqual(['nome']);
  });

  it('erro desconhecido vira ERRO_INTERNO, e o detalhe técnico vai só para o log', () => {
    const erro = erroDeConexao(new Error('banco caiu'));

    expect(erro.message).toBe('ERRO_INTERNO');
    expect(JSON.stringify(erro.data)).not.toContain('banco caiu');
    expect(registro.erros).toEqual([expect.stringContaining('banco caiu')]);
  });
});
