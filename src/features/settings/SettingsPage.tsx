import { DataSettings } from '../importExport/DataSettings';
import { AboutSettings } from './AboutSettings';
import { AppearanceSettings } from './AppearanceSettings';
import { DemoDataSettings } from './DemoDataSettings';
import { ResetDataSettings } from './ResetDataSettings';

export function SettingsPage() {
  return (
    // One readable column; sections are separated by space, not boxes.
    <div className="max-w-3xl space-y-10">
      <AppearanceSettings />
      <DataSettings />
      <DemoDataSettings />
      <ResetDataSettings />
      <AboutSettings />
    </div>
  );
}
