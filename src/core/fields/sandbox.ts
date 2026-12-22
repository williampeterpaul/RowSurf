import { MessageChannel, receiveMessageOnPort, Worker } from 'worker_threads';

import file from './sandbox.worker?modulePath';

type Result = { value: unknown } | { error: string };

type Task =
  | { task: 'compile'; source: string }
  | { task: 'run'; source: string; input: unknown };

const responseTimeMax = 1000;

let worker: Promise<Worker> | undefined;
let queue: Promise<unknown> = Promise.resolve();

const runTask = async (message: Task): Promise<Result> => {
  const thread = await (worker ??= new Promise<Worker>((resolve, reject) => {
    const instance = new Worker(file);

    instance.unref();
    instance.once('message', () => resolve(instance)).once('error', reject);
  }));
  const { port1, port2 } = new MessageChannel();

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      port1.close();
      thread.off('error', handleError).off('exit', handleExit);
    };
    const handleResponse = (response: Result) => {
      cleanup();
      resolve(response);
    };
    const terminateWorker = () => {
      cleanup();
      worker = undefined;
      thread.terminate();
    };
    const handleError = (error: Error) => {
      terminateWorker();
      reject(error);
    };
    const handleExit = () => handleError(new Error('The sandbox stopped'));
    const timer = setTimeout(() => {
      const response = receiveMessageOnPort(port1);

      if (response) return handleResponse(response.message);

      terminateWorker();
      resolve({ error: 'InternalError: interrupted' });
    }, responseTimeMax);

    port1.once('message', handleResponse);
    thread.on('error', handleError).on('exit', handleExit);
    thread.postMessage({ ...message, port: port2 }, [port2]);
  });
};

const queueTask = (message: Task): Promise<Result> => {
  const result = queue.then(() => runTask(message));

  queue = result.catch(() => {
    worker = undefined;
  });

  return result;
};

export const sandbox = {
  compile: (source: string): Promise<Result> =>
    queueTask({ task: 'compile', source }),
  run: (source: string, input: unknown): Promise<Result> =>
    queueTask({ task: 'run', source, input })
};
