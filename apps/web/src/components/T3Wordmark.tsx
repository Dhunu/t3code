import type { SVGProps } from "react";

/** Forge's mark (threads merging into one stem); the name is kept so upstream call sites merge cleanly. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="300 200 424 640" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" strokeLinecap="round" strokeWidth="84">
        <path d="M512 790 V380" stroke="currentColor" />
        <path d="M512 600 C512 500 372 470 372 370" stroke="currentColor" strokeOpacity=".38" />
        <path d="M512 600 C512 500 652 470 652 370" stroke="currentColor" strokeOpacity=".38" />
      </g>
      <circle cx="512" cy="300" r="88" fill="var(--color-primary)" />
    </svg>
  );
}
