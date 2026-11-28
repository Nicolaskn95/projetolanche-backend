import { paraCliente } from '../../../../../../src/modulos/clientes/infraestrutura/saida/para-cliente';

const ULTIMO = new Date('2026-11-20T22:00:00.000Z');
const DOCUMENTO = {
  _id: { toHexString: () => 'aaaaaaaaaaaaaaaaaaaaaaaa' },
  nome: 'Carla',
  whatsapp: '13999990000',
  totalPedidos: 2,
  ultimoPedidoEm: ULTIMO,
};

describe('paraCliente (documento da coleção clientes para o domínio)', () => {
  it('converte o documento completo, com o _id em texto', () => {
    expect(paraCliente(DOCUMENTO)).toEqual({
      id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      nome: 'Carla',
      whatsapp: '13999990000',
      totalPedidos: 2,
      ultimoPedidoEm: ULTIMO,
    });
  });

  it.each([['nome'], ['whatsapp'], ['ultimoPedidoEm']])(
    'cliente anonimizado, sem %s: null',
    (campo) => {
      expect(paraCliente({ ...DOCUMENTO, [campo]: null })).toBeNull();
    },
  );
});
