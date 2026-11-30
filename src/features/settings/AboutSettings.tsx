import { ExternalLink, Info } from 'lucide-react';
import { APP_NAME, SOURCE_URL } from '../../constants/navigation';
import { SettingRow, SettingsSection } from './SettingsLayout';

export function AboutSettings() {
  return (
    <SettingsSection id="about" title="About" icon={Info}>
      <SettingRow
        title={`${APP_NAME} ${__APP_VERSION__}`}
        description="Your data never leaves this browser: there’s no server, no account and no tracking."
      >
        <a
          href={SOURCE_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-input-border px-4 text-sm font-medium transition-colors duration-150 hover:bg-muted sm:h-10"
        >
          View source on GitHub
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </SettingRow>
    </SettingsSection>
  );
}
