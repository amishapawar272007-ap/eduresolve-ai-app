import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  EyeOff,
  Filter,
  MessageSquareHeart,
  ShieldCheck,
} from "lucide-react";
import {
  COMPLAINT_CATEGORIES,
  type Complaint,
  type ComplaintCategory,
} from "../types/grievance";
import {
  buildAnonymizedPublicBoardItems,
  type PublicBoardItem,
} from "../lib/analytics";

interface YouSaidWeDidViewProps {
  complaints?: Complaint[];
  publicItems?: PublicBoardItem[];
}

export default function YouSaidWeDidView({
  complaints = [],
  publicItems,
}: YouSaidWeDidViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<
    "All" | ComplaintCategory
  >("All");

  const boardItems = useMemo(
    () => publicItems ?? buildAnonymizedPublicBoardItems(complaints),
    [publicItems, complaints]
  );

  const filteredItems = useMemo(() => {
    if (categoryFilter === "All") return boardItems;
    return boardItems.filter((item) => item.category === categoryFilter);
  }, [boardItems, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Public & Anonymized Header Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <EyeOff className="h-3.5 w-3.5" />
              Public &amp; Anonymized — No Student Names or IDs
            </div>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-navy-900">
              You Said, We Did
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              A transparent campus board showing resolved student concerns and
              the institutional action applied. All student identities, names,
              and complaint IDs are completely removed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-right">
              <p className="text-[11px] font-medium text-slate-500">
                Published Fixes
              </p>
              <p className="font-mono text-xl font-bold text-navy-900 tabular-nums">
                {boardItems.length}
              </p>
            </div>
          </div>
        </div>

        {/* Privacy Notice + Category Filter */}
        <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <ShieldCheck className="h-4 w-4 shrink-0 text-navy-700" />
            <span>
              Student privacy protected: zero personal identifiers or tracking
              numbers appear here, and confidential Safety &amp; Security cases
              are always excluded.
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Filter className="h-3.5 w-3.5 text-slate-400" />
            <select
              aria-label="Filter public board by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as "All" | ComplaintCategory)
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-navy-700"
            >
              <option value="All">All Categories ({boardItems.length})</option>
              {COMPLAINT_CATEGORIES.filter(
                (cat) => cat !== "Safety & Security"
              ).map((cat) => {
                const count = boardItems.filter(
                  (item) => item.category === cat
                ).length;
                return (
                  <option key={cat} value={cat}>
                    {cat} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </section>

      {/* Public Board Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <MessageSquareHeart className="mx-auto h-8 w-8 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-navy-900">
            No Resolved Items in This Category Yet
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Once campus staff resolve a complaint and save the fix applied, it
            appears here automatically in anonymized form.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredItems.map((item, idx) => (
            <article
              key={`${item.category}-${item.resolvedDate}-${idx}`}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-navy-800">
                    {item.category}
                  </span>
                  <div className="flex items-center gap-2">
                    {item.studentVerifiedSolved && (
                      <span className="rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Student Confirmed
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono text-emerald-700 tabular-nums">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {item.resolvedDate}
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      You Said
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-800">
                      {item.youSaid}
                    </p>
                  </div>

                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                      We Did
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-900">
                      {item.weDid}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
