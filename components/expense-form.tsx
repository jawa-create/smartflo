"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addToExpense, createExpenses } from "@/actions/expenses";
import {
  isAmountLine,
  parseAmountLine,
  parseExpenseBlocks,
  type ExpenseType,
} from "@/lib/expenses";
import { toInputDate } from "@/lib/dates";
import { money, roundMoney, sumAmounts } from "@/lib/money";
import { ErrorText, Label, PrimaryButton, fieldClass } from "@/components/ui";

export function ExpenseForm({
  existing,
}: {
  existing?: {
    id: string;
    type: ExpenseType;
    category: string;
    amount: number;
    date: string;
  };
} = {}) {
  const router = useRouter();
  const [type, setType] = useState<ExpenseType>(existing?.type ?? "office");
  const [date, setDate] = useState(existing?.date ?? toInputDate(new Date()));
  const [text, setText] = useState(existing ? "" : "");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const addingToExisting = !!existing;

  const blocks = useMemo(() => parseExpenseBlocks(text), [text]);
  const pastedAmounts = useMemo(() => {
    if (!addingToExisting) return [] as number[];
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => (isAmountLine(line) ? parseAmountLine(line) : null))
      .filter((n): n is number => n != null)
      .map((n) => roundMoney(n));
  }, [addingToExisting, text]);

  const previewTotal = addingToExisting
    ? sumAmounts(pastedAmounts)
    : sumAmounts(blocks.map((b) => b.amount));

  function save() {
    setError(null);

    if (addingToExisting && existing) {
      if (!pastedAmounts.length) {
        setError("Enter one or more amounts");
        return;
      }
      start(async () => {
        const res = await addToExpense(existing.id, pastedAmounts);
        if (res.error) {
          setError(res.error);
          return;
        }
        router.replace("/expenses");
      });
      return;
    }

    if (!blocks.length) {
      setError("Add at least one category with an amount");
      return;
    }
    start(async () => {
      const res = await createExpenses({
        type,
        date,
        lines: blocks.map((b) => ({ category: b.category, amount: b.amount })),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      router.replace("/expenses");
    });
  }

  if (addingToExisting && existing) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl bg-white p-4 ring-1 ring-emerald-900/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900/50">
            Adding to
          </p>
          <p className="mt-1 text-xl font-bold text-emerald-950">{existing.category}</p>
          <p className="mt-1 text-sm text-emerald-900/60">
            Current total {money(existing.amount)} · {existing.type}
          </p>
        </div>

        <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
          <Label>New amounts</Label>
          <textarea
            className={fieldClass}
            rows={8}
            placeholder={"500\n1200\n350"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            autoFocus
          />
        </div>

        {pastedAmounts.length > 0 ? (
          <div className="flex justify-between text-sm font-semibold text-teal-800">
            <span>Adding</span>
            <span>{money(previewTotal)}</span>
          </div>
        ) : null}

        <div className="flex justify-between text-lg font-bold">
          <span>New total</span>
          <span>{money(roundMoney(existing.amount + previewTotal))}</span>
        </div>

        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="button" disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Add to expense"}
        </PrimaryButton>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className={`rounded-xl py-3 font-semibold ${
            type === "office" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"
          }`}
          onClick={() => setType("office")}
        >
          Office
        </button>
        <button
          type="button"
          className={`rounded-xl py-3 font-semibold ${
            type === "household" ? "bg-teal-700 text-white" : "bg-white ring-1 ring-emerald-900/10"
          }`}
          onClick={() => setType("household")}
        >
          Household
        </button>
      </div>

      <div>
        <Label>Date</Label>
        <input
          className={fieldClass}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
        <Label>Expenses</Label>
        <textarea
          className={fieldClass}
          rows={12}
          placeholder={"Category\n500\n1200"}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>

      {blocks.length > 0 ? (
        <div className="space-y-2 rounded-xl bg-white p-3 ring-1 ring-emerald-900/10">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-900/50">
            Will save
          </p>
          <ul className="space-y-1.5 text-sm">
            {blocks.map((b) => (
              <li key={b.category} className="flex justify-between gap-3">
                <span className="font-medium text-emerald-950">{b.category}</span>
                <span className="font-semibold text-teal-800">{money(b.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex justify-between text-lg font-bold">
        <span>Total</span>
        <span>{money(previewTotal)}</span>
      </div>

      <ErrorText>{error}</ErrorText>
      <PrimaryButton type="button" disabled={pending} onClick={save}>
        {pending
          ? "Saving…"
          : `Save ${blocks.length || ""} ${blocks.length === 1 ? "expense" : "expenses"}`}
      </PrimaryButton>
    </div>
  );
}
