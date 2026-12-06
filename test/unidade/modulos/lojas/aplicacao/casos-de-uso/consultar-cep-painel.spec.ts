import { ConsultarCepPainel } from '../../../../../../src/modulos/lojas/aplicacao/casos-de-uso/consultar-cep-painel.caso-de-uso';
import { ConsultaCepMemoria } from '../../../../../apoio/consulta-cep.memoria';

const SANTOS = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

describe('ConsultarCepPainel (item 12 da rc.3)', () => {
  let ceps: ConsultaCepMemoria;
  let consulta: ConsultarCepPainel;

  beforeEach(() => {
    ceps = new ConsultaCepMemoria();
    consulta = new ConsultarCepPainel(ceps);
  });

  it('CEP com bairro: encontrado com o endereço', async () => {
    ceps.cadastrar(SANTOS);

    expect(await consulta.consultar(SANTOS.cep)).toEqual({
      situacao: 'encontrado',
      endereco: SANTOS,
    });
  });

  it('CEP sem bairro: encontrado com bairro null, mantendo o logradouro', async () => {
    ceps.responder('11900000', {
      situacao: 'sem_bairro',
      endereco: {
        cep: '11900000',
        logradouro: null,
        cidade: 'Santos',
        uf: 'SP',
      },
    });

    expect(await consulta.consultar('11900000')).toEqual({
      situacao: 'encontrado',
      endereco: {
        cep: '11900000',
        logradouro: null,
        bairro: null,
        cidade: 'Santos',
        uf: 'SP',
      },
    });
  });

  it('CEP desconhecido: nao_encontrado', async () => {
    expect(await consulta.consultar('99999999')).toEqual({
      situacao: 'nao_encontrado',
    });
  });

  it('serviço fora do ar: indisponivel, nunca erro', async () => {
    ceps.responder('11010000', { situacao: 'indisponivel' });

    expect(await consulta.consultar('11010000')).toEqual({
      situacao: 'indisponivel',
    });
  });
});
