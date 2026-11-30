/**
 * Etapa 7 - Política de privacidade no checkout (RNF09: "O checkout deve exibir a política de privacidade";
 * resposta E7-4 (a), seção 12.12).
 *
 * Um texto único da plataforma, fornecido pelo dono, exibido na página `/<slug>/privacidade` com o nome e o
 * telefone da loja como controladora (dados de `cardapioPublico.loja`, sem rota nova). O checkout leva o link
 * "Política de privacidade" ao lado do aviso de mensagens (E4-6 (b)), sem caixa de aceite; o corpo de
 * `rotaCriarPedido` não muda.
 *
 * `TEXTO_POLITICA_PRIVACIDADE` **ainda não existe**: entra aqui, sem mudança, quando o dono entregar o texto.
 * Nenhum agente escreve o texto jurídico. O que mostrar sem telefone da loja é a dúvida E7-10 (aberta).
 *
 * Regras completas: ARQUITETURA.md, seção 11.46 (arquitetura/contratos-etapa-7.md).
 */

/** Segundo trecho do caminho da página: `/<slug>/privacidade`. Não muda `AREAS_DA_PLATAFORMA`. */
export const CAMINHO_POLITICA_PRIVACIDADE = 'privacidade';

/** Texto do link no checkout. */
export const ROTULO_LINK_POLITICA_PRIVACIDADE = 'Política de privacidade';

/**
 * Marcadores que o texto do dono usa onde indicar a loja controladora. A troca pelos dados da loja é feita
 * por função pura do front-end (`utilitarios/`), não aqui (os contratos não declaram funções).
 */
export const MARCADOR_NOME_LOJA = '{{nomeLoja}}';
export const MARCADOR_TELEFONE_LOJA = '{{telefoneLoja}}';
