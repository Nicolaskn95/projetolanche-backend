/**
 * Etapa 1 - RF01 (navegação no cardápio) e RF02 (personalização do item), leitura pública por slug.
 * Etapa 2 - RF20 (loja indisponível) e RF25 (pedido mínimo e tempos), acrescentados à loja.
 * Etapa 3 - RF06 e RF29 (PIX disponível), acrescentado à loja.
 * Etapa 6 - RF14 e RF33: motivo de indisponibilidade `bloqueada` (cardápio visível, checkout desabilitado).
 * Pós-lançamento (11/12/2026) - RF04 e decisão R5-5: `pixExigeCpf`, acrescentado à loja.
 * Taxa por raio (12/12/2026) - RF05, RF11, RF16: `modoEntrega`, acrescentado à loja.
 * Aviso de mensagens (12/12/2026) - RNF09, decisão R6-10: `whatsappConectado`, acrescentado à loja.
 *
 * O cliente final não tem login. A loja é identificada apenas pelo slug da URL (RNF03, RNF08).
 * Uma única chamada devolve tudo o que a página do cardápio precisa: dados e tema da loja,
 * categorias, produtos e os grupos de opções de cada produto.
 */
import { z } from 'zod';

import {
  centavosSchema,
  corHexSchema,
  estiloCabecalhoSchema,
  padraoFundoSchema,
  dataHoraSchema,
  formatoSlugSchema,
  idSchema,
  modoEntregaSchema,
  telefoneSchema,
} from '../comum/primitivos';
import type { DefinicaoRota } from '../comum/rotas';
import {
  enderecoLojaSchema,
  horariosSemanaSchema,
  tempoEstimadoMinutosSchema,
} from '../lojas/lojas.contrato';

// ---------------------------------------------------------------------------
// Disponibilidade para pedidos (RF20), etapa 2
// ---------------------------------------------------------------------------

/**
 * Por que a loja não recebe pedidos agora (RF20):
 * - `bloqueada` (etapa 6): loja bloqueada pelo Super Admin (RF14) ou pela falta de pagamento depois da tolerância
 *   (RF33). O cardápio continua visível e só o checkout fica desabilitado (respostas das dúvidas 13 (a) e 14 (a),
 *   ARQUITETURA.md, seção 12.2). Vale quando `lojas.situacao` é `bloqueada` (respostas E6-1 (a) e E6-7 (a),
 *   seção 12.10; a `inadimplente` dos 3 dias de tolerância continua recebendo pedidos). O cliente não vê a causa.
 * - `sem_endereco`: a loja ainda não tem endereço cadastrado (resposta da dúvida E2-9, ARQUITETURA.md,
 *   seção 12.4); vale até o lojista preencher os dados da loja, inclusive para lojas antigas.
 * - `pausada`: pausa manual (RF24).
 * - `fechada`: fora do horário (RF23).
 * Quando mais de um vale, a ordem acima decide: `bloqueada` vence `sem_endereco`, que vence `pausada`, que vence
 * `fechada`.
 */
export const MOTIVOS_INDISPONIBILIDADE = ['bloqueada', 'sem_endereco', 'pausada', 'fechada'] as const;
export const motivoIndisponibilidadeSchema = z.enum(MOTIVOS_INDISPONIBILIDADE);
export type MotivoIndisponibilidade = z.infer<typeof motivoIndisponibilidadeSchema>;

// ---------------------------------------------------------------------------
// Loja vista pelo cliente final
// ---------------------------------------------------------------------------

