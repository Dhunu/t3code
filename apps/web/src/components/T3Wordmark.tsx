import type { SVGProps } from "react";

/** Forge's mark (lines of code, one being worked on); the name is kept so upstream call sites merge cleanly. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="262 270 500 492" xmlns="http://www.w3.org/2000/svg">
      <g fill="currentColor">
        <rect x="276" y="282" width="300" height="48" rx="24" opacity=".4" />
        <rect x="352" y="366" width="250" height="48" rx="24" />
        <rect x="352" y="450" width="396" height="48" rx="24" className="fill-forge-ember" />
        <rect x="428" y="534" width="220" height="48" rx="24" opacity=".4" />
        <rect x="352" y="618" width="282" height="48" rx="24" />
        <rect x="276" y="702" width="150" height="48" rx="24" opacity=".4" />
      </g>
    </svg>
  );
}
