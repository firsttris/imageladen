/** A small turning ring inside a busy button; the status line next to it says what happens */
export const Spinner = () => (
  <span
    aria-hidden="true"
    className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
  />
);
