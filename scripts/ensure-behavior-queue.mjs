import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {runEnsureBehaviorQueueCli} from './ensure-whatsapp-queue.mjs';
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))
 process.exitCode=await runEnsureBehaviorQueueCli();
