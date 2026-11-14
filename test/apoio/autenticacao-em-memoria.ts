import { CadastrarLojista } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/cadastrar-lojista.caso-de-uso';
import { Entrar } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/entrar.caso-de-uso';
import { RenovarSessao } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/renovar-sessao.caso-de-uso';
import { Sair } from '../../src/modulos/autenticacao/aplicacao/casos-de-uso/sair.caso-de-uso';
import { IniciarSessao } from '../../src/modulos/autenticacao/aplicacao/iniciar-sessao';
import { ServicoLojas } from '../../src/modulos/lojas/aplicacao/servico-lojas';
import { EmissorTokenAcessoFalso } from './emissor-token-acesso.falso';
import { HashSenhaFalso } from './hash-senha.falso';
import { RelogioFixo } from './relogio.fixo';
import { RepositorioLojasMemoria } from './repositorio-lojas.memoria';
import { RepositorioSessoesMemoria } from './repositorio-sessoes.memoria';
import { RepositorioUsuariosMemoria } from './repositorio-usuarios.memoria';
import { TokensOpacosFalso } from './tokens-opacos.falso';
import { UnidadeTrabalhoFalsa } from './unidade-trabalho.falsa';

export const VALIDADE_SESSAO_DIAS_TESTE = 30;

/** Casos de uso do módulo autenticacao ligados a adaptadores em memória. */
export function autenticacaoEmMemoria() {
  const lojas = new RepositorioLojasMemoria();
  const usuarios = new RepositorioUsuariosMemoria();
  const sessoes = new RepositorioSessoesMemoria();
  const hashSenha = new HashSenhaFalso();
  const unidade = new UnidadeTrabalhoFalsa();
  const relogio = new RelogioFixo();
  const emissor = new EmissorTokenAcessoFalso();
  const tokens = new TokensOpacosFalso('token-renovacao');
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
    usuarios,
    sessoes,
    hashSenha,
    unidade,
    relogio,
    cadastrarLojista: new CadastrarLojista(
      unidade,
      servicoLojas,
      usuarios,
      hashSenha,
      iniciarSessao,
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
  };
}