export const lojaPublicaSchema = z.object({
  nome: z.string(),
  slug: z.string(),
  /** URL absoluta do logo, usada também na prévia de link (RNF15). `null` se não houver. */
  logoUrl: z.url().nullable(),
  /** Cor injetada na variável CSS `--cor-principal` (RNF07). */
  corPrincipal: corHexSchema,
  /** RF35: padrão decorativo do fundo do cardápio. */
  padraoFundo: padraoFundoSchema,
  /** RF36: estilo do cabeçalho do cardápio. */
  estiloCabecalho: estiloCabecalhoSchema,
  /** RF36: URL absoluta da foto de capa, ou `null`. */
  capaUrl: z.url().nullable(),
  telefone: telefoneSchema.nullable(),
  endereco: enderecoLojaSchema.nullable(),
  horarios: horariosSemanaSchema,
  /**
   * Se a loja está dentro do horário de funcionamento neste instante, calculado no servidor
   * no fuso `FUSO_HORARIO_PADRAO` (RF23). Considera só o horário; a pausa fica em `recebendoPedidos`.
   */
  aberta: z.boolean(),
  /**
   * Etapa 2 (RF20): se o checkout pode ser concluído agora. `true` somente com a loja com endereço
   * cadastrado (E2-9), dentro do horário e sem pausa. Calculado no servidor; o front-end não recalcula. O servidor confere de novo
   * ao criar o pedido (LOJA_INDISPONIVEL).
   */
  recebendoPedidos: z.boolean(),
  /** Etapa 2 (RF20): `null` quando `recebendoPedidos` é `true`. */
  motivoIndisponibilidade: motivoIndisponibilidadeSchema.nullable(),
  /**
   * Etapa 2 (RF20): início da próxima faixa de horário, nos próximos 7 dias, quando o motivo é `fechada`.
   * `null` quando a loja está recebendo, quando o motivo é `bloqueada`, `sem_endereco` ou `pausada` (não têm hora
   * para acabar) ou quando não tem nenhuma faixa de horário.
   */
  proximaAberturaEm: dataHoraSchema.nullable(),
  /** Etapa 2 (RF25): mínimo do subtotal, em centavos. Zero = sem mínimo. */
  pedidoMinimo: centavosSchema,
  /** Etapa 2 (RF25): `null` = não informado pelo lojista. */
  tempoEstimadoEntregaMinutos: tempoEstimadoMinutosSchema.nullable(),
  /** Etapa 2 (RF25): `null` = não informado pelo lojista. */
  tempoEstimadoRetiradaMinutos: tempoEstimadoMinutosSchema.nullable(),
  /**
   * Etapa 3 (RF06, RF29): `true` quando a loja tem o provedor PIX conectado (situação `conectado`); só então o
   * checkout oferece PIX Online. Dinheiro e Cartão na Entrega são sempre oferecidos (E3-3). Etapa 6 (E6-11 (a)):
   * também exige o PIX da plataforma ligado e a conexão da loja no provedor escolhido pelo Super Admin
   * (`configuracao-pix.contrato.ts`).
   */
  pixDisponivel: z.boolean(),
  /**
   * Pós-lançamento (RF04; decisão do dono R5-5, 11/12/2026; ARQUITETURA.md, seção 12.13): `true` quando
   * `pixDisponivel` é `true` e o provedor PIX da plataforma exige o CPF do pagador (hoje só o PagBank). Só então o
   * checkout pede o CPF, e só com a forma PIX escolhida (`pagamento.cpf` de `rotaCriarPedido`). Sempre `false`
   * quando `pixDisponivel` é `false`. Calculado no servidor; o servidor confere de novo ao criar o pedido
   * (CPF_PAGADOR_OBRIGATORIO).
   */
  pixExigeCpf: z.boolean(),
  /**
   * RNF09, RF30 (decisão R6-10, 12/12/2026): `true` quando a loja está com o WhatsApp conectado (situação `conectado`).
   * Só então o checkout avisa que o cliente vai receber mensagens; o link da política de privacidade aparece sempre.
   */
  whatsappConectado: z.boolean(),
  /**
   * Taxa por raio (RF05, RF11, RF16; 12/12/2026): modo de entrega ativo da loja. `bairro`: o checkout usa as rotas de
   * `entrega-publica.contrato.ts` (CEP e lista de bairros). `raio`: usa as de `entrega-raio-publica.contrato.ts` (CEP,
   * pino no mapa e cálculo da faixa). O servidor confere de novo ao criar o pedido (MODO_ENTREGA_DIFERENTE).
   */
  modoEntrega: modoEntregaSchema,
});
export type LojaPublica = z.infer<typeof lojaPublicaSchema>;

