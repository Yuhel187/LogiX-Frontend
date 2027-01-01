"use client";

import * as React from "react";

const CHAT_TEXTAREA_SELECTOR =
  '[data-copilot-chat-root] [data-testid="copilot-chat-textarea"], [data-copilot-chat-root] textarea, [data-testid="copilot-chat-input"] textarea';
const CHAT_SEND_BUTTON_SELECTOR =
  '[data-testid="copilot-send-button"], button[type="submit"]';

interface ChatActionsContextType {
  sendMessage: (text: string) => void;
  registerChatInput: (textarea: HTMLTextAreaElement | null) => void;
}

const ChatActionsContext = React.createContext<ChatActionsContextType | null>(
  null,
);

export function ChatActionsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const chatInputRef = React.useRef<HTMLTextAreaElement | null>(null);

  const sendMessage = React.useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const registeredInput = chatInputRef.current;
    const textarea = registeredInput?.isConnected
      ? registeredInput
      : document.querySelector<HTMLTextAreaElement>(CHAT_TEXTAREA_SELECTOR);

    if (!textarea) return;

    chatInputRef.current = textarea;
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(textarea, trimmed);
    } else {
      textarea.value = trimmed;
    }

    textarea.dispatchEvent(new Event("input", { bubbles: true }));
    textarea.dispatchEvent(new Event("change", { bubbles: true }));
    textarea.focus();

    window.setTimeout(() => {
      const inputRoot = textarea.closest('[data-testid="copilot-chat-input"]');
      const chatRoot = textarea.closest("[data-copilot-chat-root]");
      const submitButton =
        inputRoot?.querySelector<HTMLButtonElement>(
          CHAT_SEND_BUTTON_SELECTOR,
        ) ??
        chatRoot?.querySelector<HTMLButtonElement>(
          CHAT_SEND_BUTTON_SELECTOR,
        ) ??
        null;

      if (submitButton && !submitButton.disabled) {
        submitButton.click();
        return;
      }

      textarea.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          shiftKey: false,
          bubbles: true,
          cancelable: true,
        }),
      );
      textarea.dispatchEvent(
        new KeyboardEvent("keyup", {
          key: "Enter",
          code: "Enter",
          keyCode: 13,
          which: 13,
          bubbles: true,
        }),
      );
    }, 120);
  }, []);

  const registerChatInput = React.useCallback(
    (textarea: HTMLTextAreaElement | null) => {
      chatInputRef.current = textarea;
    },
    [],
  );

  const value = React.useMemo(
    () => ({ sendMessage, registerChatInput }),
    [registerChatInput, sendMessage],
  );

  return (
    <ChatActionsContext.Provider value={value}>
      {children}
    </ChatActionsContext.Provider>
  );
}

export function useChatActions() {
  return React.useContext(ChatActionsContext);
}

export function useChatInputRegistration(
  rootRef?: React.RefObject<HTMLElement | null>,
) {
  const chatActions = useChatActions();

  React.useEffect(() => {
    if (!chatActions) return;

    const registerCurrentInput = () => {
      const root = rootRef?.current ?? document;
      const textarea = root.querySelector<HTMLTextAreaElement>(
        CHAT_TEXTAREA_SELECTOR,
      );
      if (textarea) {
        chatActions.registerChatInput(textarea);
      }
    };

    registerCurrentInput();
    const observer = new MutationObserver(registerCurrentInput);
    observer.observe(rootRef?.current ?? document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      chatActions.registerChatInput(null);
    };
  }, [chatActions, rootRef]);
}
