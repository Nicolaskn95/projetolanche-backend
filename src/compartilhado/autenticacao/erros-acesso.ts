import { fabricaErro } from '../erros/erro-aplicacao';

/** Token de acesso ausente, malformado, de assinatura inválida ou expirado: o front-end renova. */
export const naoAutenticado = fabricaErro(
  'NAO_AUTENTICADO',
  'Entre de novo para continuar.',
);

/** Token válido com papel diferente do exigido pela rota. */
export const acessoNegado = fabricaErro(
  'ACESSO_NEGADO',
  'Você não tem permissão para fazer isso.',
);

/** Rota de alteração do painel com a loja bloqueada (RF33, E6-3 b): nada é mudado. */
export const painelSomenteLeituraErro = fabricaErro(
  'PAINEL_SOMENTE_LEITURA',
  'O painel está somente leitura enquanto a loja estiver bloqueada.',
);
