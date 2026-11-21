import { consultaCepSchema } from '../../../../../src/contratos';
import {
  ESCOLHER_BAIRRO,
  situacaoDoEndereco,
} from '../../../../../src/modulos/entregas/dominio/consulta-cep';

const ENDERECO = {
  cep: '11010000',
  logradouro: 'Rua XV de Novembro',
  bairro: 'Centro',
  cidade: 'Santos',
  uf: 'SP',
} as const;

const ZONA = {
  id: 'a'.repeat(24),
  cidade: 'Santos',
  bairro: 'Centro',
  taxa: 0,
};

describe('situação da consulta de CEP (ARQUITETURA.md, seção 11.9, item 5)', () => {
  it('bairro com zona: atendido, com o endereço e a zona (taxa cadastrada, RF11)', () => {
    const situacao = situacaoDoEndereco(ENDERECO, ZONA);

    expect(situacao).toEqual({
      situacao: 'atendido',
      endereco: ENDERECO,
      zona: ZONA,
    });
    expect(consultaCepSchema.parse(situacao)).toEqual(situacao);
  });

  it('bairro sem zona: nao_atendido, sem endereço nem taxa (RF20)', () => {
    expect(situacaoDoEndereco(ENDERECO, null)).toEqual({
      situacao: 'nao_atendido',
    });
  });

  it('sem bairro: escolher_bairro (RF16)', () => {
    expect(consultaCepSchema.parse(ESCOLHER_BAIRRO)).toEqual({
      situacao: 'escolher_bairro',
    });
  });
});
