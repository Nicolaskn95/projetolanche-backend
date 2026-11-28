import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import type { StatusPedido } from '../../../../../src/contratos';
import {
  descontoDoCupom,
  usoADevolver,
} from '../../../../../src/modulos/pedidos/dominio/cupom-do-pedido';

const VALIDO = {
  tipo: 'valido',
  cupomId: 'c1',
  codigo: 'BEMVINDO',
  desconto: 400,
  umUsoPorCliente: false,
} as const;

function erroDe(acao: () => unknown): ErroAplicacao {
  try {
    acao();
  } catch (erro) {
    expect(erro).toBeInstanceOf(ErroAplicacao);
    return erro as ErroAplicacao;
  }
  throw new Error('nenhum erro lançado');
}

describe('descontoDoCupom, passo 6a (seções 5.6 e 11.29)', () => {
  it('cupom válido com o desconto esperado: o desconto e a cópia do cupom', () => {
    expect(descontoDoCupom(VALIDO, 400)).toEqual({
      desconto: 400,
      cupom: { cupomId: 'c1', codigo: 'BEMVINDO' },
    });
  });

  it('cupom que não vale: CUPOM_INVALIDO com o motivo no campo cupom.codigo', () => {
    const erro = erroDe(() =>
      descontoDoCupom(
        { tipo: 'invalido', mensagem: 'Este cupom esgotou.' },
        400,
      ),
    );
    expect(erro.codigo).toBe('CUPOM_INVALIDO');
    expect(erro.message).toBe('Este cupom esgotou.');
    expect(erro.detalhes).toEqual([
      { campo: 'cupom.codigo', mensagem: 'Este cupom esgotou.' },
    ]);
  });

  it('desconto diferente do esperado: CUPOM_INVALIDO com o que mudou, no campo cupom.descontoEsperado', () => {
    const erro = erroDe(() => descontoDoCupom(VALIDO, 500));
    const mensagem =
      'O desconto do cupom BEMVINDO mudou de R$ 5,00 para R$ 4,00.';
    expect(erro.codigo).toBe('CUPOM_INVALIDO');
    expect(erro.message).toBe(mensagem);
    expect(erro.detalhes).toEqual([
      { campo: 'cupom.descontoEsperado', mensagem },
    ]);
  });
});

describe('usoADevolver (seção 5.5)', () => {
  const cupom = { cupomId: 'c1', codigo: 'BEMVINDO' };

  it.each<[StatusPedido, boolean]>([
    ['recusado', true],
    ['cancelado', true],
    ['concluido', false],
    ['novo', false],
    ['confirmado', false],
    ['em_preparo', false],
  ])('pedido com cupom indo a %s devolve? %s', (destino, devolve) => {
    expect(usoADevolver({ cupom }, destino)).toEqual(devolve ? cupom : null);
  });

  it('pedido sem cupom não devolve nada', () => {
    expect(usoADevolver({ cupom: null }, 'cancelado')).toBeNull();
  });
});
