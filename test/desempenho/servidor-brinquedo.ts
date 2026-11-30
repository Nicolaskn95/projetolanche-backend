import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import type { AddressInfo } from 'node:net';

import { Server as ServidorSocket } from 'socket.io';

import { CAMINHO_TEMPO_REAL } from '../../src/contratos/comum/tempo-real';

export interface OpcoesBrinquedo {
  /** Atraso do pedido:recebido depois da resposta, em ms. */
  atrasoEventoMs?: number;
  /** `false` imita a API que ignora o X-Forwarded-For (todos dividem o limite). */
  confiaNoXForwardedFor?: boolean;
  /** Nao emite pedido:recebido (para provar que a falta aparece nos erros). */
  semEvento?: boolean;
}

export interface Brinquedo {
  url: string;
  pedidosCriados: string[];
  fechar(): Promise<void>;
}

/**
 * API de mentira so para validar o script de carga: mesmos caminhos e formatos da API real, limite de 10 por
 * minuto por IP em rotaCriarPedido, e pedido:recebido no canal /painel. Nao cria nada fora da memoria.
 */
export async function subirBrinquedo(
  opcoes: OpcoesBrinquedo = {},
): Promise<Brinquedo> {
  const contagem = new Map<string, number>();
  const numeros = new Map<string, number>();
  const pedidosCriados: string[] = [];
  const http: Server = createServer();
  const sockets = new ServidorSocket(http, {
    path: CAMINHO_TEMPO_REAL,
    transports: ['websocket'],
  });
  sockets.of('/painel').use((socket, proximo) => {
    const token = String(socket.handshake.auth.tokenAcesso ?? '');
    if (token === '') return proximo(new Error('NAO_AUTENTICADO'));
    void socket.join(`loja:${token}`);
    proximo();
  });

  const responder = (res: ServerResponse, status: number, corpo: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(corpo));
  };
  const limitado = (req: IncomingMessage): boolean => {
    const ip =
      opcoes.confiaNoXForwardedFor === false
        ? 'proxy'
        : String(req.headers['x-forwarded-for'] ?? 'direto');
    const n = (contagem.get(ip) ?? 0) + 1;
    contagem.set(ip, n);
    return n > 10;
  };

  http.on('request', (req, res) => {
    const caminho = String(req.url);
    const pedido = /^\/api\/publico\/lojas\/([^/]+)\/pedidos$/.exec(caminho);
    const pedacos: Buffer[] = [];
    req.on('data', (p: Buffer) => pedacos.push(p));
    req.on('end', () => {
      const texto = Buffer.concat(pedacos).toString();
      const corpo = (texto === '' ? {} : JSON.parse(texto)) as {
        slug?: string;
        email?: string;
      };
      if (caminho === '/api/saude') return responder(res, 200, { ok: true });
      if (pedido) {
        if (limitado(req))
          return responder(res, 429, { codigo: 'LIMITE_REQUISICOES' });
        const slug = pedido[1];
        if (!slug.startsWith('carga-'))
          return responder(res, 404, { codigo: 'LOJA_NAO_ENCONTRADA' });
        const numero = (numeros.get(slug) ?? 0) + 1;
        numeros.set(slug, numero);
        pedidosCriados.push(`${slug}#${numero}`);
        responder(res, 201, { numero });
        if (!opcoes.semEvento) {
          setTimeout(
            () =>
              sockets
                .of('/painel')
                .to(`loja:${slug}`)
                .emit('pedido:recebido', { pedido: { numero } }),
            opcoes.atrasoEventoMs ?? 20,
          );
        }
        return;
      }
      if (
        caminho === '/api/autenticacao/cadastro' ||
        caminho === '/api/autenticacao/entrar'
      ) {
        const slug = corpo.slug ?? String(corpo.email).split('@')[0]; // no brinquedo, o token e o slug
        return responder(res, caminho.endsWith('cadastro') ? 201 : 200, {
          tokenAcesso: slug,
          validadeSegundos: 900,
        });
      }
      if (caminho.startsWith('/api/painel/'))
        return responder(res, req.method === 'PUT' ? 200 : 201, {
          id: '0'.repeat(24),
        });
      if (/\/cardapio$/.test(caminho))
        return responder(res, 200, {
          categorias: [{ produtos: [{ id: '1'.repeat(24), preco: 1500 }] }],
        });
      responder(res, 404, { codigo: 'NAO_ENCONTRADO' });
    });
  });
  await new Promise<void>((pronto) => http.listen(0, '127.0.0.1', pronto));
  return {
    url: `http://127.0.0.1:${(http.address() as AddressInfo).port}`,
    pedidosCriados,
    fechar: async () => {
      await sockets.close();
    },
  };
}
