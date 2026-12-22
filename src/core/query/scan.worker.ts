import { parentPort, workerData } from 'worker_threads';
import Database from 'better-sqlite3';

type Message = {
  id: number;
  sql: string;
  parameters: unknown[];
  early: boolean;
};

if (!parentPort) throw new Error('scan worker requires parentPort');

const channel = parentPort;
const sizePreview = 200;

const { file, signal }: { file: string; signal: Int32Array } = workerData;
const db = new Database(file, { readonly: true, fileMustExist: true });

channel.on('message', ({ id, sql, parameters, early }: Message) => {
  try {
    const ids: number[] = [];

    for (const value of db
      .prepare(sql)
      .pluck()
      .iterate(...parameters)) {
      ids.push(Number(value));

      if (early && ids.length === sizePreview)
        channel.postMessage({ id, ids: Int32Array.from(ids), final: false });

      if (Atomics.load(signal, 0) === id) return channel.postMessage({ id });
    }

    const result = Int32Array.from(ids);

    channel.postMessage({ id, ids: result, final: true }, [result.buffer]);
  } catch (error) {
    channel.postMessage({
      id,
      ids: new Int32Array(0),
      final: true,
      error: String(error)
    });
  }
});
