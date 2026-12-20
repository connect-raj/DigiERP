import { DetailPageSkeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return <DetailPageSkeleton kpiCount={3} cards={2} showTable />;
}
