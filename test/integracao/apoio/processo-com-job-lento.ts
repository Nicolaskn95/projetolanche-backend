// Processo filho do teste de encerramento (SIGTERM): sobe um consumidor real do BullMQ com um job
// lento, avisa "job-ativo" na saída e, no SIGTERM, deve terminar o job e sair com código 0.
import 'reflect-metadata';
import { BullModule, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Module,
  type BeforeApplicationShutdown,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { ligarEncerramentoLimpo } from '../../../src/compartilhado/encerramento-limpo';
import {
  fecharWorker,
  type WorkerFechavel,
} from '../../../src/compartilhado/filas/fechar-worker';

export const FILA_TESTE_ENCERRAMENTO = 'teste-encerramento';

@Processor(FILA_TESTE_ENCERRAMENTO)
class ConsumidorLento
  extends WorkerHost
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private workerIniciado: WorkerFechavel | undefined;

  onApplicationBootstrap(): void {
    this.workerIniciado = this.worker;
  }

  async process(): Promise<string> {
    console.log('job-ativo');
    await new Promise((resolver) => setTimeout(resolver, 1500));
    return 'concluido';
  }

  beforeApplicationShutdown(): Promise<void> {
    return fecharWorker(this.workerIniciado, 1000);
  }
}

@Module({
  imports: [
    BullModule.forRoot({ connection: { url: process.env.REDIS_URL } }),
    BullModule.registerQueue({ name: FILA_TESTE_ENCERRAMENTO }),
  ],
  providers: [ConsumidorLento],
})
class ModuloTeste {}

async function iniciar(): Promise<void> {
  const app = await NestFactory.createApplicationContext(ModuloTeste);
  ligarEncerramentoLimpo(app);
  console.log('pronto');
}

void iniciar();
