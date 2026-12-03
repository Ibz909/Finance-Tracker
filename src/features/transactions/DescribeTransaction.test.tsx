import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AiClient } from '../../services/api/aiClient';
import { AiRequestError } from '../../services/api/aiClient';
import { fakeAiClient, PARSED } from '../../test/fakeAiClient';

const DRAFT =
  PARSED.draft ??
  (() => {
    throw new Error('fixture needs a draft');
  })();
import { renderRoute } from '../../test/renderRoute';

async function openAddTransaction(options: Parameters<typeof renderRoute>[1]) {
  const result = renderRoute('/transactions', options);
  await result.user.click(screen.getByRole('button', { name: 'Add transaction' }));
  return { ...result, form: within(screen.getByRole('dialog', { name: 'Add transaction' })) };
}

describe('Describe it (Add transaction, demo mode)', () => {
  it('fills the form from a sentence, saving nothing until you add it', async () => {
    const aiClient = fakeAiClient();
    const { user, form, demoRepository } = await openAddTransaction({ mode: 'demo', aiClient });
    const savedBefore = demoRepository.load();

    await user.type(form.getByLabelText(/Describe it/), 'coffee at Pret £3.40 yesterday');
    await user.click(form.getByRole('button', { name: 'Fill in' }));

    expect(aiClient.parseTransaction).toHaveBeenCalledWith(
      'coffee at Pret £3.40 yesterday',
      expect.any(AbortSignal),
    );
    expect(
      await form.findByText(
        'Filled in by AI (category from a local rule). Check every field before adding it.',
      ),
    ).toBeVisible();
    expect(form.getByLabelText('Amount')).toHaveValue('3.40');
    expect(form.getByLabelText('Description')).toHaveValue('Coffee at Pret');
    expect(form.getByLabelText(/Merchant/)).toHaveValue('Pret');
    expect(form.getByLabelText('Category')).toHaveValue('restaurants_takeaways');
    expect(form.getByLabelText('Date')).toHaveValue('2026-11-14');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(demoRepository.load()).toEqual(savedBefore);
  });

  it('fills in on Enter instead of adding the transaction', async () => {
    const aiClient = fakeAiClient();
    const { user, form } = await openAddTransaction({ mode: 'demo', aiClient });
    await user.type(form.getByLabelText(/Describe it/), 'coffee £3.40{Enter}');

    expect(aiClient.parseTransaction).toHaveBeenCalledTimes(1);
    expect(await form.findByText(/Filled in by AI/)).toBeVisible();
    expect(form.queryByText(/Enter an amount/)).not.toBeInTheDocument();
  });

  it('switches the form to income when the sentence describes income', async () => {
    const parseTransaction = vi.fn<AiClient['parseTransaction']>(() =>
      Promise.resolve({
        ...PARSED,
        categorySource: 'ai' as const,
        draft: {
          ...DRAFT,
          type: 'income' as const,
          categoryId: 'salary',
          merchant: undefined,
        },
      }),
    );
    const { user, form } = await openAddTransaction({
      mode: 'demo',
      aiClient: fakeAiClient({ parseTransaction }),
    });
    await user.type(form.getByLabelText(/Describe it/), 'paid £2000 salary');
    await user.click(form.getByRole('button', { name: 'Fill in' }));

    expect(
      await form.findByText('Filled in by AI. Check every field before adding it.'),
    ).toBeVisible();
    expect(form.getByRole('radio', { name: 'Income' })).toBeChecked();
    expect(form.getByLabelText('Category')).toHaveValue('salary');
  });

  it.each([
    [
      'not understood',
      () => Promise.resolve({ ...PARSED, understood: false, draft: null, categorySource: null }),
      /didn’t read as a transaction/,
    ],
    [
      'unavailable',
      () => Promise.reject(new AiRequestError('rate-limited')),
      /Too many AI requests/,
    ],
  ])('explains when the text is %s, leaving the form alone', async (_case, reply, message) => {
    const { user, form } = await openAddTransaction({
      mode: 'demo',
      aiClient: fakeAiClient({ parseTransaction: vi.fn<AiClient['parseTransaction']>(reply) }),
    });
    await user.type(form.getByLabelText(/Describe it/), 'hello');
    await user.click(form.getByRole('button', { name: 'Fill in' }));

    expect(await form.findByText(message)).toBeVisible();
    expect(form.getByLabelText('Amount')).toHaveValue('');
  });

  it('asks for a sentence before calling the server', async () => {
    const aiClient = fakeAiClient();
    const { user, form } = await openAddTransaction({ mode: 'demo', aiClient });
    await user.click(form.getByRole('button', { name: 'Fill in' }));
    expect(form.getByText('Type a sentence first.')).toBeVisible();
    expect(aiClient.parseTransaction).not.toHaveBeenCalled();
  });

  it('warns against real details and limits the length', async () => {
    const { form } = await openAddTransaction({ mode: 'demo', aiClient: fakeAiClient() });
    const field = form.getByLabelText(/Describe it/);
    expect(field).toHaveAccessibleDescription(/Don’t type real personal details/);
    expect(field).toHaveAttribute('maxLength', '300');
  });

  it('is never offered with your own data, or without an API', async () => {
    const personal = await openAddTransaction({ mode: 'personal', aiClient: fakeAiClient() });
    expect(personal.form.queryByLabelText(/Describe it/)).not.toBeInTheDocument();
    personal.unmount();

    const noApi = await openAddTransaction({ mode: 'demo', aiClient: null });
    expect(noApi.form.queryByLabelText(/Describe it/)).not.toBeInTheDocument();
  });
});

describe('Local category suggestion', () => {
  it('suggests a category from the description, in the browser, and uses it on request', async () => {
    const { user, form } = await openAddTransaction({ mode: 'personal' });
    await user.type(form.getByLabelText('Description'), 'Weekly shop');
    await user.type(form.getByLabelText(/Merchant/), 'Tesco');

    expect(form.getByText(/Suggested: Food & Groceries/)).toBeVisible();
    expect(form.getByLabelText('Category')).toHaveValue('');
    await user.click(form.getByRole('button', { name: 'Use Food & Groceries' }));

    expect(form.getByLabelText('Category')).toHaveValue('food_groceries');
    expect(form.queryByText(/Suggested:/)).not.toBeInTheDocument();
  });

  it('never replaces a category you chose, and suggests income categories for income', async () => {
    const { user, form } = await openAddTransaction({ mode: 'personal' });
    await user.selectOptions(form.getByLabelText('Category'), 'shopping');
    await user.type(form.getByLabelText('Description'), 'Tesco');
    expect(form.queryByText(/Suggested:/)).not.toBeInTheDocument();
    expect(form.getByLabelText('Category')).toHaveValue('shopping');

    await user.click(form.getByRole('radio', { name: 'Income' }));
    await user.clear(form.getByLabelText('Description'));
    await user.type(form.getByLabelText('Description'), 'November salary');
    expect(form.getByText(/Suggested: Salary/)).toBeVisible();
  });
});
