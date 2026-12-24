import React from 'react';
import { RECITERS, type ReciterId } from '../services/reciters';

interface ReciterSelectProps {
  id: string;
  value: ReciterId;
  onChange: (id: ReciterId) => void;
}

export const ReciterSelect: React.FC<ReciterSelectProps> = ({ id, value, onChange }) => (
  <div className="flex items-center gap-2.5">
    <label
      htmlFor={id}
      className="shrink-0 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0]"
    >
      اختر القارئ
    </label>
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value as ReciterId)}
      className="min-h-[46px] min-w-0 flex-1 rounded-xl border border-[#B08D57]/45 bg-[#FAF6EE] dark:bg-[#0D1613] px-3 text-sm font-bold text-[#143A2E] dark:text-[#EFEAE0] focus:outline-none focus:border-[#143A2E] dark:focus:border-[#C9A96E] cursor-pointer"
    >
      {RECITERS.map((r) => (
        <option key={r.id} value={r.id}>
          {r.nameAr}
        </option>
      ))}
    </select>
  </div>
);
