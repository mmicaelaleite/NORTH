import { Logo } from "./Logo";
import type { ChatMessage } from "./ConversationContext";

export function ConversationMessage({ message }: { message: ChatMessage }) {
  return message.role === "user" ? (
    <div className="flex justify-end" data-speaker="user">
      <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl bg-secondary px-5 py-3 text-base leading-7 text-foreground sm:max-w-[75%]">
        {message.text}
      </p>
    </div>
  ) : (
    <div className="flex items-start gap-3 sm:gap-4" data-speaker="north">
      <span className="mt-0.5 shrink-0"><Logo size={28} showWordmark={false} /></span>
      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-base leading-7 text-foreground">{message.text}</p>
    </div>
  );
}