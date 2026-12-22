// Dev-only, with scripts/bench/main.js, which evaluates it in the window after devalue, ahead of the page's own
// scripts: watches the store's socket and what each frame paints, then scrolls, jumps, searches, types and writes
// as a person would, and logs the result for main.js to collect.
//
// The grid draws on a canvas, so what a frame shows is worked out from what the store holds: the rows in
// the canvas's view are drawn with their values once the store holds them, and as loading until then.
/* global devalue */
// eslint-disable-next-line unused-imports/no-unused-vars -- main.js calls it
async function bench({ created, frequency }) {
  const ROW = 40;
  const HEADER = 38;

  const traffic = {
    /** Each row.ids subscription by id: when it went, when its first and last ids came, and how many there were. */
    queries: new Map(),
    /** Active cell.patches subscription ids. */
    patches: new Set(),
    /** When each row.read query went, by id. */
    requests: new Map(),
    /** Row requests' round trips, in ms. */
    fetches: [],
    /** When each message of changed cells came. */
    deltas: [],
    /** When ids came again for a query already answered, as writes changed them. */
    reruns: [],
    /** The rows the store holds, as its replies and drops say: each one's item, by row id. */
    held: new Map(),
    /** The same rows' ids by item, as the store drops rows by item. */
    items: new Map(),
    /** The bench's own requests waiting on their replies, by id. */
    waiting: new Map(),
    seq: 0,
    ids: new Int32Array(0),
    final: false,
    /** A column of the table, for the writes. */
    field: undefined,
    /** The store's socket, workspace and table it reads. */
    socket: undefined,
    workspace: undefined,
    table: undefined
  };

  /**
   * Where the grid is, in its own pixels: where the scroller last went, and where the canvas last drew. Glide draws
   * a scroll as React renders it, in a task of React's scheduler after the scroll event, so the canvas a frame
   * paints shows where the scroller was a frame before.
   */
  const grid = { top: 0, seen: 0, drawn: 0, scrolls: 0 };

  /** Waits on the canvas, each checked whenever what it shows may have changed. */
  const waits = new Set();

  const scroller = () => document.querySelector('.dvn-scroller');

  /** The grid's full height, as Glide sizes it: the header, the rows and the new row after them. */
  const total = () =>
    HEADER + (traffic.ids.length + (traffic.final ? 1 : 0)) * ROW;

  // Past the browser's tallest element, Glide maps the scroller to its rows in proportion on a far move and one to
  // one on a near one, as its InfiniteScroller does.
  const track = ({ target }) => {
    const element = scroller();

    if (target !== element) return;

    const top = element.scrollTop;
    const max = element.scrollHeight - element.clientHeight;
    const range = total() - element.clientHeight;
    const near = Math.abs(grid.top - top) <= 2000 && top !== 0 && top !== max;
    const position =
      max <= 0 || total() <= element.scrollHeight + 5
        ? top
        : near
        ? grid.seen + top - grid.top
        : Math.max(0, Math.min(1, top / max)) * range;

    grid.top = top;
    grid.seen = Math.max(0, Math.min(position, range));
    grid.scrolls++;
  };

  document.addEventListener('scroll', track, { capture: true });

  /** Moves the scroller to show `row` at the top, as the grid maps its offset. */
  const place = (row) => {
    const element = scroller();
    const max = element.scrollHeight - element.clientHeight;

    element.scrollTop = Math.min(
      max,
      (row * ROW * max) / (total() - element.clientHeight)
    );
  };

  /** The rows the canvas shows as the next frame paints it, how many of them it drew loading, and whether it's caught up with the scroller. */
  const view = () => {
    const element = scroller();

    if (!element || !traffic.ids.length) return undefined;

    const first = Math.floor(grid.drawn / ROW);
    const end = Math.min(
      traffic.ids.length,
      first +
        Math.ceil(
          (element.clientHeight - HEADER + grid.drawn - first * ROW) / ROW
        )
    );
    let loading = 0;

    for (let index = first; index < end; index++)
      if (!traffic.held.has(traffic.ids[index])) loading++;

    return { first, loading, current: grid.drawn === grid.seen };
  };

  const filled = () => {
    const shown = view();

    return !!shown && shown.current && !shown.loading;
  };

  const check = () => {
    for (const wait of waits) wait();
  };

  /** Takes in a message from the core, decoded by `time`. */
  const receive = (event, time) => {
    if (traffic.queries.has(event?.id) && event.result?.type === 'data') {
      const batch = event.result.data;
      const query = traffic.queries.get(event.id);

      if (query?.final !== undefined) traffic.reruns.push(time);
      else if (query) {
        query.first ??= time;
        if (batch.final)
          Object.assign(query, { final: time, count: batch.ids.length });
      }

      if (event.id >= traffic.seq)
        Object.assign(traffic, {
          seq: event.id,
          ids: batch.ids,
          final: batch.final
        });
    } else if (traffic.requests.has(event?.id)) {
      traffic.fetches.push(time - traffic.requests.get(event.id));
      traffic.requests.delete(event.id);

      // The bench's own reads don't reach the store.
      if (traffic.waiting.has(event.id)) {
        const done = traffic.waiting.get(event.id);
        traffic.waiting.delete(event.id);
        return done(event);
      }

      if (event.result?.type === 'data')
        for (const row of event.result.data ?? []) {
          traffic.held.set(Number(row.id), row.item.id);
          traffic.items.set(row.item.id, Number(row.id));
          traffic.field ??= row.cells.find(
            ({ value }) => typeof value === 'string'
          )?.field;
        }
    } else if (traffic.waiting.has(event?.id)) {
      const done = traffic.waiting.get(event.id);
      traffic.waiting.delete(event.id);
      done(event);
    } else if (traffic.patches.has(event?.id) && event.result?.type === 'data')
      traffic.deltas.push(time);
  };

  const send = WebSocket.prototype.send;
  const port = Object.getOwnPropertyDescriptor(
    MessagePort.prototype,
    'onmessage'
  );
  const socket = Object.getOwnPropertyDescriptor(
    WebSocket.prototype,
    'onmessage'
  );

  WebSocket.prototype.send = function (data) {
    const message = devalue.parse(data);

    if (
      message?.method === 'subscription' &&
      message.params?.path === 'row.ids'
    ) {
      traffic.queries.set(message.id, { sent: performance.now() });
      Object.assign(traffic, {
        socket: this,
        workspace: message.params.input?.workspace,
        table: message.params.input?.filters?.table
      });
    }
    if (
      message?.method === 'subscription' &&
      message.params?.path === 'cell.patches'
    )
      traffic.patches.add(message.id);
    if (message?.method === 'subscription.stop')
      traffic.patches.delete(message.id);
    if (message?.method === 'query' && message.params?.path === 'row.read') {
      traffic.requests.set(message.id, performance.now());
      Object.assign(traffic, {
        socket: this,
        workspace: message.params.input?.workspace,
        table: message.params.input?.table
      });
    }
    if (message?.method === 'mutation' && message.params?.path === 'row.drop')
      for (const item of message.params.input?.items ?? []) {
        traffic.held.delete(traffic.items.get(item));
        traffic.items.delete(item);
      }

    return send.call(this, data);
  };

  // React's scheduler runs its tasks off a channel's empty messages; by the end of one, a scroll is drawn.
  Object.defineProperty(MessagePort.prototype, 'onmessage', {
    ...port,
    set(listener) {
      port.set.call(
        this,
        typeof listener === 'function'
          ? (event) => {
              listener(event);
              if (event.data === null) grid.drawn = grid.seen;
              queueMicrotask(check);
            }
          : listener
      );
    }
  });

  // A store's message is drawn as it's handled, the rows it brings at once and new ids in the microtask React renders
  // them in. The bench decodes it again once the store has, and counts it in when it came and one decode later.
  Object.defineProperty(WebSocket.prototype, 'onmessage', {
    ...socket,
    set(listener) {
      socket.set.call(
        this,
        typeof listener === 'function'
          ? (event) => {
              const came = performance.now();

              listener(event);

              const started = performance.now();
              const message = devalue.parse(event.data);

              receive(message, came + performance.now() - started);
              queueMicrotask(check);
            }
          : listener
      );
    }
  });

  const round = (value) => Math.round(value * 10) / 10;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const percentile = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b);

    return sorted.length
      ? sorted[
          Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))
        ]
      : NaN;
  };
  const median = (values) => percentile(values, 50);
  // A frame longer than this missed the display's refresh: 25 ms at 60 Hz.
  const slow = 1500 / frequency;

  /** When the next frame began, once it has painted; 100 ms on if frames stop, so waits still end. */
  const frame = () =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(performance.now()), 100);

      requestAnimationFrame((time) => {
        clearTimeout(timer);
        setTimeout(() => resolve(time));
      });
    });

  const until = async (condition, timeout = 10000) => {
    const started = performance.now();

    while (!condition()) {
      if (performance.now() - started > timeout)
        throw new Error('timed out waiting');
      await frame();
    }
  };

  /** When the canvas first holds what `condition` asks of it, checked as each message is handled. */
  const when = (condition, timeout = 10000) =>
    new Promise((resolve, reject) => {
      const started = performance.now();
      const timer = setInterval(wait, 50);

      function wait() {
        if (condition()) {
          waits.delete(wait);
          clearInterval(timer);
          resolve(performance.now());
        } else if (performance.now() - started > timeout) {
          waits.delete(wait);
          clearInterval(timer);
          reject(new Error('timed out waiting on the canvas'));
        }
      }

      waits.add(wait);
      wait();
    });

  /** Scrolls at a steady speed for `duration` ms, counting what each frame painted. */
  const fling = (speed, duration) =>
    new Promise((resolve) => {
      const element = scroller();
      const start = element.scrollTop;
      const from = grid.seen;
      const fetched = traffic.fetches.length;
      const intervals = [];
      const frames = { loading: 0, repeated: 0 };
      let begin;
      let previous;
      let last;

      const step = (time) => {
        if (begin === undefined) begin = time;
        else intervals.push(time - previous);

        previous = time;

        // What this frame paints, and whether the canvas moved since the frame before, when it was behind.
        const canvas = view();

        if (canvas.loading) frames.loading++;
        if (last && !last.current && grid.drawn === last.drawn)
          frames.repeated++;
        last = { drawn: grid.drawn, current: canvas.current };

        if (time - begin >= duration) {
          const fetches = traffic.fetches.slice(fetched);

          return resolve({
            speed,
            from: Math.round(from / ROW),
            rows: Math.round((grid.seen - from) / ROW),
            frames: intervals.length,
            fps: round(intervals.length / ((previous - begin) / 1000)),
            p95: round(percentile(intervals, 95)),
            max: round(Math.max(...intervals)),
            dropped: intervals.filter((interval) => interval > slow).length,
            loading: frames.loading,
            repeated: frames.repeated,
            fetches: fetches.length,
            fetchP95: round(percentile(fetches, 95))
          });
        }

        element.scrollTop = start + (speed * (time - begin)) / 1000;
        requestAnimationFrame(step);
      };

      requestAnimationFrame(step);
    });

  /** Jumps to a row, and times the canvas holding the screen there filled, and the frame that paints it. */
  const jump = async (row) => {
    const { scrollTop } = scroller();
    const scrolls = grid.scrolls;
    const started = performance.now();

    place(row);

    const moved = scroller().scrollTop !== scrollTop;
    const drawn = await when(
      () => (!moved || grid.scrolls > scrolls) && filled()
    );
    const painted = await frame();

    return {
      row,
      ms: round(drawn - started),
      painted: round(Math.max(0, painted - started))
    };
  };

  const input = () => document.querySelector('input[aria-label="Search rows"]');

  const type = (text) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    ).set.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  };

  /** When the canvas first holds the rows of the latest query sent since `since`. */
  const shown = async (since) => {
    let seq;
    const time = await when(() => {
      seq = [...traffic.queries].findLast(
        ([, query]) => query.sent >= since
      )?.[0];

      return seq !== undefined && traffic.seq === seq && filled();
    });

    return { seq, time };
  };

  /** Searches for a term, and times its first screen and its full result. */
  const search = async (term) => {
    const started = performance.now();

    type(term);

    const { seq, time } = await shown(started);
    const query = traffic.queries.get(seq);

    await until(() => query.final !== undefined);

    return {
      term,
      count: query.count,
      firstScreen: round(Math.max(0, time - started)),
      firstIds: round(query.first - started),
      complete: round(query.final - started),
      queries: [...traffic.queries.values()].filter(
        (entry) => entry.sent >= started
      ).length
    };
  };

  /** Types a term a key at a time, and times the last key to its first screen. */
  const typing = async (term, gap) => {
    const intervals = [];
    let previous;
    let recording = true;
    let last;

    const record = (time) => {
      if (previous !== undefined) intervals.push(time - previous);
      previous = time;
      if (recording) requestAnimationFrame(record);
    };

    requestAnimationFrame(record);

    for (let index = 1; index <= term.length; index++) {
      if (index > 1) await sleep(gap);
      last = performance.now();
      type(term.slice(0, index));
    }

    const { seq, time } = await shown(last);
    const query = traffic.queries.get(seq);

    await until(() => query.final !== undefined);
    recording = false;

    return {
      term,
      gap,
      firstScreen: round(Math.max(0, time - last)),
      complete: round(query.final - last),
      dropped: intervals.filter((interval) => interval > slow).length,
      worst: round(Math.max(...intervals))
    };
  };

  /** Runs `measure` three times, each from a cleared search, and keeps the median of each number. */
  const repeat = async (measure) => {
    const runs = [];

    for (let index = 0; index < 3; index++) {
      await clear();
      await sleep(150);
      runs.push(await measure());
      await sleep(150);
    }

    const summary = { ...runs[0] };

    for (const [key, value] of Object.entries(summary))
      if (typeof value === 'number')
        summary[key] = median(runs.map((run) => run[key]));

    return { ...summary, runs };
  };

  const clear = async () => {
    if (!input().value) return;

    const started = performance.now();

    type('');
    await shown(started);
    await until(() => traffic.queries.get(traffic.seq).final !== undefined);
  };

  /** Writes values into the rows in view at `rate` a second while flinging, as a run would. */
  const writes = async (rate, speed, duration) => {
    const [, workspace, table] = location.pathname.match(
      /\/app\/([^/]+)\/tables\/([^/]+)/
    );
    const deltas = traffic.deltas.length;
    const reruns = traffic.reruns.length;
    const pending = [];
    let failed = 0;

    const write = () => {
      const top = Math.floor(grid.drawn / ROW);
      const item = traffic.held.get(
        traffic.ids[top + Math.floor(Math.random() * 15)]
      );

      if (!item) return;

      const id = 2e9 + pending.length;

      pending.push(
        new Promise((resolve) => {
          traffic.waiting.set(id, resolve);
          traffic.socket.send(
            devalue.stringify({
              id,
              method: 'mutation',
              params: {
                path: 'cell.update',
                input: {
                  workspace,
                  id: traffic.field,
                  table,
                  cells: [{ item, value: `Bench ${pending.length}` }]
                }
              }
            })
          );
        }).then((reply) => reply.error === undefined || failed++)
      );
    };

    const timer = setInterval(write, 1000 / rate);
    const result = await fling(speed, duration);

    clearInterval(timer);
    await Promise.all(pending);
    await sleep(500);

    const gaps = (times) =>
      times.slice(1).map((time, index) => time - times[index]);
    const delta = gaps(traffic.deltas.slice(deltas));
    const rerun = gaps(traffic.reruns.slice(reruns));

    return {
      ...result,
      writes: pending.length,
      failed,
      deltas: traffic.deltas.length - deltas,
      deltaGapMin: round(Math.min(...delta)),
      deltaGapMedian: round(median(delta)),
      reruns: traffic.reruns.length - reruns,
      rerunGapMin: round(Math.min(...rerun)),
      rerunGapMedian: round(median(rerun))
    };
  };

  /** Reads a screen of rows at random places, one read at a time with nothing else going on: the socket and the core alone. */
  const probe = async (times) => {
    const fetched = traffic.fetches.length;

    for (let index = 0; index < times; index++) {
      const id = 1e9 + index;
      const start = Math.floor(Math.random() * (traffic.ids.length - 100));

      await new Promise((resolve) => {
        traffic.waiting.set(id, resolve);
        traffic.socket.send(
          devalue.stringify({
            id,
            method: 'query',
            params: {
              path: 'row.read',
              input: {
                workspace: traffic.workspace,
                table: traffic.table,
                ids: Array.from(traffic.ids.subarray(start, start + 100))
              }
            }
          })
        );
      });
    }

    const fetches = traffic.fetches.slice(fetched);

    return {
      count: fetches.length,
      p50: round(percentile(fetches, 50)),
      p95: round(percentile(fetches, 95)),
      max: round(Math.max(...fetches))
    };
  };

  try {
    const drawn = await when(filled, 30000);
    const [first] = traffic.queries.values();
    const since = (time) => round(performance.timeOrigin + time - created);
    const startup = {
      // From the window's creation to the canvas first holding its rows.
      firstRows: since(drawn),
      page: round(performance.timeOrigin - created),
      query: since(first.sent),
      ids: since(first.first),
      // What the page fetched on the way, and when, for where the time goes.
      resources: performance
        .getEntriesByType('resource')
        .filter((entry) => entry.startTime < first.sent)
        .map(
          (entry) =>
            `${since(entry.startTime)}-${since(
              entry.responseEnd
            )} ${entry.name.replace(location.origin, '')}`
        )
    };

    await until(() => traffic.queries.get(traffic.seq).final !== undefined);
    await sleep(500);

    const count = traffic.ids.length;
    const flings = [];

    // The budgets' speeds, and on a faster display than 60 Hz, the speeds that move as far each frame as those do at 60 Hz.
    const speeds = [5000, 15000, 30000];
    const scaled = speeds.map((speed) => Math.round((speed * frequency) / 60));

    for (const [index, speed] of [
      ...new Set([...speeds, ...scaled].sort((a, b) => a - b))
    ].entries()) {
      await jump(2000 + index * 10000);
      await sleep(400);
      flings.push({
        ...(await fling(speed, 4000)),
        perFrame: round(speed / frequency)
      });
      await sleep(300);
    }

    // Dragging the scrollbar's thumb through the whole table in two seconds, so every frame lands on rows not read.
    await jump(0);
    await sleep(400);

    const element = scroller();
    const scrub = await fling(
      ((element.scrollHeight - element.clientHeight) * 0.95) / 2,
      2000
    );

    await sleep(300);

    const jumps = [];

    for (const at of [0.75, 0.05, 0.92, 0.42, 0.61, 0.2, 0.88, 0.33]) {
      jumps.push(await jump(Math.round(at * count)));
      await sleep(200);
    }

    await jump(0);

    const idle = await probe(200);
    const searches = [];

    for (const term of ['in', 'ingrid'])
      searches.push(await repeat(() => search(term)));

    const typed = await repeat(() => typing('ingrid', 120));

    await clear();
    await search('in');
    await jump(10000);
    await sleep(400);

    const written = await writes(200, 15000, 4000);

    await clear();

    console.log(
      `[bench:result] ${JSON.stringify({
        when: new Date().toISOString(),
        frequency,
        window: {
          width: innerWidth,
          height: innerHeight,
          dpr: devicePixelRatio
        },
        count,
        startup,
        flings,
        scrub,
        jumps,
        jumpMedian: median(jumps.map((entry) => entry.ms)),
        jumpMax: Math.max(...jumps.map((entry) => entry.ms)),
        jumpPaintedMedian: median(jumps.map((entry) => entry.painted)),
        jumpPaintedMax: Math.max(...jumps.map((entry) => entry.painted)),
        searches,
        typing: typed,
        writes: written,
        fetch: idle,
        fetches: {
          count: traffic.fetches.length,
          p50: round(percentile(traffic.fetches, 50)),
          p95: round(percentile(traffic.fetches, 95)),
          max: round(Math.max(...traffic.fetches))
        }
      })}`
    );
  } catch (error) {
    console.log(`[bench:error] ${error.stack}`);
  }
}
