import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, QrCode, X } from 'lucide-react';
import { renderSVG } from 'uqr';
import { encodeShieldToShareParam } from '../lib/shieldStorage';
import type { ShieldConfig } from '../types/electrical';

interface ShareShieldModalProps {
  shield: ShieldConfig;
  onClose: () => void;
}

export function ShareShieldModal({ shield, onClose }: ShareShieldModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const shareUrl = useMemo(() => {
    const param = encodeShieldToShareParam(shield, true);
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#builder?s=${param}`;
  }, [shield]);

  const qrSvg = useMemo(() => {
    try {
      return renderSVG(shareUrl, {
        ecc: 'L',
        border: 2,
        pixelSize: 4,
        blackColor: '#1e2d3d',
        whiteColor: '#ffffff',
      });
    } catch {
      return null;
    }
  }, [shareUrl]);

  const isTooLongForQr = shareUrl.length > 2200;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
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
      aria-label="Поделиться щитом"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div
          className="card-header"
          style={{ marginBottom: 10, flexWrap: 'nowrap', alignItems: 'flex-start' }}
        >
          <h3 className="card-title" style={{ minWidth: 0 }}>
            <QrCode size={18} color="var(--copper)" style={{ flexShrink: 0 }} />
            <span>Поделиться щитом (ссылка и QR)</span>
          </h3>
          <button
            type="button"
            className="btn btn-icon btn-sm"
            style={{ flexShrink: 0 }}
            aria-label="Закрыть окно"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', marginBottom: 12 }}>
          Весь проект щита закодирован прямо в ссылке — без серверов и регистрации. Можно наклеить QR-код на дверцу щита для быстрого доступа со смартфона.
        </p>

        <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            className="input mono"
            style={{ fontSize: '0.78rem', minWidth: 180, flex: '1 1 200px' }}
            readOnly
            value={shareUrl}
            aria-label="Ссылка для отправки щита"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="btn btn-primary btn-sm" style={{ flex: '1 0 auto' }} onClick={copyLink}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Скопировано' : 'Копировать'}
          </button>
        </div>

        {qrSvg && !isTooLongForQr ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 12, background: '#fff', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div
              style={{ width: 220, height: 220, display: 'grid', placeItems: 'center' }}
              dangerouslySetInnerHTML={{ __html: qrSvg.replace('<svg ', '<svg style="width:100%;height:100%;" ') }}
            />
            <span className="mono" style={{ fontSize: '0.72rem', color: '#475569' }}>
              Длина ссылки: {shareUrl.length} симв.
            </span>
            <button type="button" className="btn btn-sm" onClick={downloadQr}>
              <Download size={14} />
              Скачать QR (SVG) для дверцы
            </button>
          </div>
        ) : (
          <div className="callout warn">
            <div>
              Щит очень большой ({shareUrl.length} симв. в ссылке) — QR-код получится слишком плотным для камеры.
              Используйте кнопку <strong>«Копировать»</strong> выше или экспорт в JSON.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
