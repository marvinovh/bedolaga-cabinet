import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate } from 'react-router';
import { rafflesApi } from '@/api/raffles';
import { Skeleton } from '@/components/ui/skeleton';

/** A direct user URL must not bypass the administrator's raffle switch. */
export function RaffleUserGate({ children }: { children: ReactNode }) {
  const { data, isFetching, isError } = useQuery({
    queryKey: ['raffles-summary'], queryFn: rafflesApi.getSummary,
    staleTime: 0, refetchOnMount: 'always', retry: false,
  });
  if (isFetching) return <Skeleton variant="card" className="h-40" />;
  if (isError || data?.enabled !== true) return <Navigate to="/" replace />;
  return <>{children}</>;
}
