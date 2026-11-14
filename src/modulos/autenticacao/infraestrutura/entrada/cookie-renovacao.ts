import type { CookieOptions, Response } from 'express';

import { NOME_COOKIE_RENOVACAO } from '../../../../contratos';
import type { Configuracao } from '../../../../compartilhado/configuracao/configuracao';

/** O cookie só viaja para as rotas de autenticação (ARQUITETURA.md, seção 5.2). */
const CAMINHO_COOKIE_RENOVACAO = '/api/autenticacao';
const MILISSEGUNDOS_POR_DIA = 86_400_000;

type ConfiguracaoCookie = Pick<
  Configuracao,
  'cookieDominio' | 'cookieSeguro' | 'sessaoValidadeDias'
>;

export function opcoesCookieRenovacao(
  configuracao: ConfiguracaoCookie,
): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: CAMINHO_COOKIE_RENOVACAO,
    secure: configuracao.cookieSeguro,
    domain:
      configuracao.cookieDominio === null
        ? undefined
        : configuracao.cookieDominio,
    // O Express converte em Max-Age, em segundos.
    maxAge: configuracao.sessaoValidadeDias * MILISSEGUNDOS_POR_DIA,
  };
}

export function gravarCookieRenovacao(
  resposta: Response,
  token: string,
  configuracao: ConfiguracaoCookie,
): void {
  resposta.cookie(
    NOME_COOKIE_RENOVACAO,
    token,
    opcoesCookieRenovacao(configuracao),
  );
}
