"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Popover, PopoverContent } from "@/components/ui/popover";
import AskAnythingTrigger from "./AskAnythingTrigger";
import AssistantHeader from "./AssistantHeader";
import AssistantHero from "./AssistantHero";
import AssistantSuggestionItem from "./AssistantSuggestionItem";
import AssistantInputBar from "./AssistantInputBar";
import AssistantAnswer from "./AssistantAnswer";
import { useAssistantStore } from "@/store/useAssistantStore";
import { useAskAssistant, useAssistantSuggestions, useAssistantStatus, useResetAssistant } from "@/hooks/assistant";

export default function AskAnythingPopover() {
  const { data: status } = useAssistantStatus();
  return status?.enabled ? <Conversation /> : null;
}
function Conversation() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const context = useMemo(() => (pathname.replace(/^\/dashboard\/?/, "").split("/")[0] || "Dashboard")
    .split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "), [pathname]);
  const { message, setMessage, turns } = useAssistantStore();
  const ask = useAskAssistant();
  const reset = useResetAssistant();
  const { data: starters } = useAssistantSuggestions(context, open);
  const end = useRef(null);
  useEffect(() => {
    if (open) end.current?.scrollIntoView({ block: "end" });
  }, [turns, ask.isPending, open]);
  useEffect(() => {
    const onKey = e => { if ((e.metaKey || e.ctrlKey) && e.key?.toLowerCase() === "k") { e.preventDefault(); setOpen(prev => !prev); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const send = text => { const question = text?.trim(); if (question && !ask.isPending && !reset.isPending) ask.mutate({ question, context }); };
  return <Popover open={open} onOpenChange={setOpen}>
    <AskAnythingTrigger />
    <PopoverContent side="bottom" align="end" sideOffset={12}
      className="w-[calc(100vw-2rem)] sm:w-[440px] max-h-[calc(100dvh-6rem)] flex flex-col gap-0 overflow-hidden rounded-md p-0 z-50 shadow-xl">
      <AssistantHeader context={context} hasTurns={turns.length > 0} resetDisabled={ask.isPending || reset.isPending}
        onReset={() => reset.mutate()} onClose={() => setOpen(false)} />
      <div role="log" aria-live="polite" className="min-h-0 overflow-y-auto max-h-[380px] flex flex-col gap-4 p-4 w-full bg-secondary/30">
        {turns.length === 0 && <>
          <AssistantHero subtitle="Ask about your records or CRM workflows." />
          {(starters?.suggestions ?? []).map(s => <AssistantSuggestionItem key={s} suggestion={s} onClick={send} />)}
        </>}
        {turns.map(turn => <div key={turn.id} className="flex flex-col gap-2 text-xs leading-relaxed break-words">
          <div className="self-end max-w-[85%] bg-sidebar text-white px-3 py-2 rounded-md">{turn.question}</div>
          {turn.reply && <div className="bg-background border border-border rounded-md p-3">
            <AssistantAnswer text={turn.reply.answer} />
            {turn.reply.tools?.length > 0 && <p className="text-muted-foreground mt-2">Looked at: {turn.reply.tools.map(name => name.replace(/^(list_|find_)/, "").replaceAll("_", " ")).join(", ")}</p>}
          </div>}
          {turn.error && <p role="alert" className="text-destructive">{turn.error}</p>}
        </div>)}
        {ask.isPending && <p role="status" className="text-xs text-muted-foreground">Thinking…</p>}
        {reset.error && <p role="alert" className="text-destructive">{reset.error.message}</p>}
        <div ref={end} />
      </div>
      <AssistantInputBar message={message} setMessage={setMessage} onSubmit={send} />
    </PopoverContent>
  </Popover>;
}
