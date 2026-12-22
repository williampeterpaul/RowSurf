import { randomBytes } from 'crypto';
import { existsSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { app, safeStorage } from 'electron';

const file = () => path.join(app.getPath('userData'), 'secrets');

const save = async (text: string) =>
  writeFileSync(file(), await safeStorage.encryptStringAsync(text), {
    mode: 0o600
  });

/** Makes and saves a new one, which reads none of the keys saved before it. */
const create = async (): Promise<string> => {
  const value = randomBytes(32).toString('base64url');

  await save(JSON.stringify({ CIPHER_SECRET: value }));

  return value;
};

const get = async (): Promise<string> => {
  if (!existsSync(file())) return create();

  const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(
    readFileSync(file())
  );

  if (shouldReEncrypt) await save(result);

  return JSON.parse(result).CIPHER_SECRET;
};

/** What the saved keys are encrypted with, made on the first launch and itself encrypted with the system's keychain. */
export const secret = { get, create };
