import {
  DeleteObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type _Object,
} from '@aws-sdk/client-s3';
import type { OnModuleDestroy } from '@nestjs/common';

import type { ConfiguracaoArmazenamento } from '../configuracao/configuracao';
import type {
  ArmazenamentoImagens,
  ObjetoArmazenado,
} from './armazenamento-imagens.porta';

function paraObjeto({
  Key,
  LastModified,
}: _Object): readonly ObjetoArmazenado[] {
  return Key === undefined || LastModified === undefined
    ? []
    : [{ chave: Key, modificadoEm: LastModified }];
}

function clienteS3(configuracao: ConfiguracaoArmazenamento): S3Client {
  return new S3Client({
    endpoint: configuracao.endpoint,
    region: configuracao.regiao,
    forcePathStyle: configuracao.estiloCaminho,
    credentials: {
      accessKeyId: configuracao.chaveAcesso,
      secretAccessKey: configuracao.chaveSecreta,
    },
  });
}

/** Imagens por chave na API S3: MinIO local (estilo caminho) e Cloudflare R2 em produção. */
export class ArmazenamentoImagensS3
  implements ArmazenamentoImagens, OnModuleDestroy
{
  private readonly cliente: Pick<S3Client, 'send' | 'destroy'>;
  private readonly bucket: string;

  constructor(
    configuracao: ConfiguracaoArmazenamento,
    cliente: Pick<S3Client, 'send' | 'destroy'> = clienteS3(configuracao),
  ) {
    this.bucket = configuracao.bucket;
    this.cliente = cliente;
  }

  async gravar(chave: string, conteudo: Buffer): Promise<void> {
    await this.cliente.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: chave,
        Body: conteudo,
        ContentType: 'image/webp',
        // Cada envio tem chave nova, então o arquivo de uma chave nunca muda.
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
  }

  async remover(chave: string): Promise<void> {
    await this.cliente.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: chave }),
    );
  }

  async listar(): Promise<readonly ObjetoArmazenado[]> {
    const objetos: ObjetoArmazenado[] = [];
    let continuacao: string | undefined;
    do {
      const { Contents: conteudo = [], NextContinuationToken: proxima } =
        await this.cliente.send(
          new ListObjectsV2Command({
            Bucket: this.bucket,
            ContinuationToken: continuacao,
          }),
        );
      objetos.push(...conteudo.flatMap(paraObjeto));
      continuacao = proxima;
    } while (continuacao !== undefined);
    return objetos;
  }

  onModuleDestroy(): void {
    this.cliente.destroy();
  }
}
