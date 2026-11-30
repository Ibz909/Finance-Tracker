import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { useAppData } from '../../hooks/useAppData';
import { hasDemoData } from '../demo/demoData';
import { useDemoDataActions } from '../../hooks/useDemoDataActions';
import { useToast } from '../../hooks/useToast';
import { SettingRow, SettingsSection } from './SettingsLayout';

export function DemoDataSettings() {
  const data = useAppData();
  const { transactions, budgets, recurringSchedules, savingsGoals } = data;
  const { loadDemoData, clearDemoData } = useDemoDataActions();
  const { showToast } = useToast();
  const [confirmingClear, setConfirmingClear] = useState(false);

  const parts = [
    { n: transactions.filter((t) => t.isDemo).length, noun: 'transaction' },
    { n: budgets.filter((b) => b.isDemo).length, noun: 'budget' },
    { n: recurringSchedules.filter((s) => s.isDemo).length, noun: 'recurring item' },
    { n: savingsGoals.filter((g) => g.isDemo).length, noun: 'savings goal' },
  ]
    .filter(({ n }) => n > 0)
    .map(({ n, noun }) => `${String(n)} demo ${noun}${n === 1 ? '' : 's'}`);
  // The same test as the top-bar switch, so the two never disagree.
  const demoOn = hasDemoData(data);
  // "a", "a and b", "a, b and c"
  const summary =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`
      : (parts[0] ?? 'some demo records');

  return (
    <>
      <SettingsSection id="demo-data" title="Demo data" icon={FlaskConical}>
        <SettingRow
          title={demoOn ? 'Demo data is on' : 'Demo data is off'}
          description="About six months of fictional transactions, budgets, recurring items and savings goals to explore with. They’re marked “Demo”, and clearing them never touches your own data."
          detail={
            <p className="mt-2 text-sm font-medium">
              {demoOn
                ? `${summary.charAt(0).toUpperCase()}${summary.slice(1)} loaded.`
                : 'No demo data loaded.'}
            </p>
          }
        >
          <Button
            variant="secondary"
            onClick={() => {
              loadDemoData();
              showToast(demoOn ? 'Demo data refreshed' : 'Demo data loaded');
            }}
          >
            {demoOn ? 'Refresh demo data' : 'Load demo data'}
          </Button>
          {demoOn && (
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmingClear(true);
              }}
            >
              Clear demo data
            </Button>
          )}
        </SettingRow>
      </SettingsSection>
      <ConfirmDialog
        open={confirmingClear}
        title="Clear demo data?"
        description={`This removes ${summary}. Your own data is not affected.`}
        confirmLabel="Clear demo data"
        onCancel={() => {
          setConfirmingClear(false);
        }}
        onConfirm={() => {
          clearDemoData();
          setConfirmingClear(false);
          showToast('Demo data cleared');
        }}
      />
    </>
  );
}