// ---------------------------------------------------------------------------
// Cardápio visto pelo cliente final
// ---------------------------------------------------------------------------

export const opcaoPublicaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Valor somado ao preço do item, em centavos. */
  precoAdicional: centavosSchema,
  /** Opção esgotada aparece marcada e não pode ser escolhida. */
  esgotada: z.boolean(),
});
export type OpcaoPublica = z.infer<typeof opcaoPublicaSchema>;

export const grupoOpcoesPublicoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Mínimo de escolhas: zero = opcional; 1 ou mais = obrigatório (RF02). */
  minimo: z.number().int().min(0),
  /** Máximo de escolhas. Cada opção pode ser escolhida no máximo uma vez. */
  maximo: z.number().int().min(1),
  opcoes: z.array(opcaoPublicaSchema),
});
export type GrupoOpcoesPublico = z.infer<typeof grupoOpcoesPublicoSchema>;

export const produtoPublicoSchema = z.object({
  id: idSchema,
  nome: z.string(),
  descricao: z.string(),
  fotoUrl: z.url().nullable(),
  /** Preço base em centavos. O preço do item soma os adicionais escolhidos (seção 5.2). */
  preco: centavosSchema,
  /** Produto esgotado aparece marcado e não pode ser adicionado (RF01). */
  esgotado: z.boolean(),
  /** Grupos de opções do produto, na ordem de exibição. */
  gruposOpcoes: z.array(grupoOpcoesPublicoSchema),
});
export type ProdutoPublico = z.infer<typeof produtoPublicoSchema>;

export const categoriaPublicaSchema = z.object({
  id: idSchema,
  nome: z.string(),
  /** Produtos da categoria, na ordem definida pelo lojista. Nunca vazio. */
  produtos: z.array(produtoPublicoSchema),
});
export type CategoriaPublica = z.infer<typeof categoriaPublicaSchema>;

export const cardapioPublicoSchema = z.object({
  loja: lojaPublicaSchema,
  /** Somente categorias ativas e com pelo menos um produto, na ordem definida pelo lojista. */
  categorias: z.array(categoriaPublicaSchema),
});
export type CardapioPublico = z.infer<typeof cardapioPublicoSchema>;

// ---------------------------------------------------------------------------
// Rota
// ---------------------------------------------------------------------------

export const parametrosLojaPublicaSchema = z.object({ slug: formatoSlugSchema });
export type ParametrosLojaPublica = z.infer<typeof parametrosLojaPublicaSchema>;

export const rotaObterCardapioPublico = {
  metodo: 'GET',
  caminho: '/api/publico/lojas/:slug/cardapio',
  acesso: 'publico',
  descricao:
    'Devolve a loja e o cardápio dela para o cliente final. Só traz dados da loja do slug (RF01). ' +
    'Produtos esgotados e opções esgotadas vêm marcados, não são omitidos. ' +
    'Categorias inativas e categorias sem produto são omitidas. ' +
    'Slug fora do formato é VALIDACAO; slug sem loja é LOJA_NAO_ENCONTRADA. ' +
    'A partir da etapa 2, a loja traz também a disponibilidade para pedidos (RF20), o pedido mínimo e os ' +
    'tempos estimados (RF25). ' +
    'A resposta não pode ficar em cache por mais de 5 segundos (critério de aceite do RF08).',
  entrada: { parametros: parametrosLojaPublicaSchema },
  saida: { status: 200, corpo: cardapioPublicoSchema },
  erros: ['VALIDACAO', 'LOJA_NAO_ENCONTRADA'],
} as const satisfies DefinicaoRota;
