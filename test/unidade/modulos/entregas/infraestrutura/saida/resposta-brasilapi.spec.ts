import { converterRespostaBrasilApi } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-brasilapi';

const CEP = '01001000';

const encontrado = {
  cep: '01001000',
  state: 'SP',
  city: 'São Paulo',
  neighborhood: 'Sé',
  street: 'Praça da Sé',
  service: 'open-cep',
};

function respondeu(corpo: unknown, status = 200) {
  return converterRespostaBrasilApi(CEP, {
    status,
    texto: JSON.stringify(corpo),
  });
}

describe('converterRespostaBrasilApi (RNF16; seção 9.4)', () => {
  it('CEP encontrado: rua, bairro, cidade e UF, com o CEP consultado', () => {
    expect(respondeu(encontrado)).toEqual({
      situacao: 'com_bairro',
      endereco: {
        cep: CEP,
        logradouro: 'Praça da Sé',
        bairro: 'Sé',
        cidade: 'São Paulo',
        uf: 'SP',
      },
    });
  });

  it.each([undefined, null, '', '  '])(
    'rua %p vira logradouro null',
    (street) => {
      expect(respondeu({ ...encontrado, street })).toEqual({
        situacao: 'com_bairro',
        endereco: {
          cep: CEP,
          logradouro: null,
          bairro: 'Sé',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      });
    },
  );

  it.each([undefined, null, '', '  '])(
    'bairro %p: sem_bairro, o cliente escolhe na lista (RF16)',
    (neighborhood) => {
      expect(respondeu({ ...encontrado, neighborhood })).toEqual({
        situacao: 'sem_bairro',
        endereco: {
          cep: CEP,
          logradouro: 'Praça da Sé',
          cidade: 'São Paulo',
          uf: 'SP',
        },
      });
    },
  );

  it('404 (service_error, mesmo com CEP válido) é indisponível, não "não encontrado"', () => {
    expect(
      respondeu({ name: 'CepPromiseError', type: 'service_error' }, 404),
    ).toEqual({ situacao: 'indisponivel' });
  });

  it.each([400, 404, 429, 500, 503])('status %i é indisponível', (status) => {
    expect(respondeu(encontrado, status)).toEqual({
      situacao: 'indisponivel',
    });
  });

  it.each([
    ['sem cidade', { ...encontrado, city: '' }],
    ['UF fora da lista', { ...encontrado, state: 'XX' }],
    ['sem UF', { ...encontrado, state: undefined }],
    ['não é objeto', 'texto'],
  ])('corpo fora do formato (%s) é indisponível', (_caso, corpo) => {
    expect(respondeu(corpo)).toEqual({ situacao: 'indisponivel' });
  });

  it('texto que não é JSON é indisponível', () => {
    expect(
      converterRespostaBrasilApi(CEP, { status: 200, texto: '<html>' }),
    ).toEqual({ situacao: 'indisponivel' });
  });
});
