import { CadastrarLojista } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RedefinirSenha } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/redefinir-senha.caso-de-uso';
import { RenovarSessao } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/sair.caso-de-uso';
import { SolicitarRecuperacaoSenha } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/solicitar-recuperacao-senha.caso-de-uso';
import { IniciarSessao } from '../../src/modulos/autenticacao/aplicacao/iniciar-sessao';
import { ServicoLojas } from '../../src/modulos/lojas/aplicacao/servico-lojas';
import { RepositorioAssinaturasMemoria } from './repositorio-assinaturas.memoria';
import { EmissorTokenAcessoFalso } from './emissor-token-acesso.falso';
import { FilaEmailFalsa } from './fila-email.falsa';
import { HashSenhaFalso } from './hash-senha.falso';
import { RelogioFixo } from './relogio.fixo';
import { RepositorioLojasMemoria } from './repositorio-lojas.memoria';
import { RepositorioSessoesMemoria } from './repositorio-sessoes.memoria';
import { RepositorioTokensRedefinicaoMemoria } from './repositorio-tokens-redefinicao.memoria';
import { RepositorioUsuariosMemoria } from './repositorio-usuarios.memoria';
import { TokensOpacosFalso } from './tokens-opacos.falso';
import { UnidadeTrabalhoFalsa } from './unidade-trabalho.falsa';

export const VALIDADE_SESSAO_DIAS_TESTE = 30;
export const URL_FRONTEND_TESTE = 'http://localhost:3000';

/** Casos de uso do módulo autenticacao ligados a adaptadores em memória. */
export function autenticacaoEmMemoria() {
  const lojas = new RepositorioLojasMemoria();
  const assinaturas = new RepositorioAssinaturasMemoria();
  const usuarios = new RepositorioUsuariosMemoria();
  const sessoes = new RepositorioSessoesMemoria();
  const hashSenha = new HashSenhaFalso();
  const unidade = new UnidadeTrabalhoFalsa();
  const relogio = new RelogioFixo();
  const emissor = new EmissorTokenAcessoFalso();
  const tokens = new TokensOpacosFalso('token-renovacao');
  const tokensLink = new TokensOpacosFalso('token-redefinicao');
  const tokensRedefinicao = new RepositorioTokensRedefinicaoMemoria();
  const filaEmail = new FilaEmailFalsa();
  const iniciarSessao = new IniciarSessao(
    emissor,
    tokens,
    sessoes,
    relogio,
    VALIDADE_SESSAO_DIAS_TESTE,
  );
  const servicoLojas = new ServicoLojas(lojas);
  return {
    lojas,
    assinaturas,
    usuarios,
    sessoes,
    hashSenha,
    unidade,
    relogio,
    tokensRedefinicao,
    filaEmail,
    cadastrarLojista: new CadastrarLojista(
      unidade,
      servicoLojas,
      usuarios,
      hashSenha,
      iniciarSessao,
      assinaturas,
    ),
    entrar: new Entrar(usuarios, servicoLojas, hashSenha, iniciarSessao),
    renovarSessao: new RenovarSessao(
      sessoes,
      usuarios,
      servicoLojas,
      tokens,
      emissor,
      relogio,
      VALIDADE_SESSAO_DIAS_TESTE,
    ),
    sair: new Sair(sessoes, tokens),
    solicitarRecuperacaoSenha: new SolicitarRecuperacaoSenha(
      usuarios,
      tokensRedefinicao,
      tokensLink,
      filaEmail,
      relogio,
      URL_FRONTEND_TESTE,
    ),
    redefinirSenha: new RedefinirSenha(
      unidade,
      tokensRedefinicao,
      usuarios,
      sessoes,
      tokensLink,
      hashSenha,
      relogio,
    ),
  };
}
