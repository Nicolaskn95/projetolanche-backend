import { z } from 'zod';

import { lerJson } from '../../../../compartilhado/http/ler-json';
import { UFS, type Coordenadas } from '../../../../contratos';
import type {
  EnderecoParcial,
  ResultadoEnderecoDe,
  ResultadoLocalizacao,
} from '../../aplicacao/portas/geocodificacao-endereco.porta';

/** Nome do estado, como o provedor o espera no parâmetro `state` (a busca estruturada não aceita a sigla). */
export const NOME_DO_ESTADO: Readonly<Record<(typeof UFS)[number], string>> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
};

/** Confiança (0 a 1) a partir da qual a rua e o número achados são os que o cliente digitou. */
const CONFIANCA_EXATA = 0.9;

const confianca = z.number().catch(0);

const confiancasSchema = z
  .object({
    confidence_street_level: confianca,
    confidence_building_level: confianca,
  })
  .catch({ confidence_street_level: 0, confidence_building_level: 0 });

const buscaSchema = z.object({
  results: z.array(
    z.object({
      lat: z.number().min(-90).max(90),
      lon: z.number().min(-180).max(180),
      rank: confiancasSchema,
    }),
  ),
});

const texto = z.string().trim().min(1).nullable().catch(null);

const reversaSchema = z.object({
  results: z.array(
    z.object({
      postcode: texto,
      street: texto,
      housenumber: texto,
      suburb: texto,
      district: texto,
      quarter: texto,
      city: texto,
      state: texto,
      state_code: texto,
    }),
  ),
});

const rotaSchema = z.object({
  results: z.array(
    z.object({ distance: z.number().finite().nonnegative().optional() }),
  ),
});

const INDISPONIVEL = { situacao: 'indisponivel' } as const;
const NAO_ENCONTRADO = { situacao: 'nao_encontrado' } as const;

/**
 * Busca estruturada: lista vazia = não encontrado. Só vale `preciso` com a rua e o número conferidos: o `match_type`
 * do provedor diz `full_match` até quando ele troca a rua inexistente por outra ou a busca não tem número.
 */
export function converterLocalizacao(corpo: string): ResultadoLocalizacao {
  const lido = buscaSchema.safeParse(lerJson(corpo));
  if (!lido.success) return INDISPONIVEL;
  const primeiro = lido.data.results[0];
  if (primeiro === undefined) return NAO_ENCONTRADO;
  const coordenadas: Coordenadas = {
    latitude: primeiro.lat,
    longitude: primeiro.lon,
  };
  return {
    situacao: 'achado',
    coordenadas,
    preciso:
      primeiro.rank.confidence_street_level >= CONFIANCA_EXATA &&
      primeiro.rank.confidence_building_level >= CONFIANCA_EXATA,
  };
}

/** O texto, só se ele tem o formato; senão `null`. */
function somenteSe(formato: RegExp, valor: string | null): string | null {
  return valor !== null && formato.test(valor) ? valor : null;
}

/** CEP só com dígitos: o provedor o devolve com hífen (`01310-200`); CEP incompleto vira `null`. */
function cepDe(codigoPostal: string | null): string | null {
  const cep = somenteSe(/^\d{5}-?\d{3}$/, codigoPostal);
  return cep === null ? null : cep.replace('-', '');
}

/** O primeiro valor presente, ou `null`. */
function primeiroPresente(...valores: (string | null)[]): string | null {
  const [primeiro = null] = valores.filter(
    (valor): valor is string => valor !== null,
  );
  return primeiro;
}

/** O primeiro candidato que não repete a cidade: sem o bairro, o provedor põe o nome dela em `district`. */
function bairroDe(
  cidade: string | null,
  ...candidatos: (string | null)[]
): string | null {
  return primeiroPresente(
    ...candidatos.filter((candidato) => candidato !== cidade),
  );
}

function ufDe(codigo: string | null, nome: string | null): string | null {
  const [uf = null] = UFS.filter(
    (candidata) => candidata === codigo || NOME_DO_ESTADO[candidata] === nome,
  );
  return uf;
}

/** Geocodificação reversa: campos fora do formato esperado viram `null` (a validação final é do domínio). */
export function converterReversa(corpo: string): ResultadoEnderecoDe {
  const lido = reversaSchema.safeParse(lerJson(corpo));
  if (!lido.success) return INDISPONIVEL;
  const r = lido.data.results[0];
  if (r === undefined) return NAO_ENCONTRADO;
  const endereco: EnderecoParcial = {
    cep: cepDe(r.postcode),
    logradouro: r.street,
    numero: somenteSe(/^\d+$/, r.housenumber),
    bairro: bairroDe(r.city, r.suburb, r.district, r.quarter),
    cidade: r.city,
    uf: ufDe(r.state_code, r.state),
  };
  return { situacao: 'achado', endereco };
}

/** Rota: distância da primeira rota, em metros (`units=metric`); sem rota ou sem o campo = `null`. */
export function converterRota(corpo: string): number | null {
  const lido = rotaSchema.safeParse(lerJson(corpo));
  if (!lido.success) return null;
  return lido.data.results[0]?.distance ?? null;
}
