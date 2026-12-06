import { converterRespostaOpenCep } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-opencep';

const CEP = '01001000';

const encontrado = {
  cep: '01001-000',
  logradouro: 'Praça da Sé',
  complemento: 'lado ímpar',
  bairro: 'Sé',
  localidade: 'São Paulo',
  uf: 'SP',
  ibge: '3550308',
};

function respondeu(corpo: unknown, status = 200) {
  return converterRespostaOpenCep(CEP, {
    status,
    texto: JSON.stringify(corpo),
  });
}

describe('converterRespostaOpenCep (RNF16; seção 9.4)', () => {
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
    (logradouro) => {
      expect(respondeu({ ...encontrado, logradouro })).toEqual({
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
    (bairro) => {
      expect(respondeu({ ...encontrado, bairro })).toEqual({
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

  it('404 é CEP não encontrado', () => {
    expect(respondeu({ erro: 'CEP não encontrado' }, 404)).toEqual({
      situacao: 'nao_encontrado',
    });
  });

  it.each([400, 429, 500, 503])('status %i é indisponível', (status) => {
    expect(respondeu(encontrado, status)).toEqual({
      situacao: 'indisponivel',
    });
  });

  it.each([
    ['sem localidade', { ...encontrado, localidade: '' }],
    ['UF fora da lista', { ...encontrado, uf: 'XX' }],
    ['sem UF', { ...encontrado, uf: undefined }],
    ['não é objeto', 'texto'],
  ])('corpo fora do formato (%s) é indisponível', (_caso, corpo) => {
    expect(respondeu(corpo)).toEqual({ situacao: 'indisponivel' });
  });

  it('texto que não é JSON é indisponível', () => {
    expect(
      converterRespostaOpenCep(CEP, { status: 200, texto: '<html>' }),
    ).toEqual({ situacao: 'indisponivel' });
  });
});
