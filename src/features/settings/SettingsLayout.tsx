import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface SettingsSectionProps {
  id: string;
  title: string;
  /** Marks the one section whose actions can't be undone. */
  danger?: boolean;
  icon?: LucideIcon;
  /** A line under the title about the whole group. */
  description?: ReactNode;
  children: ReactNode;
}

/**
 * A titled group of settings rows between hairlines. The danger section is
 * the only one in a frame, outlined in red, so it can't be mistaken for the rest.
 */
export function SettingsSection({
  id,
  title,
  danger = false,
  icon: Icon,
  description,
  children,
}: SettingsSectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={danger ? 'rounded-xl border border-negative/40 px-4 pt-4 sm:px-5' : undefined}
    >
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold">
        {Icon && (
          <Icon
            aria-hidden="true"
            className={`size-5 shrink-0 ${danger ? 'text-negative' : 'text-muted-foreground'}`}
          />
        )}
        {title}
      </h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className={`mt-2 divide-y divide-border ${danger ? '' : 'border-y border-border'}`}>
        {children}
      </div>
    </section>
  );
}

interface SettingRowProps {
  title: string;
  description: ReactNode;
  /** Extra detail under the description, e.g. a status line. */
  detail?: ReactNode;
  /** The row's control or buttons: beside the text from 640px, under it on phones. */
  children: ReactNode;
}

/** One setting: what it is on the left, how to change it on the right. */
export function SettingRow({ title, description, detail, children }: SettingRowProps) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
      <div className="min-w-0 max-w-prose">
        <h3 className="font-medium">{title}</h3>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        {detail}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </div>
  );
}
