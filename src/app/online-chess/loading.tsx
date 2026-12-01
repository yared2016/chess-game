import { Section } from "@/components/ui-kit/section";
import { Skeleton } from "@/components/ui/skeleton";

function PublicPageLoading() {
  return (
    <Section width="app" padding="md" className="pt-8 pb-14 space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-4 w-32 rounded-full" />
        <Skeleton className="h-10 w-3/4 max-w-lg rounded-xl" />
        <Skeleton className="h-5 w-full max-w-2xl rounded-md" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-44 rounded-2xl" />
      </div>
    </Section>
  );
}

export default PublicPageLoading;
