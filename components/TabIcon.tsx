// The tab bar's five icons, drawn in parts so each can move in its own way when its tab opens (globals.css, "tab icons").
// At rest they are the same shapes as in Icon.tsx.
const art = {
  home: (
    <>
      <path className="ti-house" d="M12 4l7.8 6.6V19a.8.8 0 01-.8.8h-4v-5.3a1 1 0 00-1-1h-4a1 1 0 00-1 1v5.3H5a.8.8 0 01-.8-.8v-8.4z" />
      <path className="ti-roof" fill="none" d="M4.2 10.6L12 4l7.8 6.6" />
    </>
  ),
  grid: (
    <g className="ti-grid">
      {["M5 5h4.5v4.5H5z", "M14.5 5H19v4.5h-4.5z", "M14.5 14.5H19V19h-4.5z", "M5 14.5h4.5V19H5z"].map((d) => <path key={d} d={d} />)}
    </g>
  ),
  library: (
    <>
      <path className="ti-sleeve ti-late" d="M8.5 3h7v.1h-7z" />
      <path className="ti-sleeve" d="M6.8 6.4h10.4v.1H6.8z" />
      <path className="ti-box" d="M5.5 10.2h13v9h-13z" />
    </>
  ),
  search: <path className="ti-lens" fill="none" d="M10.5 17.5a7 7 0 100-14 7 7 0 000 14zM15.6 15.6L21 21" />,
  radio: (
    <g fill="none">
      <path className="ti-dot" d="M12 11.2a.8.8 0 100 1.6.8.8 0 000-1.6z" />
      <path className="ti-wave" d="M8.6 8.6a4.8 4.8 0 000 6.8M15.4 8.6a4.8 4.8 0 010 6.8" />
      <path className="ti-wave ti-late" d="M5.6 5.6a9 9 0 000 12.8M18.4 5.6a9 9 0 010 12.8" />
    </g>
  ),
};

export type TabIconName = keyof typeof art;

export function TabIcon({ name, on, className }: { name: TabIconName; on: boolean; className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" overflow="visible" className={`${on ? "ti-on" : ""} ${className}`} aria-hidden>
      {art[name]}
    </svg>
  );
}
