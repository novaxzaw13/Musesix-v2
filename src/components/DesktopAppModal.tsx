import { BellRing, Check, Download, Laptop, Smartphone, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface DesktopAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function DesktopAppModal({ isOpen, onClose, onNotify }: DesktopAppModalProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [notifPerm, setNotifPerm] = useState<NotificationPermission>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default',
  );

  if (!isOpen) return null;

  async function handleEnableNotifications() {
    if (typeof Notification === 'undefined') {
      onNotify('OS Lock-Screen Media Controls are active automatically while playing.');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifPerm(res);
      if (res === 'granted') {
        new Notification('Muse Six', {
          body: 'Background playback & lock-screen track notifications are enabled.',
          icon: '/pwa-192x192.png',
        });
        onNotify('Notifications enabled for track changes and lock screen.');
      } else {
        onNotify('Browser notification permission was not granted.');
      }
    } catch {
      onNotify('Lock-screen media controls remain active via MediaSession.');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install Muse Six Desktop & Mobile App"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg glass-panel border rounded-2xl overflow-hidden shadow-2xl animate-enter">
        <div className="p-5 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Muse Six for PC &amp; Mobile
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Standalone desktop window, background playback, lock-screen notifications &amp; Windows .exe builder kit
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close app install dialog"
            className="w-9 h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* 1. Instant Install App (Windows / macOS / Mobile PWA) */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Instant Install (Windows PC, Mac, Android, iOS)
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  {isInstalled
                    ? 'Muse Six is currently running in standalone app mode.'
                    : isIOS
                      ? 'In Safari, tap Share then "Add to Home Screen" for full-screen background playback.'
                      : 'Install Muse Six directly to your Windows Start Menu, Taskbar, or Mobile Home Screen with offline caching.'}
                </p>
              </div>
            </div>

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) onNotify('Muse Six installed as an app!');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-full bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)] transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Install App Now</span>
              </button>
            )}
            {!isInstalled && !isInstallable && !isIOS && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Tip: In Chrome or Edge on PC/Android, click the browser address bar install icon or menu → &ldquo;Install Muse Six&rdquo;.
              </p>
            )}
          </div>

          {/* 2. Windows PC .exe Builder Package */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-surface-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
                <Laptop className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Windows PC Electron App &amp; .exe Builder Kit
                </p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  Includes the Electron desktop wrapper (`main.cjs`), NSIS `.exe` config, and one-click `build-exe.bat` to compile `Muse-Six-Setup.exe` on Windows 10/11 (requires Node.js on your PC).
                </p>
              </div>
            </div>

            <a
              href="/api/desktop/windows-kit.zip"
              download="MuseSix-Windows-Exe-Kit.zip"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors"
            >
              <Download className="w-4 h-4 text-[var(--accent-text)]" />
              <span>Download Windows .exe Builder Kit (.zip)</span>
            </a>
          </div>

          {/* 3. Lock Screen & Track Change Notification Controls */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-solid)]/70 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                On-Screen Track Notifications
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                Lock-screen MediaSession controls run automatically; optionally allow track banners too.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleEnableNotifications()}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-full shrink-0 whitespace-nowrap transition-colors ${
                notifPerm === 'granted'
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-[var(--cta-bg)] hover:bg-[var(--cta-hover)] text-[var(--cta-fg)]'
              }`}
            >
              {notifPerm === 'granted' ? <Check className="w-3.5 h-3.5" /> : <BellRing className="w-3.5 h-3.5" />}
              <span>{notifPerm === 'granted' ? 'Enabled' : 'Allow Alerts'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
