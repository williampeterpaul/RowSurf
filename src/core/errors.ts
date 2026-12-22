import { TRPCError } from '@trpc/server';

export class BadRequest extends TRPCError {
  constructor(message?: string) {
    super({ code: 'BAD_REQUEST', message });
  }
}

/** "Table abc not found", for the entity and id named. */
export class NotFound extends TRPCError {
  constructor(entity: string, id: string | number) {
    super({ code: 'NOT_FOUND', message: `${entity} ${id} not found` });
  }
}

export class Conflict extends TRPCError {
  constructor(message?: string) {
    super({ code: 'CONFLICT', message });
  }
}

export class TooManyRequests extends TRPCError {
  readonly retryAfter?: number;

  constructor(message?: string, retryAfter?: number) {
    super({ code: 'TOO_MANY_REQUESTS', message });
    this.retryAfter = retryAfter;
  }
}

export class Unprocessable extends TRPCError {
  constructor(message?: string) {
    super({ code: 'UNPROCESSABLE_CONTENT', message });
  }
}
