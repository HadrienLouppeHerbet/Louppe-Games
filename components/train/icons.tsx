const Icon = ({ d, size = 22, w = 3 }: { d: string; size?: number | string; w?: number }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
export const Tick = () => <Icon d="M5 12.5l4.5 4.5L19 7.5" size="1em" w={4.5} />;
export const Back = () => <Icon d="M15 5l-7 7 7 7" />;
export const Gear = () => <Icon d="M4 7h9M17 7h3M4 17h3M11 17h9M15 7m-2.2 0a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0M9 17m-2.200 0a2.200 2.200 0 1 0 4.400 0 2.200 2.200 0 1 0-4.400 0" />;
export const Time = ({ paused }: { paused?: boolean }) => <Icon d={paused ? "M8 5v14M16 5v14" : "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 9v4l3 2M9 2h6"} size="1em" />;
