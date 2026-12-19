import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="bg-[#143A2E] text-[#FAF6EE] dark:bg-[#1E332B] dark:text-[#EFEAE0] border-b border-[#B08D57]/35 px-4 py-2 text-center text-sm"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-[#C9A96E]" />
        <span>أنت غير متصل بالإنترنت — يعمل المصحف المحفوظ والمواقيت والقبلة دون اتصال.</span>
      </div>
    </div>
  );
};
