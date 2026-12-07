# Relay · AI Chat

A Next.js and Tailwind CSS chatbot written in JavaScript. It streams replies from OpenAI Chat Completions and renders Markdown with syntax-highlighted code and a copy button.

## 1. Start the project

Use Node.js 22 or 24. From this folder, run:

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The default demo mode streams a fixed sample for each persona. Select **Write some code** to try code highlighting and **Copy code**.

## 2. Try the chat interface

The sidebar offers four personas: Everyday assistant, Developer, Study coach, and Writing partner. Select a persona and send a message. Enter sends, Shift + Enter inserts a line break, and the square button stops an active response. The current conversation stays in memory until you refresh the page or start a new chat.

## 3. Switch to live AI

Copy `.env.example` to `.env.local` and fill in your key from the [OpenAI API keys page](https://platform.openai.com/api-keys):

```dotenv
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4.1-mini
```

Restart the dev server after editing the file. The API key is read only by the server. The model and key must be available to your OpenAI API project.

## 4. Follow the request from UI to model and back

| File | Responsibility |
| --- | --- |
| `app/chat.js` | Tracks the current persona, conversation, and draft. Sends recent messages and updates the assistant bubble as text arrives. Renders Markdown and copyable code blocks. |
| `app/api/chat/route.js` | Validates the request, applies the selected persona's instructions, and streams text from the Chat Completions API into newline-delimited JSON events. |
| `lib/read-reply.js` | Reads the stream and buffers partial lines, so an event can span more than one network chunk. |
| `lib/personas.js` | Defines the personas, their instructions, and demo samples. |

For a production check, run `npm run lint` and `npm run build`.
