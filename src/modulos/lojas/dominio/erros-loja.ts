import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';

export const slugIndisponivel = fabricaErroDeCampo(
  'SLUG_INDISPONIVEL',
  'Este endereço já está em uso por outra loja. Escolha outro.',
  'slug',
  'Este endereço já está em uso.',
);
