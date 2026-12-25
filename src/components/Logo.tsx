/** Mark and wordmark as paths, so they stay crisp at any size and need no font. Keep the mark in sync with app/icon.svg. */
export default function Logo() {
  return (
    <>
      <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill="#f0b90b" />
        <path d="M16 4C16 4 6.5 13.8 6.5 19.5a9.5 9.5 0 0 0 19 0C25.5 13.8 16 4 16 4Z" fill="#14110a" />
        <path d="M12.5 16h7l-7 7.5h7" fill="none" stroke="#f0b90b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <svg className="logo-word" viewBox="0 0 86 26" role="img" aria-label="zkDrop">
        <g fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
          <path stroke="#f0b90b" d="M2 8h8L2 18h8M15 3v15M23 8l-8 7M18.5 12l5 6" />
          <path stroke="currentColor" d="M30 3v15h4c5 0 8-3 8-7.5S39 3 34 3ZM48 8v10M48 12.5C48.5 9.5 50.5 8 54 8M73 8v16" />
          <circle stroke="currentColor" cx="63" cy="13" r="5" />
          <circle stroke="currentColor" cx="78" cy="13" r="5" />
        </g>
      </svg>
    </>
  );
}
