import type { LojaAdmin } from '../../../contratos';
import type { AssinaturaParaAdministracao } from '../../assinaturas/aplicacao/portas/assinaturas-para-administracao.porta';
import type { LojistaDaLoja } from '../../autenticacao/aplicacao/portas/lojistas-da-loja.porta';
import type { LojaParaAdministracao } from '../../lojas/aplicacao/portas/lojas-para-administracao.porta';

function isoOuNulo(data: Date | null): string | null {
  if (data === null) return null;
  return data.toISOString();
}

function dadosDoLojista(
  lojista: LojistaDaLoja | undefined,
): LojaAdmin['lojista'] {
  if (lojista === undefined) return { nome: '', email: '' };
  return { nome: lojista.nome, email: lojista.email };
}

/** A loja no formato de `lojaAdminSchema` (RF14, RF15), a partir do que cada módulo dono devolve. */
export function montarLojaAdmin(
  loja: LojaParaAdministracao,
  lojista: LojistaDaLoja | undefined,
  { assinatura, plano }: AssinaturaParaAdministracao,
): LojaAdmin {
  return {
    id: loja.tenantId,
    nome: loja.nome,
    slug: loja.slug,
    criadoEm: loja.criadoEm.toISOString(),
    situacao: loja.situacao,
    bloqueadaPeloSuperAdmin: loja.bloqueadaPeloSuperAdmin,
    // Toda loja nasce com o lojista (cadastro numa transação só); o vazio nunca aparece.
    lojista: dadosDoLojista(lojista),
    assinatura: {
      situacao: assinatura.situacao,
      fimTeste: assinatura.fimTeste.toISOString(),
      plano,
      proximaCobrancaEm: isoOuNulo(assinatura.proximaCobrancaEm),
    },
  };
}
