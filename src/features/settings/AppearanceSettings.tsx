import { Palette } from 'lucide-react';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { useTheme } from '../../hooks/useTheme';
import type { ThemePreference } from '../../services/theme';
import { SettingRow, SettingsSection } from './SettingsLayout';

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const satisfies readonly { value: ThemePreference; label: string }[];

export function AppearanceSettings() {
  const { preference, setPreference, saveFailed } = useTheme();

  return (
    <SettingsSection id="appearance" title="Appearance" icon={Palette}>
      <SettingRow
        title="Theme"
        description="Light, dark, or match your device’s setting."
        detail={
          saveFailed && (
            <p role="status" className="mt-2 text-sm text-warning">
              Your browser blocked saving this preference, so it will reset next time you visit.
            </p>
          )
        }
      >
        <div className="w-full sm:w-64">
          <SegmentedControl<ThemePreference>
            variant="field"
            hideLegend
            legend="Theme"
            name="theme"
            value={preference}
            options={OPTIONS}
            onChange={setPreference}
          />
        </div>
      </SettingRow>
    </SettingsSection>
  );
}
