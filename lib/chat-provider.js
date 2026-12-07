export function getChatProvider() {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) {
    return {
      name: "Groq",
      apiKey: groqKey,
      baseURL: "https://api.groq.com/openai/v1",
      model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b",
      instructionRole: "system",
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    return {
      name: "OpenAI",
      apiKey: openaiKey,
      model: process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
      instructionRole: "developer",
      options: { store: false },
    };
  }

  return null;
}
