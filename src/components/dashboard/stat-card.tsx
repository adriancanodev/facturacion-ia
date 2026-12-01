import Link from "next/link";

type StatCardProps = {
  label: string;
  value: string;
  detail: string;
  link?: { href: string; text: string; ariaLabel: string };
  highlighted?: boolean;
};

const BASE_CLASS_NAME = "flex flex-col gap-1 rounded-lg border p-4";
const DEFAULT_CLASS_NAME = "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";
const HIGHLIGHTED_CLASS_NAME =
  "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200";

const linkClassName =
  "mt-2 self-start text-sm font-medium underline underline-offset-2 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100";

export function StatCard({ label, value, detail, link, highlighted = false }: StatCardProps) {
  const toneClassName = highlighted ? HIGHLIGHTED_CLASS_NAME : DEFAULT_CLASS_NAME;
  const mutedClassName = highlighted
    ? "text-red-900 dark:text-red-200"
    : "text-zinc-600 dark:text-zinc-400";
  const valueClassName = highlighted
    ? "text-red-900 dark:text-red-100"
    : "text-zinc-900 dark:text-zinc-50";

  return (
    <div className={`${BASE_CLASS_NAME} ${toneClassName}`}>
      <dt className={`text-sm font-medium ${mutedClassName}`}>{label}</dt>
      <dd className={`text-2xl font-semibold tracking-tight tabular-nums ${valueClassName}`}>
        {value}
      </dd>
      <dd className={`text-sm ${mutedClassName}`}>{detail}</dd>
      {link ? (
        <dd className="flex">
          <Link
            href={link.href}
            aria-label={link.ariaLabel}
            className={`${linkClassName} ${valueClassName}`}
          >
            {link.text}
          </Link>
        </dd>
      ) : null}
    </div>
  );
}
