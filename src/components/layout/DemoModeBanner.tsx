import { FlaskConical } from 'lucide-react';
import { useDemoModeActions } from '../../hooks/useDemoModeActions';

/**
 * Shown on every page in demo mode, so fictional figures are never taken for
 * anyone's real finances, with a one-step way back to your own data.
 */
export function DemoModeBanner() {
  const { demoOn, turnOffDemo } = useDemoModeActions();
  if (!demoOn) return null;

  return (
    <section
      aria-label="Demo mode notice"
      className="mb-5 flex flex-col gap-3 rounded-lg border border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <FlaskConical aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent" />
        <span>
          <span className="font-medium text-foreground">
            You’re exploring PencePlot with fictional data.
          </span>{' '}
          It’s kept apart from your own records, and changes here stay in the demo.
        </span>
      </p>
      <button
        type="button"
        onClick={turnOffDemo}
        className="shrink-0 self-start rounded-md text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:self-auto"
      >
        Switch to my data
      </button>
    </section>
  );
}
