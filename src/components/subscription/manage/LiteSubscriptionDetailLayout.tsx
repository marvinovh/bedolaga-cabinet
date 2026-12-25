import type { ReactNode } from 'react';
import { LiteRowGroup } from '@/components/lite/LiteRow';

export const LITE_SUBSCRIPTION_CONNECT =
  'flex w-full items-center justify-center rounded-2xl bg-accent-500 px-5 py-4 text-[15px] font-semibold text-on-accent transition-colors hover:bg-accent-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400';

export function LiteSubscriptionDetailLayout({ title, status, summary, connect, rows, children }: {
  title: ReactNode; status: ReactNode; summary: ReactNode; connect?: ReactNode; rows: ReactNode; children?: ReactNode;
}) {
  return <div className="mx-auto w-full max-w-lg">
    <section className="pb-7 pt-8">
      <h1 className="text-[28px] font-bold leading-[1.15] tracking-tight text-dark-50">{title}</h1>
      <p className="mt-2 text-[15px] text-dark-400">{status}</p>
      <div className="mt-7">{summary}</div>
    </section>
    {connect}
    <div className="mt-6"><LiteRowGroup>{rows}</LiteRowGroup></div>
    {children}
  </div>;
}
