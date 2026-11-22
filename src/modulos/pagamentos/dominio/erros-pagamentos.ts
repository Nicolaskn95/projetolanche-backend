import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';

export const estadoConexaoInvalido = fabricaErro(
  'ESTADO_CONEXAO_INVALIDO',
  'O link de retorno da conexão não vale mais. Comece a conexão de novo.',
);

export const conexaoPixRecusada = fabricaErro(
  'CONEXAO_PIX_RECUSADA',
  'O provedor PIX recusou a conexão. Comece a conexão de novo.',
);

export const provedorPixIndisponivel = fabricaErro(
  'PROVEDOR_PIX_INDISPONIVEL',
  'O provedor PIX não está disponível agora. Tente de novo em instantes.',
);
