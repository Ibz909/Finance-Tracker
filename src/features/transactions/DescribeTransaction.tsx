import { WandSparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { CONTROL_CLASS } from '../../components/ui/formControl';
import type { AiClient } from '../../services/api/aiClient';
import { AiRequestError } from '../../services/api/aiClient';
import type { ParsedTransaction, TransactionDraftFromText } from '../../shared/api/contracts';
import { PARSE_TEXT_MAX_LENGTH } from '../../shared/api/contracts';

interface DescribeTransactionProps {
  client: AiClient;
  /** Fills the form. Nothing is saved: the person still checks and adds it. */
  onDraft: (draft: TransactionDraftFromText) => void;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'filled'; categorySource: ParsedTransaction['categorySource'] }
  | { kind: 'message'; text: string; error: boolean };

const ID = 'transaction-describe';

/**
 * Demo mode only: type a sentence and the server's AI turns it into the
 * form's fields. Every field stays editable and the usual checks still run
 * when the transaction is added.
 */
export function DescribeTransaction({ client, onDraft }: DescribeTransactionProps) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const request = useRef<AbortController | null>(null);

  async function fill() {
    const trimmed = text.trim();
    if (!trimmed) {
      setStatus({ kind: 'message', text: 'Type a sentence first.', error: true });
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setStatus({ kind: 'loading' });
    try {
      const result = await client.parseTransaction(trimmed, controller.signal);
      if (!result.draft) {
        setStatus({
          kind: 'message',
          text: 'That didn’t read as a transaction. Try including what it was and an amount.',
          error: true,
        });
        return;
      }
      onDraft(result.draft);
      setStatus({ kind: 'filled', categorySource: result.categorySource });
    } catch (error) {
      if (controller.signal.aborted) return;
      setStatus({
        kind: 'message',
        text:
          error instanceof AiRequestError
            ? error.message
            : 'Something went wrong. Please try again.',
        error: true,
      });
    }
  }

  return (
    <div className="rounded-xl border border-border bg-muted/50 p-3">
      <label htmlFor={ID} className="mb-1.5 block text-sm font-medium">
        Describe it <span className="font-normal text-muted-foreground">(demo AI)</span>
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id={ID}
          type="text"
          autoComplete="off"
          maxLength={PARSE_TEXT_MAX_LENGTH}
          placeholder="e.g. coffee at Pret £3.40 yesterday"
          aria-describedby={`${ID}-hint ${ID}-status`}
          className={CONTROL_CLASS}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            // Enter fills the form here; it must never add the transaction.
            if (event.key === 'Enter') {
              event.preventDefault();
              void fill();
            }
          }}
        />
        <Button
          variant="secondary"
          className="shrink-0"
          disabled={status.kind === 'loading'}
          onClick={() => void fill()}
        >
          <WandSparkles aria-hidden="true" className="size-4" />
          {status.kind === 'loading' ? 'Filling in…' : 'Fill in'}
        </Button>
      </div>
      <p id={`${ID}-hint`} className="mt-1.5 text-xs text-muted-foreground">
        Sent to the demo AI server. Don’t type real personal details.
      </p>
      <p
        id={`${ID}-status`}
        aria-live="polite"
        className={
          status.kind === 'message' && status.error
            ? 'mt-1.5 text-sm text-negative empty:hidden'
            : 'mt-1.5 text-sm empty:hidden'
        }
      >
        {status.kind === 'filled' &&
          `Filled in by AI${status.categorySource === 'rule' ? ' (category from a local rule)' : ''}. Check every field before adding it.`}
        {status.kind === 'message' && status.text}
      </p>
    </div>
  );
}
