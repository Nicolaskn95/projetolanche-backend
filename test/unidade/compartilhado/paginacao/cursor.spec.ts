import { ErroAplicacao } from '../../../../src/compartilhado/erros/erro-aplicacao';
import {
  lerCursor,
  montarCursor,
  paginar,
} from '../../../../src/compartilhado/paginacao/cursor';

const POSICAO = {
  data: new Date('2026-11-20T22:00:00.123Z'),
  id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
};

function erroDoCursor(cursor: string): ErroAplicacao {
  try {
    lerCursor(cursor);
  } catch (erro) {
    return erro as ErroAplicacao;
  }
  throw new Error('o cursor deveria ser recusado');
}

describe('cursor de paginação (data + _id, base64url)', () => {
  it('lê de volta a posição que montou, com o milissegundo', () => {
    expect(lerCursor(montarCursor(POSICAO))).toEqual(POSICAO);
  });

  it('usa só os caracteres do contrato (base64url, até 200)', () => {
    expect(montarCursor(POSICAO)).toMatch(/^[A-Za-z0-9_-]{1,200}$/);
  });

  it.each([
    ['texto qualquer', 'abc'],
    [
      'base64url de texto sem a barra',
      Buffer.from('semseparador').toString('base64url'),
    ],
    ['data inválida', Buffer.from(`ontem|${POSICAO.id}`).toString('base64url')],
    [
      'id que não é ObjectId',
      Buffer.from(`${POSICAO.data.toISOString()}|123`).toString('base64url'),
    ],
    [
      'data fora do formato ISO',
      Buffer.from(`2026-11-20|${POSICAO.id}`).toString('base64url'),
    ],
    [
      'sobra depois do id',
      Buffer.from(`${POSICAO.data.toISOString()}|${POSICAO.id}|x`).toString(
        'base64url',
      ),
    ],
  ])('cursor ilegível (%s) é VALIDACAO no campo cursor', (_caso, cursor) => {
    const erro = erroDoCursor(cursor);
    expect(erro.codigo).toBe('VALIDACAO');
    expect(erro.detalhes).toEqual([
      { campo: 'cursor', mensagem: 'Página inválida.' },
    ]);
  });
});

describe('paginar', () => {
  const item = (n: number) => ({
    n,
    data: new Date(Date.UTC(2026, 10, 20, 12, 0, 0, n)),
    id: n.toString(16).padStart(24, '0'),
  });
  const lidos = [1, 2, 3, 4].map(item);

  it('lidos além do tamanho: devolve só o tamanho e o cursor do último devolvido', () => {
    const pagina = paginar(lidos, 3, (i) => i);
    expect(pagina.itens.map((i) => i.n)).toEqual([1, 2, 3]);
    expect(lerCursor(pagina.proximoCursor ?? '')).toEqual({
      data: lidos[2].data,
      id: lidos[2].id,
    });
  });

  it.each([3, 2])(
    'com %i lidos para o tamanho 3: última página, sem cursor',
    (quantos) => {
      const pagina = paginar(lidos.slice(0, quantos), 3, (i) => i);
      expect(pagina.itens).toHaveLength(quantos);
      expect(pagina.proximoCursor).toBeNull();
    },
  );

  it('sem lidos: página vazia e sem cursor', () => {
    expect(paginar([], 3, (i: (typeof lidos)[0]) => i)).toEqual({
      itens: [],
      proximoCursor: null,
    });
  });
});
