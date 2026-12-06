import { EncerradorConexoesSessaoTempoReal } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/encerrador-conexoes-sessao.tempo-real';
import { EmissorTempoRealMemoria } from '../../../../../apoio/emissor-tempo-real.memoria';

describe('EncerradorConexoesSessaoTempoReal (RF39)', () => {
  it('derruba, no canal /painel, a sala de cada sessão encerrada', () => {
    const emissor = new EmissorTempoRealMemoria();

    new EncerradorConexoesSessaoTempoReal(emissor).encerrar(['aa', 'bb']);

    expect(emissor.desconectadas).toEqual([
      { namespace: '/painel', sala: 'sessao:aa' },
      { namespace: '/painel', sala: 'sessao:bb' },
    ]);
  });

  it('sem sessão encerrada, não faz nada', () => {
    const emissor = new EmissorTempoRealMemoria();

    new EncerradorConexoesSessaoTempoReal(emissor).encerrar([]);

    expect(emissor.desconectadas).toEqual([]);
  });
});
