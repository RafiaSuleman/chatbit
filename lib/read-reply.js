export async function readReply(response, onDelta) {
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || "The chat service is unavailable. Try again.");
  }
  if (!response.body) throw new Error("The chat service returned an empty response.");

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.done) return;
        if (typeof event.delta === "string") onDelta(event.delta);
      }
    }

    throw new Error("The response ended unexpectedly. Try again.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
