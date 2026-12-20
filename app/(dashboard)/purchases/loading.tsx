import { TableCardSkeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return <TableCardSkeleton statCount={3} rows={8} cols={7} />;
}
