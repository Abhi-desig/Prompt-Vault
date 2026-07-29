import Link from "next/link";
import { EmptyState, btnPrimary, cn } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl">
      <EmptyState title="That prompt does not exist">
        <p>
          It may have been permanently deleted, or the link may be wrong.
        </p>
        <Link href="/" className={cn(btnPrimary, "mt-4")}>
          Back to the vault
        </Link>
      </EmptyState>
    </div>
  );
}
