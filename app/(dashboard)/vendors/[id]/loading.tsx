import { DetailPageSkeleton } from '@/components/ui/Skeleton';

export default function Loading() {
  return <DetailPageSkeleton kpiCount={2} cards={2} showTable />;
}
