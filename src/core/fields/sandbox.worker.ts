import { parentPort, type MessagePort } from 'worker_threads';
import {
  errors,
  newQuickJSWASMModuleFromVariant,
  Scope,
  shouldInterruptAfterDeadline,
  type QuickJSWASMModule
} from 'quickjs-emscripten-core';
import variant from '@jitl/quickjs-singlefile-cjs-release-sync';

type Message =
  | { port: MessagePort; task: 'compile'; source: string }
  | { port: MessagePort; task: 'run'; source: string; input: unknown };

if (!parentPort) throw new Error('sandbox worker requires parentPort');

const channel = parentPort;
const evaluationTimeMax = 500;
const memoryMax = 16 * 1024 * 1024;
const stackMax = 256 * 1024;

let quickjs: QuickJSWASMModule;

const toProgram = (source: string) => `(input) => {
  const value = (${source})(JSON.parse(input));

  if (typeof value === 'function' || typeof value === 'symbol')
    throw new TypeError('expected a value, received a ' + typeof value);

  const text = JSON.stringify(value ?? null);

  if (text === undefined)
    throw new TypeError('expected a value, received one with no JSON form');

  return text;
}`;

const createSandbox = (scope: Scope) => {
  const runtime = scope.manage(quickjs.newRuntime());

  runtime.setMemoryLimit(memoryMax);
  runtime.setMaxStackSize(stackMax);
  runtime.setInterruptHandler(
    shouldInterruptAfterDeadline(Date.now() + evaluationTimeMax)
  );

  return scope.manage(runtime.newContext());
};

const compile = (source: string) =>
  Scope.withScope((scope) => {
    const context = createSandbox(scope);

    scope.manage(
      context.unwrapResult(
        context.evalCode(toProgram(source), 'script', { compileOnly: true })
      )
    );

    return { value: null };
  });

const run = (source: string, input: unknown) =>
  Scope.withScope((scope) => {
    const context = createSandbox(scope);
    const handle = scope.manage(
      context.unwrapResult(context.evalCode(toProgram(source), 'script'))
    );
    const argument = scope.manage(context.newString(JSON.stringify(input)));
    const result = scope.manage(
      context.unwrapResult(
        context.callFunction(handle, context.undefined, argument)
      )
    );

    return { value: JSON.parse(context.getString(result)) };
  });

channel.on('message', (message: Message) => {
  try {
    message.port.postMessage(
      message.task === 'compile'
        ? compile(message.source)
        : run(message.source, message.input)
    );
  } catch (error) {
    if (!(error instanceof errors.QuickJSUnwrapError)) throw error;

    message.port.postMessage({ error: `${error.name}: ${error.message}` });
  }
});

newQuickJSWASMModuleFromVariant(variant).then((result) => {
  quickjs = result;
  channel.postMessage('ready');
});
