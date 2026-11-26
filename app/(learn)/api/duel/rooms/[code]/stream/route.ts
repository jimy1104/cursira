import { DuelError, connectDuel } from '../../../_lib/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Server-Sent Events: one `data:` JSON DuelView per state change, plus a
 * comment heartbeat every 15 s so proxies (Azure ARR) keep the socket open.
 * Query: ?playerId=…&token=… (omit to spectate).
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const url = new URL(request.url);
  const playerId = url.searchParams.get('playerId');
  const token = url.searchParams.get('token');
  const encoder = new TextEncoder();

  let cleanup: (() => void) | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let closed = false;

  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(heartbeat);
    cleanup?.();
  };

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          close();
        }
      };
      write('retry: 2000\n\n');
      try {
        cleanup = await connectDuel(code, playerId, token, (payload) =>
          write(`data: ${payload}\n\n`),
        );
      } catch (error) {
        const message = error instanceof DuelError ? error.message : 'Stream failed';
        write(`event: fatal\ndata: ${JSON.stringify({ error: message })}\n\n`);
        closed = true;
        controller.close();
        return;
      }
      if (closed) cleanup?.();
      heartbeat = setInterval(() => write(': ping\n\n'), 15_000);
      request.signal.addEventListener('abort', () => {
        close();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      });
    },
    cancel() {
      close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      // Prevent Next's gzip from buffering the stream.
      'Content-Encoding': 'none',
    },
  });
}
