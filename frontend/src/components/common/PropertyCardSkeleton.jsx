export default function PropertyCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[1.4rem] border border-line bg-surface" aria-hidden="true">
      <div className="skeleton h-64 !rounded-none" />
      <div className="space-y-3 p-5">
        <div className="skeleton h-3 w-20" />
        <div className="skeleton h-6 w-4/5" />
        <div className="skeleton h-4 w-2/5" />
      </div>
    </div>
  );
}
