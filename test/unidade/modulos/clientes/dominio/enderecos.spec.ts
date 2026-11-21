import type { EnderecoEntrega } from '../../../../../src/contratos';
import { incluirEndereco } from '../../../../../src/modulos/clientes/dominio/enderecos';

const casa: EnderecoEntrega = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: null,
  pontoReferencia: null,
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};

describe('incluirEndereco: endereços do cliente sem repetir (RF16)', () => {
  it('acrescenta o endereço novo no fim, mantendo a ordem em que foram salvos', () => {
    const trabalho = { ...casa, cep: '04538133', numero: '50' };
    const apto = { ...casa, complemento: 'Apto 12' };
    expect(incluirEndereco([], casa)).toEqual([casa]);
    expect(incluirEndereco([casa, trabalho], apto)).toEqual([
      casa,
      trabalho,
      apto,
    ]);
  });

  it('não repete o mesmo CEP, número e complemento, e mantém o já salvo no lugar', () => {
    const trabalho = { ...casa, cep: '04538133' };
    const mesmoLugar = {
      ...casa,
      pontoReferencia: 'Portão azul',
      logradouro: 'Av. Paulista',
    };
    expect(incluirEndereco([casa, trabalho], mesmoLugar)).toEqual([
      casa,
      trabalho,
    ]);
  });

  it.each([
    ['CEP', { cep: '01310200' }],
    ['número', { numero: '1001' }],
    ['complemento', { complemento: 'Fundos' }],
  ])('outro %s é outro endereço', (_campo, diferenca) => {
    const outro = { ...casa, ...diferenca };
    expect(incluirEndereco([casa], outro)).toEqual([casa, outro]);
  });

  it('complemento vazio e complemento preenchido são endereços diferentes', () => {
    const comComplemento = { ...casa, complemento: 'Apto 12' };
    expect(incluirEndereco([comComplemento], casa)).toEqual([
      comComplemento,
      casa,
    ]);
  });
});
