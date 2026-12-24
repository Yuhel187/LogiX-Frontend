import { Loader2 } from "lucide-react";

export default function ChatLoading() {
  return (
    <div className="flex h-dvh w-full items-center justify-center bg-background text-foreground">
      <Loader2
        aria-hidden="true"
        className="size-7 animate-spin text-primary"
      />
    </div>
  );
}
