import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, RotateCcw } from 'lucide-react';
import { flushSync } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { Button } from '../../components/ui/Button';
import { FormField } from '../../components/ui/FormField';
import { CONTROL_CLASS, fieldA11yProps } from '../../components/ui/formControl';
import { getCategoriesByType, isCategoryForType } from '../../constants/categories';
import { useDemoAi } from '../../hooks/useAiClient';
import { useClock } from '../../hooks/useAppData';
import { useRecurringActions } from '../../hooks/useRecurringActions';
import { useToast } from '../../hooks/useToast';
import { useTransactionActions } from '../../hooks/useTransactionActions';
import { FREQUENCIES } from '../../models/recurring';
import type { Transaction } from '../../models/transaction';
import {
  DESCRIPTION_MAX_LENGTH,
  MERCHANT_MAX_LENGTH,
  NOTES_MAX_LENGTH,
} from '../../models/transaction';
import { suggestCategory } from '../../shared/categorisation/rules';
import type { TransactionDraftFromText } from '../../shared/api/contracts';
import { todayIsoDate } from '../../utils/dates';
import { penceToInputValue } from '../../utils/money';
import { earliestStartDate, MAX_BACKDATE_MONTHS } from '../recurring/recurringCommands';
import { FREQUENCY_LABELS } from '../../shared/finance/schedule';
import { DescribeTransaction } from './DescribeTransaction';
import type { TransactionEntry, TransactionEntryValues } from './transactionEntrySchema';
import { toEntryValues, transactionEntrySchema } from './transactionEntrySchema';
import { categoryTypeFor, emptyFormValues, toFormValues } from './transactionFormSchema';

interface TransactionFormProps {
  /** The transaction being edited; omit to add a new one. */
  transaction?: Transaction | undefined;
  onDone: () => void;
}

