import OpenAI from "openai";
import { setTimeout as delay } from "node:timers/promises";
import { getChatProvider } from "@/lib/chat-provider";
import { MAX_HISTORY_MESSAGES, MAX_PROMPT_LENGTH, personas } from "@/lib/personas";

export const runtime = "nodejs";

function errorResponse(message, status) {
  return Response.json({ error: message }, { status });
}

async function* demoReply(persona, signal) {
  const reply = "This is a sample response from the " + persona.name + " persona.\n\n" + persona.sample;
  for (const part of reply.match(/\S+\s*|\s+/g)) {
    await delay(28, undefined, { signal });
    yield part;
  }
}

async function* modelReply(stream) {
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta;
    const text = delta?.content ?? delta?.refusal;
    if (text) yield text;
  }
}

function getStatusMessage(error, provider) {
  if (error.status === 401 || error.status === 403) {
    return provider + " rejected the API credentials. Check the server’s key and model access.";
  }
  if (error.status === 429) {
    return provider + " returned a rate or quota limit. Check your API usage and try again.";
  }
  return "The AI service could not answer. Try sending your message again.";
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse("Send a valid JSON request.", 400);
  }

  const { persona: personaId, messages } = body ?? {};
  const persona = personas.find(({ id }) => id === personaId);

  if (!persona || !Array.isArray(messages) || !messages.length || messages.length > MAX_HISTORY_MESSAGES) {
    return errorResponse("Choose a persona and provide a valid conversation.", 400);
  }

  for (const message of messages) {
    const { role, content } = message ?? {};
    const limit = role === "user" ? MAX_PROMPT_LENGTH : 64000;
    if (
      (role !== "user" && role !== "assistant") ||
      typeof content !== "string" ||
      !content.trim() ||
      content.length > limit
    ) {
      return errorResponse("The conversation contains an invalid message.", 400);
    }
  }
  if (messages.at(-1).role !== "user") {
    return errorResponse("The last message must be a user message.", 400);
  }

  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const provider = getChatProvider();
  let reply;
  try {
    if (provider) {
      const client = new OpenAI({
        apiKey: provider.apiKey,
        baseURL: provider.baseURL,
        timeout: 60000,
        maxRetries: 0,
      });
      const completion = await client.chat.completions.create({
        model: provider.model,
        messages: [
          { role: provider.instructionRole, content: persona.instruction + " Use Markdown when it improves readability." },
          ...messages.map(({ role, content }) => ({ role, content })),
        ],
        max_completion_tokens: 2800,
        stream: true,
        ...provider.options,
      }, { signal });
      reply = modelReply(completion);
    } else {
      reply = demoReply(persona, signal);
    }
  } catch (error) {
    return errorResponse(getStatusMessage(error, provider?.name ?? "The AI provider"), error.status === 429 ? 429 : 502);
  }

  const encoder = new TextEncoder();
  let cancelled = false;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        const { done, value } = await reply.next();
        if (cancelled) return;
        if (signal.aborted) {
          controller.close();
          return;
        }
        controller.enqueue(encoder.encode(JSON.stringify(done ? { done: true } : { delta: value }) + "\n"));
        if (done) controller.close();
      } catch {
        if (cancelled) return;
        if (!signal.aborted) {
          controller.enqueue(encoder.encode(JSON.stringify({ error: "The response was interrupted. Try again." }) + "\n"));
        }
        controller.close();
      }
    },
    async cancel() {
      cancelled = true;
      abort.abort();
      await reply.return();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
