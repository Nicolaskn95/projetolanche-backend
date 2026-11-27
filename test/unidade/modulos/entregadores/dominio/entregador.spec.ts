import {
  paraDespacho,
  type Entregador,
} from '../../../../../src/modulos/entregadores/dominio/entregador';

const JOAO: Entregador = {
  id: 'a1',
  nome: 'João',
  whatsapp: '11987654321',
  ativo: true,
};

describe('paraDespacho (entregador atribuível a um pedido, RF28)', () => {
  it('entregador ativo: devolve só id, nome e whatsapp', () => {
    expect(paraDespacho(JOAO)).toStrictEqual({
      id: 'a1',
      nome: 'João',
      whatsapp: '11987654321',
    });
  });

  it('entregador desativado: inativo', () => {
    expect(paraDespacho({ ...JOAO, ativo: false })).toBe('inativo');
  });

  it('entregador inexistente: nao_encontrado', () => {
    expect(paraDespacho(null)).toBe('nao_encontrado');
  });
});
