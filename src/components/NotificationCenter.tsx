import { Bell, BellRing, Check, Copy, X } from 'lucide-react';
import { useState } from 'react';
import type { PushNotificationItem } from '../types/forge';

interface NotificationCenterProps {
  items: PushNotificationItem[];
  open: boolean;
  onClose: () => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  browserPermission: NotificationPermission | 'unsupported';
  onRequestPermission: () => void;
  onSendTestPush: () => void;
  toastItem: PushNotificationItem | null;
  onDismissToast: () => void;
}

export function NotificationCenter({
  items,
  open,
  onClose,
  onMarkAllRead,
  onClearAll,
  browserPermission,
  onRequestPermission,
  onSendTestPush,
  toastItem,
  onDismissToast,
}: NotificationCenterProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyCode = async (id: string, code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <>
      {/* Live Push Notification Toast */}
      {toastItem && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 sm:right-6 z-50 w-[min(360px,calc(100vw-2rem))] bg-white border border-[#BAE6FD] shadow-xl rounded-2xl p-4 animate-pop-in"
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-9 h-9 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#0F172A] truncate">
                  {toastItem.title}
                </p>
                <button
                  type="button"
                  onClick={onDismissToast}
                  className="text-[#64748B] hover:text-[#0F172A] p-0.5 cursor-pointer"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                {toastItem.body}
              </p>
              {toastItem.code && (
                <div className="mt-2.5 flex items-center justify-between gap-2 bg-[#F0F9FF] border border-[#BAE6FD] rounded-xl px-3 py-2">
                  <span className="font-mono text-base font-semibold tracking-[0.25em] text-[#0369A1] tabular-nums">
                    {toastItem.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(toastItem.id, toastItem.code!)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0284C7] hover:text-[#0369A1] cursor-pointer whitespace-nowrap"
                  >
                    {copiedId === toastItem.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Notification Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 bg-[#0F172A]/25 backdrop-blur-[2px] cursor-default"
            aria-label="Close notifications"
          />
          <aside className="relative w-full max-w-sm bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col h-full animate-pop-in">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-2.5">
                <Bell className="w-4 h-4 text-[#0284C7]" />
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Notifications
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-lg text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#475569]">
                {browserPermission === 'granted'
                  ? 'Browser push alerts enabled'
                  : browserPermission === 'denied'
                  ? 'Browser alerts blocked in settings'
                  : browserPermission === 'unsupported'
                  ? 'In-app push alerts active'
                  : 'Enable OS push alerts'}
              </div>
              <div className="flex items-center gap-2">
                {browserPermission === 'default' && (
                  <button
                    type="button"
                    onClick={onRequestPermission}
                    className="px-3 py-1.5 rounded-lg bg-[#0284C7] text-white text-xs font-medium hover:bg-[#0369A1] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Enable Push
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSendTestPush}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#0F172A] text-xs font-medium hover:bg-[#F1F5F9] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Test Alert
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#F1F5F9]">
              {items.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm font-medium text-[#0F172A]">All caught up</p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    Verification codes, creation alerts, and custom request updates arrive here live.
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.id}
                    className={`px-5 py-4 ${item.read ? 'bg-white' : 'bg-[#F0F9FF]/60'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F172A]">{item.title}</p>
                      <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#475569] leading-relaxed">{item.body}</p>
                    {item.code && (
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] px-3 py-1.5">
                        <span className="font-mono text-sm font-semibold tracking-[0.22em] text-[#0369A1] tabular-nums">
                          {item.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(item.id, item.code!)}
                          className="text-xs font-medium text-[#0284C7] hover:text-[#0369A1] cursor-pointer"
                        >
                          {copiedId === item.id ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {items.length > 0 && (
              <div className="px-5 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[#0284C7] font-medium hover:underline cursor-pointer"
                >
                  Mark all read
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  Clear history
                </button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
