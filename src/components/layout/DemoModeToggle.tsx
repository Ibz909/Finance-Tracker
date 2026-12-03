import { FlaskConical } from 'lucide-react';
import { useDemoModeActions } from '../../hooks/useDemoModeActions';

/**
 * Top-bar switch between your own data and the fictional demo. The two are
 * stored separately, so switching never changes either set of records.
 */
export function DemoModeToggle() {
  const { demoOn, turnOnDemo, turnOffDemo } = useDemoModeActions();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={demoOn}
      data-restore-focus="demo-mode-switch"
      // The visible "On"/"Off" is the switch's state, which aria-checked
      // already announces, so the name is just the label.
      aria-label="Demo mode"
      title={demoOn ? 'Switch to your own data' : 'Explore with fictional demo data'}
      onClick={demoOn ? turnOffDemo : turnOnDemo}
      className={`inline-flex h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors duration-150 hover:bg-muted sm:h-9 ${
        demoOn ? 'border-input-border text-foreground' : 'border-border text-muted-foreground'
      }`}
    >
      <FlaskConical
        aria-hidden="true"
        className={`size-4 shrink-0 ${demoOn ? 'text-accent' : ''}`}
      />
      {/* Phones show just the icon and state, to fit beside the title. */}
      <span aria-hidden="true" className="hidden sm:inline">
        Demo mode:
      </span>
      <span aria-hidden="true">{demoOn ? 'On' : 'Off'}</span>
    </button>
  );
}
