/** The brand mark: two slopes and the signal between them. */
export const mark = `
  <svg class="mark" viewBox="0 0 64 64" aria-hidden="true">
    <g fill="none" stroke="currentColor" stroke-width="6.4" stroke-linecap="round">
      <path d="M8 48 24 16l4.48 8.96" /><path d="M35.52 24.96 40 16l16 32" />
    </g>
    <circle cx="32" cy="32" r="5.6" fill="var(--amber)" />
  </svg>`;

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function lamps(solved: number): string {
  return `<span class="lamps" role="img" aria-label="${solved} of 2 stars">${[1, 2].map((n) => `<i class="${n <= solved ? "on" : ""}"></i>`).join("")}</span>`;
}
