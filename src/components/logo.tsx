export function Logo({ style }: { style?: React.CSSProperties }) {
  return (
    <a className="logo" href="/" style={style}>
      <svg viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <path d="M3 9h20v14H3z" fill="currentColor" />
        <path d="M6 1.500 25 .5l.3 5L6.300 6.500z" fill="currentColor" />
      </svg>
      Snipbond
    </a>
  );
}
