/** Lê eventos SSE sem depender de um SDK específico de provedor. */
export async function readSse(
  body: ReadableStream<Uint8Array>,
  onEvent: (payload: Record<string, unknown>) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const dispatch = (block: string) => {
    const dataLines = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim());

    if (dataLines.length === 0) return;
    const data = dataLines.join("\n");
    if (!data || data === "[DONE]") return;

    try {
      const parsed: unknown = JSON.parse(data);
      if (parsed && typeof parsed === "object") onEvent(parsed as Record<string, unknown>);
    } catch {
      // Um evento incompleto/desconhecido não deve derrubar a leitura do stream.
    }
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) dispatch(block);
    }

    buffer += decoder.decode();
    if (buffer.trim()) dispatch(buffer);
  } finally {
    reader.releaseLock();
  }
}
