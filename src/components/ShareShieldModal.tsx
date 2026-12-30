import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { renderSVG } from 'uqr';
import { encodeShieldCompressed, encodeShieldToShareParam } from '../lib/shieldStorage';
import type { ShieldConfig } from '../types/electrical';

interface ShareShieldModalProps {
  shield: ShieldConfig;
  onClose: () => void;
}

const MAX_QR_URL_LEN = 2200;

export function ShareShieldModal({ shield, onClose }: ShareShieldModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const linkInputRef = useRef<HTMLInputElement | null>(null);

  const baseUrl = useMemo(() => `${window.location.origin}${window.location.pathname}`, []);
  const syncFullUrl = useMemo(
    () => `${baseUrl}#builder?s=${encodeShieldToShareParam(shield, false)}`,
    [baseUrl, shield],
  );
  const syncCompactUrl = useMemo(
    () => `${baseUrl}#builder?s=${encodeShieldToShareParam(shield, true)}`,
    [baseUrl, shield],
  );
  const cacheKey = `${baseUrl}|${syncFullUrl.length}|${syncCompactUrl}`;

  const [compressed, setCompressed] = useState<{
    key: string;
    shareUrl: string;
    qrUrl: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const fullParam = await encodeShieldCompressed(shield, false);
      const nextFullUrl = `${baseUrl}#builder?s=${fullParam}`;
      let nextQrUrl = nextFullUrl;
      if (nextFullUrl.length > MAX_QR_URL_LEN) {
        const compactParam = await encodeShieldCompressed(shield, true);
        nextQrUrl = `${baseUrl}#builder?s=${compactParam}`;
      }
      if (!cancelled) {
        setCompressed({ key: cacheKey, shareUrl: nextFullUrl, qrUrl: nextQrUrl });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [baseUrl, cacheKey, shield]);

  const isCompressing = compressed?.key !== cacheKey;
  const shareUrl = compressed?.key === cacheKey ? compressed.shareUrl : syncFullUrl;
  const qrUrl = compressed?.key === cacheKey ? compressed.qrUrl : syncCompactUrl;

  useEffect(() => {
    const prevActive = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevActive?.focus?.();
    };
  }, [onClose]);

  const isTooLongForQr = qrUrl.length > MAX_QR_URL_LEN;
  const qrUsesCompact = qrUrl !== shareUrl;

  const qrSvg = useMemo(() => {
    if (isTooLongForQr) return null;
    try {
      return renderSVG(qrUrl, {
        ecc: 'L',
        border: 2,
        pixelSize: 4,
        blackColor: '#1e2d3d',
        whiteColor: '#ffffff',
      });
    } catch {
      return null;
    }
  }, [qrUrl, isTooLongForQr]);

  const copyLink = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      try {
        const el = linkInputRef.current;
        if (el) {
          el.focus();
          el.select();
          const ok = document.execCommand('copy');
          if (ok) {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
            return;
          }
        }
      } catch {
        // fall through to manual copy message
      }
      setCopied(false);
      setCopyError('Не удалось скопировать автоматически — выделите ссылку вручную (Ctrl+C).');
    }
  };

  const downloadQr = () => {
    if (!qrSvg) return;
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shield.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 32) || 'shield'}-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Поделиться проектом щита"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="card-header" style={{ marginBottom: 12 }}>
          <h3 className="card-title">
            <QrCode size={18} color="var(--copper)" />
            Поделиться щитом: ссылка и QR-код
          </h3>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-icon btn-sm"
            aria-label="Закрыть окно"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 14 }}>
          Весь проект щита (включая модули, провода и заметки) сжат и закодирован прямо в ссылке — без сервера. Отправьте
          её коллеге, электрику или откройте на телефоне прямо на объекте.
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
          <input
            ref={linkInputRef}
            className="input mono"
            readOnly
            value={shareUrl}
            style={{ flex: 1, minWidth: 200, fontSize: '0.76rem' }}
            aria-label="Ссылка на проект щита"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={copyLink}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Скопировано' : 'Копировать'}
          </button>
        </div>

        {copyError && (
          <div className="callout warn" style={{ fontSize: '0.78rem', marginBottom: 10, padding: '7px 10px' }}>
            {copyError}
          </div>
        )}

        <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)', marginBottom: 12 }} className="mono">
          Длина ссылки: {shareUrl.length} симв.
          {qrUsesCompact ? ` · QR (компактно, без проводов/заметок): ${qrUrl.length} симв.` : ''}
        </div>

        {isCompressing ? (
          <div className="callout info" style={{ fontSize: '0.84rem' }}>
            Подготовка компактного QR-кода…
          </div>
        ) : isTooLongForQr || !qrSvg ? (
          <div className="callout warn" style={{ fontSize: '0.84rem' }}>
            Проект слишком большой для одного QR-кода ({qrUrl.length} симв. &gt; {MAX_QR_URL_LEN}). Используйте
            текстовую ссылку выше или экспорт в JSON.
          </div>
        ) : (
          <div className="qr-box">
            <div className="qr-svg-container" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minWidth: 160 }}>
              <strong style={{ fontSize: '0.9rem' }}>Сканируйте камерой телефона</strong>
              <span style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                QR откроет копию этого щита прямо в конструкторе Electro-Book. Можно сохранить SVG и приклеить рядом
                со схемой на дверцу.
              </span>
              {qrUsesCompact && (
                <span style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>
                  * Чтобы QR остался читаемым камерой, он содержит схему модулей без списка проводов и заметок. Полный
                  проект с проводами — в ссылке выше.
                </span>
              )}
              <button type="button" className="btn btn-sm" onClick={downloadQr}>
                <Download size={14} />
                Скачать QR (SVG)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
