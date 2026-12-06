import { converterRespostaViaCep } from '../../../../../../src/modulos/entregas/infraestrutura/saida/resposta-viacep';

const CEP = '01001000';

/** Resposta do ViaCEP para um CEP encontrado, com os campos que a conversão lê. */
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
  return converterRespostaViaCep(CEP, {
    status,
    texto: JSON.stringify(corpo),
  });
}

describe('converterRespostaViaCep (ARQUITETURA.md, seção 11.9, item 3)', () => {
  it('CEP encontrado: rua, bairro, cidade (localidade) e UF, com o CEP consultado', () => {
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

  it('logradouro vazio (CEP único da cidade) vira null', () => {
    expect(respondeu({ ...encontrado, logradouro: '' })).toEqual({
      situacao: 'com_bairro',
      endereco: expect.objectContaining({
        logradouro: null,
      }) as unknown,
    });
  });

  it('logradouro só com espaços também vira null', () => {
    expect(respondeu({ ...encontrado, logradouro: '  ' })).toEqual({
      situacao: 'com_bairro',
      endereco: expect.objectContaining({
        logradouro: null,
      }) as unknown,
    });
  });

  it.each(['', '   '])(
    'bairro %p: resposta válida sem bairro (o cliente escolhe na lista, RF16)',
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

  it.each([true, 'true'])(
    'erro %p: CEP não encontrado, resposta válida sem endereço',
    (erro) => {
      expect(respondeu({ erro })).toEqual({ situacao: 'nao_encontrado' });
    },
  );

  it.each([false, 'false'])(
    'erro %p não é "não encontrado": vale o endereço',
    (erro) => {
      expect(respondeu({ ...encontrado, erro })).toEqual(
        expect.objectContaining({ situacao: 'com_bairro' }),
      );
    },
  );

  it.each(['XX', 'sp', ''])(
    'UF %p fora de ufSchema: serviço indisponível',
    (uf) => {
      expect(respondeu({ ...encontrado, uf })).toEqual({
        situacao: 'indisponivel',
      });
    },
  );

  it.each(['logradouro', 'bairro', 'localidade', 'uf'])(
    'sem o campo %s: serviço indisponível',
    (campo) => {
      const { [campo as keyof typeof encontrado]: _fora, ...incompleto } =
        encontrado;
      expect(respondeu(incompleto)).toEqual({ situacao: 'indisponivel' });
    },
  );

  it.each([500, 400, 404, 201])(
    'status %p: serviço indisponível, mesmo com corpo de CEP encontrado',
    (status) => {
      expect(respondeu(encontrado, status)).toEqual({
        situacao: 'indisponivel',
      });
    },
  );

  it('corpo que não é JSON: serviço indisponível', () => {
    expect(
      converterRespostaViaCep(CEP, { status: 200, texto: '<html>' }),
    ).toEqual({ situacao: 'indisponivel' });
  });

  it.each([null, 'texto', 42, []])(
    'JSON que não é objeto (%p): serviço indisponível',
    (corpo) => {
      expect(respondeu(corpo)).toEqual({ situacao: 'indisponivel' });
    },
  );
});
