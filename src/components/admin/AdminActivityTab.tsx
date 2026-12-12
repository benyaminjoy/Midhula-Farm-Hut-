import React from 'react';
import { History } from 'lucide-react';
import type { ActivityAction } from '../../types';
import { formatRelativeTime } from '../../utils/catalogData';
import { useActivityFeed } from './hooks/useActivity';

const ACTION_BADGE: Record<ActivityAction, { label: string; style: string }> = {
  created: { label: 'Added', style: 'border-[#3DBE6B]/60 bg-[#3DBE6B]/12 text-[#3DBE6B]' },
  updated: { label: 'Edited', style: 'border-[#22C7D6]/60 bg-[#22C7D6]/12 text-[#22C7D6]' },
  deleted: { label: 'Deleted', style: 'border-[#E0247F]/60 bg-[#E0247F]/12 text-[#E0247F]' },
  restored: { label: 'Restored', style: 'border-[#3DBE6B]/60 bg-[#3DBE6B]/12 text-[#3DBE6B]' },
  stock_changed: { label: 'Stock', style: 'border-[#FFA41B]/60 bg-[#FFA41B]/12 text-[#FFA41B]' },
  visibility_changed: {
    label: 'Visibility',
    style: 'border-[#7B3FE4]/60 bg-[#7B3FE4]/15 text-[#F4EFE6]',
  },
  reordered: { label: 'Reordered', style: 'border-[#1E3330] bg-[#0A1412] text-[#9DB0AA]' },
  duplicated: { label: 'Duplicated', style: 'border-[#22C7D6]/60 bg-[#22C7D6]/12 text-[#22C7D6]' },
  settings_updated: { label: 'Settings', style: 'border-[#FFA41B]/60 bg-[#FFA41B]/12 text-[#FFA41B]' },
  catalog_seeded: { label: 'Seeded', style: 'border-[#3DBE6B]/60 bg-[#3DBE6B]/12 text-[#3DBE6B]' },
};

export const AdminActivityTab: React.FC = () => {
  const { records, loading, errorMsg } = useActivityFeed();

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h2 className="text-[20px] font-semibold text-[#F4EFE6] m-0">Recent Farm Activity</h2>
        <p className="text-[13px] text-[#9DB0AA] m-0 mt-1">
          Live audit log of the latest 100 stock changes, product edits, and settings updates.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-[12px] border border-[#E0247F]/50 bg-[#E0247F]/10 p-4 text-[13px] text-[#F4EFE6]">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-16 rounded-[12px] border border-[#1E3330] bg-[#121F1C] animate-pulse" />
          ))}
        </div>
      ) : records.length === 0 ? (
        <div className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-10 text-center">
          <History size={28} className="mx-auto text-[#9DB0AA] mb-3" />
          <p className="text-[15px] font-medium text-[#F4EFE6] m-0">No activity recorded yet</p>
          <p className="text-[13px] text-[#9DB0AA] mt-1.5 mb-0">
            Changes you make in Catalog &amp; Stock or Farm Settings appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {records.map((rec) => {
            const badge = ACTION_BADGE[rec.action] ?? ACTION_BADGE.updated;
            return (
              <div key={rec.id} className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-flex items-center h-6 px-2.5 rounded-full border text-[10px] font-semibold uppercase tracking-[0.07em] ${badge.style}`}>
                      {badge.label}
                    </span>
                    <span className="text-[14px] font-semibold text-[#F4EFE6] truncate">{rec.productName}</span>
                  </div>
                  <p className="text-[13px] text-[#9DB0AA] m-0 mt-1">{rec.details}</p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="text-[12px] text-[#FFA41B] font-medium m-0">{formatRelativeTime(rec.createdAt)}</p>
                  <p className="text-[11px] text-[#9DB0AA] m-0 truncate max-w-[200px]">{rec.actorEmail}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
