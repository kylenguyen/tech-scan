import { useEffect, useRef, useState, type JSX } from "react";
import { Button } from "./ui";

export function CopyButton(props: { text: string; label: string }): JSX.Element {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, []);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(props.text);
      setStatus("Copied");
    } catch {
      setStatus("Could not copy. Select the text instead.");
    }
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus(""), 4000);
  }

  return (
    <span className="ts-copy">
      <Button variant="primary" aria-label={props.label} onClick={() => void copy()}>
        Copy for email
      </Button>
      <span role="status">{status}</span>
    </span>
  );
}
