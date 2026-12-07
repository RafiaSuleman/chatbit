import { getChatProvider } from "@/lib/chat-provider";
import Chat from "./chat";

export const dynamic = "force-dynamic";

export default function Home() {
  return <Chat isDemo={!getChatProvider()} />;
}
