import { ArrowDownToLine, ArrowUpFromLine, X } from 'lucide-react';
import { useId } from 'react';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { RowMenu } from '../../components/ui/RowMenu';
import type { ContributionKind, GoalContribution, SavingsGoal } from '../../models/savings';
import { formatDisplayDate, formatMonthLabel, toMonthKey } from '../../utils/dates';
import { formatPence } from '../../utils/money';
import type { GoalProgress } from '../../shared/finance/goals';
import { GoalStatusBadge } from './GoalStatusBadge';
import { GOAL_STATUS_DISPLAY } from './goalStatusDisplay';

interface GoalRowProps {
  progress: GoalProgress;
  /** This goal's contributions, newest first. */
  history: readonly GoalContribution[];
  onContribute: (goal: SavingsGoal, kind: ContributionKind) => void;
  onEdit: (goal: SavingsGoal) => void;
  onDelete: (goal: SavingsGoal) => void;
  onDeleteContribution: (contribution: GoalContribution) => void;
}

/**
 * One goal as an open row: name and status, what's saved against the target
 * with the bar and what's left, the two money actions, and Edit and Delete
 * in its menu. Its history opens in place beneath.
 */
export function GoalRow({
  progress,
  history,
  onContribute,
  onEdit,
  onDelete,
  onDeleteContribution,
}: GoalRowProps) {
  const { goal, savedPence, remainingPence, percent, status, monthlyNeededPence } = progress;
  const titleId = useId();
  const timeline = timelineText(progress, monthlyNeededPence);

  return (
    <li className="py-5">
      <section aria-labelledby={titleId}>
        {/* Phones: name and menu, then figures, then actions. From 1024px the name gets
            its own column with the actions under the figures; from 1280px it's one line.
            Rows align to the top so the name sits level with the saved figure. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 [grid-template-areas:'name_menu'_'figures_figures'_'actions_actions'] lg:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto] lg:items-start lg:gap-x-8 lg:[grid-template-areas:'name_figures_menu'_'._actions_.'] xl:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_auto_auto] xl:[grid-template-areas:'name_figures_actions_menu']">
          <div className="min-w-0 [grid-area:name] lg:pt-0.5">
            {/* h2: goal rows sit directly under the page's h1. */}
            <h2 id={titleId} className="font-medium break-words">
              {goal.name}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
              <GoalStatusBadge status={status} />
              {goal.isDemo && <span>· Demo</span>}
            </p>
          </div>

          <div className="min-w-0 space-y-2 [grid-area:figures]">
            <p className="flex items-baseline justify-between gap-3">
              <span>
                <span className="text-lg font-semibold">{formatPence(savedPence)}</span>
                <span className="text-sm text-muted-foreground">
                  {' '}
                  saved of {formatPence(goal.targetPence)}
                </span>
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">{percent}%</span>
            </p>
            <ProgressBar
              percent={percent}
              label={`${goal.name} progress`}
              tone={GOAL_STATUS_DISPLAY[status].bar}
              valueText={`${String(percent)}% saved`}
            />
            <p className="text-sm text-muted-foreground">
              <span>
                {remainingPence === 0 ? 'Target reached' : `${formatPence(remainingPence)} to go`}
              </span>
              {timeline && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="sr-only">. </span>
                  <span>{timeline}</span>
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 [grid-area:actions] lg:flex">
            <Button
              variant="secondary"
              className="px-3 whitespace-nowrap"
              aria-label={`Add money to ${goal.name}`}
              onClick={() => {
                onContribute(goal, 'deposit');
              }}
            >
              <ArrowDownToLine aria-hidden="true" className="size-4" />
              Add money
            </Button>
            <Button
              variant="secondary"
              className="px-3 whitespace-nowrap"
              disabled={savedPence <= 0}
              aria-label={`Withdraw from ${goal.name}`}
              onClick={() => {
                onContribute(goal, 'withdrawal');
              }}
            >
              <ArrowUpFromLine aria-hidden="true" className="size-4" />
              Withdraw
            </Button>
          </div>

          <div className="-mt-1 -mr-1 [grid-area:menu] lg:-mt-1.5">
            <RowMenu
              label={`Actions for ${goal.name}`}
              items={[
                {
                  label: 'Edit',
                  onSelect: () => {
                    onEdit(goal);
                  },
                },
                {
                  label: 'Delete',
                  destructive: true,
                  onSelect: () => {
                    onDelete(goal);
                  },
                },
              ]}
            />
          </div>
        </div>

        {history.length > 0 && (
          <details className="mt-3 text-sm">
            {/* Padded to a 44px touch target on phones without moving the text. */}
            <summary className="-my-3 w-fit cursor-pointer rounded-sm py-3 font-medium text-accent sm:my-0 sm:py-0">
              History ({history.length})
            </summary>
            <ul className="mt-2 divide-y divide-border border-t border-border lg:ml-[calc(13rem+2rem)]">
              {history.map((c) => {
                const isDeposit = c.kind === 'deposit';
                const what = `${isDeposit ? 'deposit' : 'withdrawal'} of ${formatPence(c.amountPence)} on ${formatDisplayDate(c.date)}`;
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p>
                        <span className={isDeposit ? 'font-medium text-positive' : 'font-medium'}>
                          {isDeposit ? '+' : '−'}
                          {formatPence(c.amountPence)}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          {isDeposit ? 'Deposit' : 'Withdrawal'} ·{' '}
                          <time dateTime={c.date}>{formatDisplayDate(c.date)}</time>
                        </span>
                      </p>
                      {c.note && <p className="break-words text-muted-foreground">{c.note}</p>}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="hover:text-negative"
                      aria-label={`Delete ${what}`}
                      onClick={() => {
                        onDeleteContribution(c);
                      }}
                    >
                      <X aria-hidden="true" className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </section>
    </li>
  );
}

/** When the goal is due, and what it takes to get there, in one sentence; null without a date. */
function timelineText(progress: GoalProgress, monthlyNeededPence: number | null): string | null {
  const { goal, status } = progress;
  if (!goal.targetDate) return null;
  const by = formatMonthLabel(toMonthKey(goal.targetDate));
  if (status === 'reached') return `Target date: ${formatDisplayDate(goal.targetDate)}`;
  if (status === 'overdue') {
    return `The target date, ${formatDisplayDate(goal.targetDate)}, has passed. Edit the goal to set a new one.`;
  }
  return `Save ${formatPence(monthlyNeededPence ?? 0)} a month to reach it by ${by}.`;
}
