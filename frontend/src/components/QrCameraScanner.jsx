import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, CameraOff, AlertCircle } from 'lucide-react';

/**
 * Browser camera QR scanner powered by html5-qrcode (Apache-2.0, zero-cost).
 * Debounces identical consecutive scans and exposes clean start/stop controls.
 */
const QrCameraScanner = ({ onScan, elementId = 'campussync-qr-reader' }) => {
  const scannerRef = useRef(null);
  const lastScanRef = useRef({ text: '', at: 0 });
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const stopScanner = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignore teardown race when unmounting
      }
    }
    setActive(false);
  };

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  const startScanner = async () => {
    setError('');
    setStarting(true);
    try {
      await stopScanner();
      const html5Qr = new Html5Qrcode(elementId);
      scannerRef.current = html5Qr;

      await html5Qr.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (decodedText === lastScanRef.current.text && now - lastScanRef.current.at < 3000) {
            return;
          }
          lastScanRef.current = { text: decodedText, at: now };
          onScan?.(decodedText);
        },
        () => {
          // Ignore normal per-frame "no QR code found" messages
        }
      );
      setActive(true);
    } catch (err) {
      scannerRef.current = null;
      setActive(false);
      setError(
        err?.message?.includes('Permission')
          ? 'Camera permission denied. Allow camera access or paste the code manually below.'
          : 'Could not start camera scanner on this device. Use manual code entry below.'
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-brand-off-white border border-brand-gray-light space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-brand-black">
          <Camera size={15} className="text-amber-500" />
          <span>Camera QR Scanner</span>
        </div>
        {active ? (
          <button
            type="button"
            onClick={stopScanner}
            className="btn-pill-outline btn-pill-sm text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CameraOff size={13} /> STOP CAMERA
          </button>
        ) : (
          <button
            type="button"
            disabled={starting}
            onClick={startScanner}
            className="btn-pill-black btn-pill-sm text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Camera size={13} /> {starting ? 'STARTING...' : 'START CAMERA SCAN'}
          </button>
        )}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-start gap-2">
          <AlertCircle size={14} className="shrink-0 mt-0.5 text-amber-600" />
          <span>{error}</span>
        </div>
      )}

      <div
        id={elementId}
        className={`w-full overflow-hidden rounded-xl bg-black/90 transition-all ${active || starting ? 'min-h-[260px]' : 'h-0'}`}
      />
    </div>
  );
};

export default QrCameraScanner;
