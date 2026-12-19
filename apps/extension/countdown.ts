// Use a deadline so a late timer in a background tab doesn't add extra ticks.
export function countdown(
  signal: AbortSignal,
  display: (seconds: number) => void,
): Promise<boolean> {
  const deadline = performance.now() + 3000;
  return new Promise((resolve) => {
    let timer: number;
    function finish(completed: boolean) {
      window.clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      resolve(completed);
    }
    const cancel = () => finish(false);
    function advance() {
      if (signal.aborted) return cancel();
      const remaining = deadline - performance.now();
      if (remaining <= 0) return finish(true);
      const seconds = Math.ceil(remaining / 1000);
      display(seconds);
      timer = window.setTimeout(advance, remaining - (seconds - 1) * 1000);
    }
    signal.addEventListener("abort", cancel, { once: true });
    advance();
  });
}
