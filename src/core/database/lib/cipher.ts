import * as crypto from 'crypto';

import { config } from '@/core/config';

const algorithm = 'aes-256-gcm' as const;
const ivLength = 12;
const tagLength = 16;

const key = () => crypto.createHash('sha256').update(config.secret).digest();

const encrypt = (text: string): string => {
  const iv = crypto.randomBytes(ivLength);
  const cipher = crypto.createCipheriv(algorithm, key(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final()
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ciphertext]).toString('base64');
};

const decrypt = (value: string): string => {
  const buffer = Buffer.from(value, 'base64');
  const iv = buffer.subarray(0, ivLength);
  const tag = buffer.subarray(ivLength, ivLength + tagLength);
  const data = buffer.subarray(ivLength + tagLength);
  const decipher = crypto.createDecipheriv(algorithm, key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    'utf8'
  );
};

export const cipher = { encrypt, decrypt };
