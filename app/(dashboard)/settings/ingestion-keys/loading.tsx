import { TableCardSkeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return <TableCardSkeleton rows={4} cols={4} showToolbar={false} />;
}
