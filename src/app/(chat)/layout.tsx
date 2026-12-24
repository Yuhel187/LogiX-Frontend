import { Suspense, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { ChatAuthGuard } from "@/features/chat/components/chat-auth-guard";
import { CopilotChatProvider } from "@/features/chat/components/copilot-chat-provider";

function ChatRouteFallback() {
  return (
    <div className="flex h-dvh w-full items-center justify-center bg-background text-foreground">
      <Loader2
        aria-hidden="true"
        className="size-7 animate-spin text-primary"
      />
    </div>
  );
}

export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ChatRouteFallback />}>
      <ChatAuthGuard>
        <CopilotChatProvider>{children}</CopilotChatProvider>
      </ChatAuthGuard>
    </Suspense>
  );
}
