import Link from "next/link";

/** One of the dashboard's numbers, as a small tile that opens its page. */
export default function DashboardItem({
  name,
  value,
  icon,
  href,
}: {
  name: string;
  value: number;
  icon: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      title={name}
      className="flex flex-1 sm:flex-none items-center justify-center gap-1.5 h-9 px-1.5 sm:px-3 rounded-lg border border-neutral-content bg-gradient-to-tr from-neutral-content/70 to-50% to-base-200 hover:border-primary/50 duration-100 text-sm whitespace-nowrap"
    >
      <i className={`${icon} text-primary text-lg leading-none`}></i>
      <span className="text-primary font-semibold">
        {(value || 0).toLocaleString()}
      </span>
      {/* No room for it on a phone, where it is only read out */}
      <span className="sr-only sm:not-sr-only text-neutral">{name}</span>
    </Link>
  );
}