const TYPE_OPTIONS = [
  { value: 'expense', label: 'Expense', icon: ArrowUpRight },
  { value: 'income', label: 'Income', icon: ArrowDownLeft },
  { value: 'refund', label: 'Refund', icon: RotateCcw },
  { value: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
] as const;

const DIRECTION_OPTIONS = [
  { value: 'out', label: 'Money out' },
  { value: 'in', label: 'Money in' },
] as const;

const SEGMENT_CLASS =
  'flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors duration-150 has-checked:bg-surface has-checked:text-foreground has-checked:shadow-[inset_0_-2px_0_var(--color-accent),0_1px_2px_rgb(0_0_0/0.06)] has-focus-visible:outline-2 has-focus-visible:outline-accent';

const TYPE_HINTS: Partial<Record<TransactionEntryValues['type'], string>> = {
  refund: 'Money back for an earlier purchase. It reduces spending in its category.',
  transfer: 'Money moved between your own accounts. It isn’t counted as income or spending.',
};

/** Stored field names whose errors show on a differently named form field. */
const FORM_FIELD_FOR: Partial<Record<string, keyof TransactionEntryValues>> = {
  amountPence: 'amount',
  startDate: 'date',
};

const START_HINT = `Up to ${String(MAX_BACKDATE_MONTHS)} months ago. Past payments are added straight away.`;
const END_HINT = 'Leave blank to repeat until you stop it.';

export function TransactionForm({ transaction, onDone }: TransactionFormProps) {
  const { addTransaction, updateTransaction } = useTransactionActions();
  const { addSchedule } = useRecurringActions();
  const { showToast } = useToast();
  const today = todayIsoDate(useClock()());
  const demoAi = useDemoAi();

  const {
    register,
    handleSubmit,
    control,
    getValues,
    setValue,
    setError,
    formState: { errors },
  } = useForm<TransactionEntryValues, unknown, TransactionEntry>({
    resolver: zodResolver(transactionEntrySchema),
    defaultValues: toEntryValues(transaction ? toFormValues(transaction) : emptyFormValues(today)),
  });

  const type = useWatch({ control, name: 'type' });
  const categoryType = categoryTypeFor(type);
  // Only a new, ordinary income or expense can repeat: an existing
  // transaction stays a single record, and refunds and transfers don't repeat.
  const canRepeat = !transaction && (type === 'income' || type === 'expense');
  const repeats = useWatch({ control, name: 'repeats' }) && canRepeat;

  // A local rule's suggestion while no category is chosen. Runs in the
  // browser, so nothing is sent anywhere, in either mode.
  const [categoryId, description, merchant] = useWatch({
    control,
    name: ['categoryId', 'description', 'merchant'],
  });
  const suggestedId =
    categoryType && !categoryId
      ? suggestCategory({ type: categoryType, description, merchant })
      : undefined;
  const suggested = suggestedId
    ? getCategoriesByType(categoryType ?? 'expense').find((c) => c.id === suggestedId)
    : undefined;

  function fillFromDraft(draft: TransactionDraftFromText) {
    const options = { shouldDirty: true, shouldValidate: false } as const;
    // Render the new type's category list first, or its categories wouldn't
    // exist yet as options and the category would be lost.
    flushSync(() => {
      setValue('type', draft.type, options);
    });
    setValue('amount', penceToInputValue(draft.amountPence), options);
    setValue('categoryId', draft.categoryId, options);
    setValue('description', draft.description, options);
    setValue('merchant', draft.merchant ?? '', options);
    setValue('date', draft.date, options);
  }

  function onSubmit(entry: TransactionEntry) {
    const result =
      entry.kind === 'recurring'
        ? addSchedule(entry.draft)
        : transaction
          ? updateTransaction(transaction.id, entry.draft)
          : addTransaction(entry.draft);
    if (!result.ok) {
      // Mostly defence in depth; a first payment too long ago is only caught here.
      for (const [field, messages] of Object.entries(result.fieldErrors)) {
        const name = FORM_FIELD_FOR[field] ?? (field as keyof TransactionEntryValues);
        setError(name, { message: messages?.[0] ?? 'Check this field' });
      }
      return;
    }
    showToast(
      entry.kind === 'recurring'
        ? 'Recurring transaction added'
        : transaction
          ? 'Transaction updated'
          : 'Transaction added',
    );
    onDone();
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="space-y-5">
      {demoAi && !transaction && <DescribeTransaction client={demoAi} onDraft={fillFromDraft} />}

      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Type</legend>
        {/* Two by two on phones, one row from 640px. */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1 sm:grid-cols-4">
          {TYPE_OPTIONS.map(({ value, label, icon: Icon }) => (
            <label key={value} className={SEGMENT_CLASS}>
              <input
                type="radio"
                value={value}
                className="sr-only"
                aria-describedby={TYPE_HINTS[value] ? 'transaction-type-hint' : undefined}
                {...register('type', {
                  onChange: (event: { target: { value: TransactionEntryValues['type'] } }) => {
                    // A salary can't be an expense: clear a category that no longer fits.
                    const wanted = categoryTypeFor(event.target.value);
                    if (wanted && !isCategoryForType(getValues('categoryId'), wanted)) {
                      setValue('categoryId', '');
                    }
                  },
                })}
              />
              <Icon aria-hidden="true" className="size-4" />
              {label}
            </label>
          ))}
        </div>
        {TYPE_HINTS[type] && (
          <p id="transaction-type-hint" className="mt-1.5 text-sm text-muted-foreground">
            {TYPE_HINTS[type]}
          </p>
        )}
      </fieldset>

      {type === 'transfer' && (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Direction</legend>
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted p-1">
            {DIRECTION_OPTIONS.map(({ value, label }) => (
              <label key={value} className={SEGMENT_CLASS}>
                <input type="radio" value={value} className="sr-only" {...register('direction')} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <FormField id="transaction-amount" label="Amount" error={errors.amount?.message}>
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground"
          >
            £
          </span>
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0.00"
            data-autofocus
            className={`${CONTROL_CLASS} pl-7 tabular-nums`}
            {...fieldA11yProps('transaction-amount', errors.amount?.message)}
            {...register('amount')}
          />
        </div>
      </FormField>

      {categoryType && (
        <FormField
          id="transaction-category"
          label={type === 'refund' ? 'Category refunded' : 'Category'}
          error={errors.categoryId?.message}
        >
          <select
            className={CONTROL_CLASS}
            {...fieldA11yProps('transaction-category', errors.categoryId?.message)}
            {...register('categoryId')}
          >
            <option value="">Choose a category</option>
            {getCategoriesByType(categoryType).map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
          {suggested && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              Suggested: {suggested.label}
              <button
                type="button"
                className="rounded-sm font-medium text-accent hover:underline"
                onClick={() => {
                  setValue('categoryId', suggested.id, { shouldDirty: true, shouldValidate: true });
                }}
              >
                Use {suggested.label}
              </button>
            </p>
          )}
        </FormField>
      )}

      <FormField
        id="transaction-description"
        label="Description"
        error={errors.description?.message}
      >
        <input
          type="text"
          autoComplete="off"
          maxLength={DESCRIPTION_MAX_LENGTH}
          placeholder={type === 'income' ? 'e.g. November salary' : 'e.g. Weekly shop'}
          className={CONTROL_CLASS}
          {...fieldA11yProps('transaction-description', errors.description?.message)}
          {...register('description')}
        />
      </FormField>

      <FormField
        id="transaction-merchant"
        label="Merchant"
        optional
        error={errors.merchant?.message}
      >
        <input
          type="text"
          autoComplete="off"
          maxLength={MERCHANT_MAX_LENGTH}
          placeholder="e.g. Tesco"
          className={CONTROL_CLASS}
          {...fieldA11yProps('transaction-merchant', errors.merchant?.message)}
          {...register('merchant')}
        />
      </FormField>

      {canRepeat && (
        <label className="flex cursor-pointer items-start justify-between gap-4 rounded-md border border-border px-3 py-3 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
          <span>
            <span id="transaction-repeats-label" className="block text-sm font-medium">
              Make this recurring
            </span>
            <span id="transaction-repeats-hint" className="block text-sm text-muted-foreground">
              It repeats automatically and appears on Recurring.
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-labelledby="transaction-repeats-label"
            aria-describedby="transaction-repeats-hint"
            className="peer sr-only"
            {...register('repeats')}
          />
          {/* The track and thumb only draw the native switch's state. */}
          <span
            aria-hidden="true"
            className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full border border-input-border bg-muted transition-colors duration-150 peer-checked:border-accent-fill peer-checked:bg-accent-fill after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-muted-foreground after:transition-transform after:duration-150 peer-checked:after:translate-x-4 peer-checked:after:bg-accent-fill-foreground"
          />
        </label>
      )}

      {repeats && (
        <FormField id="transaction-frequency" label="Repeats" error={errors.frequency?.message}>
          <select
            className={CONTROL_CLASS}
            {...fieldA11yProps('transaction-frequency', errors.frequency?.message)}
            {...register('frequency')}
          >
            {FREQUENCIES.map((frequency) => (
              <option key={frequency} value={frequency}>
                {FREQUENCY_LABELS[frequency]}
              </option>
            ))}
          </select>
          {suggested && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              Suggested: {suggested.label}
              <button
                type="button"
                className="rounded-sm font-medium text-accent hover:underline"
                onClick={() => {
                  setValue('categoryId', suggested.id, { shouldDirty: true, shouldValidate: true });
                }}
              >
                Use {suggested.label}
              </button>
            </p>
          )}
        </FormField>
      )}

      <div className={repeats ? 'grid gap-5 sm:grid-cols-2' : undefined}>
        <FormField
          id="transaction-date"
          label={repeats ? 'First payment' : 'Date'}
          hint={repeats ? START_HINT : undefined}
          error={errors.date?.message}
        >
          <input
            type="date"
            min={repeats ? earliestStartDate(today) : undefined}
            className={CONTROL_CLASS}
            {...fieldA11yProps(
              'transaction-date',
              errors.date?.message,
              repeats ? START_HINT : undefined,
            )}
            {...register('date')}
          />
        </FormField>

        {repeats && (
          <FormField
            id="transaction-end"
            label="Last payment"
            optional
            hint={END_HINT}
            error={errors.endDate?.message}
          >
            <input
              type="date"
              className={CONTROL_CLASS}
              {...fieldA11yProps('transaction-end', errors.endDate?.message, END_HINT)}
              {...register('endDate')}
            />
          </FormField>
        )}
      </div>

      <FormField id="transaction-notes" label="Notes" optional error={errors.notes?.message}>
        <textarea
          rows={3}
          maxLength={NOTES_MAX_LENGTH}
          className={`${CONTROL_CLASS} resize-y`}
          {...fieldA11yProps('transaction-notes', errors.notes?.message)}
          {...register('notes')}
        />
      </FormField>

      <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit">
          {transaction ? 'Save changes' : repeats ? 'Add recurring transaction' : 'Add transaction'}
        </Button>
      </div>
    </form>
  );
}
