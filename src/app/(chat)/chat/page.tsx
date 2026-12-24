import type { Metadata } from "next";
import { LogixFullPageChat } from "@/features/chat/components/logix-full-page-chat";

export const metadata: Metadata = {
  title: "LogiX Copilot",
  description:
    "Trợ lý AI toàn màn hình cho vận hành kho bãi, đơn hàng và logistics trên nền tảng LogiX.",
};

export default function ChatPage() {
  return <LogixFullPageChat />;
}
