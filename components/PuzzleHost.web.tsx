import { useEffect, useRef } from "react";
import page from "../generated/puzzlePage.json";
import { receive, disconnect } from "../domain/scrambles/bridge";

export function PuzzleHost() {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const frame = ref.current!;
    const listener = (e: MessageEvent) => {
      if (e.source === frame.contentWindow)
        receive(e.data, (m) => frame.contentWindow?.postMessage(m, "*"));
    };
    window.addEventListener("message", listener);
    frame.srcdoc = page.html;
    return () => {
      window.removeEventListener("message", listener);
      disconnect();
    };
  }, []);
  return (
    <iframe
      title="Puzzle engine"
      aria-hidden
      tabIndex={-1}
      style={{ display: "none" }}
      ref={ref}
    />
  );
}
