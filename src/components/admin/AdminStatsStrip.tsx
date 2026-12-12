import React from 'react';

export interface AdminStats {
  total: number;
  visibleCount: number;
  hiddenCount: number;
  inStock: number;
  lowStock: number;
  outOfStock: number;
}

export const AdminStatsStrip: React.FC<{ stats: AdminStats }> = ({ stats }) => {
  const cards = [
    {
      label: 'Total Varieties',
      value: stats.total,
      valueCls: 'text-[#F4EFE6]',
      sub: `${stats.visibleCount} live · ${stats.hiddenCount} hidden`,
      subCls: 'text-[#22C7D6]',
    },
    {
      label: 'In Stock',
      value: stats.inStock,
      valueCls: 'text-[#3DBE6B]',
      sub: 'Ready for WhatsApp orders',
      subCls: 'text-[#9DB0AA]',
    },
    {
      label: 'Low Stock',
      value: stats.lowStock,
      valueCls: 'text-[#FFA41B]',
      sub: 'Needs restock check',
      subCls: 'text-[#9DB0AA]',
    },
    {
      label: 'Out of Stock',
      value: stats.outOfStock,
      valueCls: 'text-[#E0247F]',
      sub: 'Showing Notify button',
      subCls: 'text-[#9DB0AA]',
    },
  ];

  return (
    <section aria-label="Farm inventory overview" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      {cards.map((c) => (
        <div key={c.label} className="rounded-[12px] border border-[#1E3330] bg-[#121F1C] p-4 sm:p-5">
          <p className="label-text !text-[11px] text-[#9DB0AA] m-0">{c.label}</p>
          <p className={`display-md m-0 mt-1 tabular-nums ${c.valueCls}`}>{c.value}</p>
          <p className={`text-[11px] m-0 mt-1 ${c.subCls}`}>{c.sub}</p>
        </div>
      ))}
    </section>
  );
};
