import Link from "next/link";

export default function TopBar({ right, home = "/" }: { right?: React.ReactNode; home?: string }) {
  return (
    <header className="topbar">
      <Link href={home} className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icone.png" alt="" />
        <span>
          Louppe <b>Games</b>
        </span>
      </Link>
      <div className="row">{right}</div>
    </header>
  );
}
