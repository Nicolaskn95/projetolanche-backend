import { randomBytes } from 'node:crypto';

import { z } from 'zod';

import type { Chamar } from './cliente-api';
import type { ProdutoCarga, ZonaCarga } from './pedido-carga';

export interface LojaCarga {
  slug: string;
  email: string;
  senha: string;
  tokenAcesso: string;
  validadeSegundos: number;
  produto: ProdutoCarga;
  zona: ZonaCarga;
}

const TODOS_OS_DIAS = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
] as const;
const ZONA: ZonaCarga = {
  cidade: 'Cidade Teste',
  bairro: 'Bairro Teste',
  uf: 'SP',
};

const sessaoSchema = z.object({
  tokenAcesso: z.string(),
  validadeSegundos: z.number(),
});
const categoriaSchema = z.object({ id: z.string() });
const cardapioSchema = z.object({
  categorias: z.array(
    z.object({
      produtos: z.array(z.object({ id: z.string(), preco: z.number() })),
    }),
  ),
});

/** Confere o status e valida o corpo uma vez, na entrada; dali para dentro o formato e confiavel. */
function exigir<T>(
  resposta: { status: number; corpo: unknown },
  esperado: number,
  etapa: string,
  formato: z.ZodType<T>,
): T {
  if (resposta.status !== esperado) {
    throw new Error(
      `Preparo da loja falhou em "${etapa}": HTTP ${resposta.status} ${JSON.stringify(resposta.corpo)}`,
    );
  }
  return formato.parse(resposta.corpo);
}

/**
 * Cria uma loja de teste pelo proprio fluxo da API (cadastro, dados com endereco, horario aberto o dia todo, zona
 * de entrega, categoria e produto). Sem WhatsApp conectado. `ip` evita que o limite do cadastro (por IP) pare o preparo.
 */
export async function prepararLoja(
  chamar: Chamar,
  entrada: { rodada: string; indice: number; telefone: string; ip: string },
): Promise<LojaCarga> {
  const { rodada, indice, telefone, ip } = entrada;
  const slug = `carga-${rodada}-${indice}`;
  const email = `${slug}@exemplo.test`;
  const senha = randomBytes(12).toString('base64url');
  const sessao = exigir(
    await chamar('POST', '/api/autenticacao/cadastro', {
      ip,
      corpo: {
        nome: `Lojista Carga ${indice}`,
        email,
        senha,
        nomeLoja: `Loja Carga ${indice}`,
        slug,
      },
    }),
    201,
    'cadastro',
    sessaoSchema,
  );
  const token = sessao.tokenAcesso;
  const painel = async (
    metodo: string,
    caminho: string,
    corpo: unknown,
    esperado: number,
    etapa: string,
  ) => painelComo(z.unknown(), metodo, caminho, corpo, esperado, etapa);
  const painelComo = async <T>(
    formato: z.ZodType<T>,
    metodo: string,
    caminho: string,
    corpo: unknown,
    esperado: number,
    etapa: string,
  ) =>
    exigir(
      await chamar(metodo, `/api/painel${caminho}`, { token, corpo, ip }),
      esperado,
      etapa,
      formato,
    );

  await painel(
    'PUT',
    '/loja/dados',
    {
      nome: `Loja Carga ${indice}`,
      telefone,
      endereco: {
        cep: '01001000',
        logradouro: 'Rua da Carga',
        numero: '1',
        complemento: null,
        bairro: ZONA.bairro,
        cidade: ZONA.cidade,
        uf: ZONA.uf,
      },
    },
    200,
    'endereco',
  );
  const horarios = Object.fromEntries(
    TODOS_OS_DIAS.map((dia) => [
      dia,
      [{ abertura: '00:00', fechamento: '23:59' }],
    ]),
  );
  await painel('PUT', '/loja/horarios', { horarios }, 200, 'horarios');
  await painel(
    'POST',
    '/zonas-entrega',
    { cidade: ZONA.cidade, bairro: ZONA.bairro, taxa: 500 },
    201,
    'zona de entrega',
  );
  const categoria = await painelComo(
    categoriaSchema,
    'POST',
    '/cardapio/categorias',
    { nome: 'Lanches' },
    201,
    'categoria',
  );
  await painel(
    'POST',
    '/cardapio/produtos',
    {
      categoriaId: categoria.id,
      nome: 'Lanche de carga',
      descricao: '',
      preco: 1500,
      gruposOpcoesIds: [],
    },
    201,
    'produto',
  );

  const cardapio = exigir(
    await chamar('GET', `/api/publico/lojas/${slug}/cardapio`, { ip }),
    200,
    'cardapio publico',
    cardapioSchema,
  );
  const publicado = cardapio.categorias[0].produtos[0];
  return {
    slug,
    email,
    senha,
    tokenAcesso: token,
    validadeSegundos: sessao.validadeSegundos,
    produto: { id: publicado.id, preco: publicado.preco },
    zona: ZONA,
  };
}
