import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Scale, X } from 'lucide-react';
import { Property } from '../../types';
import { buildComparisonRows, MAX_COMPARE_PROPERTIES } from '../../utils/propertyComparison';

interface PropertyComparisonDrawerProps {
  selected: Property[];
  onRemove: (propertyId: string) => void;
  onClear: () => void;
}

export function PropertyComparisonDrawer({
  selected,
  onRemove,
  onClear,
}: PropertyComparisonDrawerProps) {
  const [open, setOpen] = useState(false);

  if (selected.length === 0) return null;
  const rows = buildComparisonRows(selected);

  return (
    <>
      <div className="fixed bottom-4 left-1/2 z-40 flex w-[94%] max-w-3xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Scale className="h-4 w-4 text-indigo-600" />
            Compare ({selected.length}/{MAX_COMPARE_PROPERTIES})
          </span>
          {selected.map((p) => (
            <span
              key={p._id}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700"
            >
              {p.title}
              <button type="button" aria-label={`Remove ${p.title}`} onClick={() => onRemove(p._id)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={selected.length < 2}
            onClick={() => setOpen(true)}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Compare Now
          </button>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[85vh] w-full max-w-4xl overflow-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Property Comparison</h2>
              <button
                type="button"
                aria-label="Close comparison"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <table className="mt-4 w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-4 text-xs font-semibold uppercase text-slate-400">Feature</th>
                  {selected.map((p) => (
                    <th key={p._id} className="py-2 px-3 font-semibold text-slate-900">
                      <Link to={`/properties/${p._id}`} className="hover:text-indigo-600 hover:underline">
                        {p.title}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.label}>
                    <td className="py-2.5 pr-4 font-medium text-slate-600">{row.label}</td>
                    {row.values.map((val, idx) => (
                      <td key={`${row.label}-${idx}`} className="py-2.5 px-3 capitalize text-slate-800">
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
