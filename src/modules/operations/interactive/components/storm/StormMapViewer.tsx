import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useRef, useState } from 'react';

interface Props {
  src: string | null;
  title: string;
  meta: string;
  onClose: () => void;
}

export const StormMapViewer: React.FC<Props> = ({ src, title, meta, onClose }) => {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0 });
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => afterCommit(() => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  }), [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') setScale((s) => Math.min(5, +(s + 0.25).toFixed(2)));
      if (e.key === '-') setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)));
      if (e.key === '0') { setScale(1); setPos({ x: 0, y: 0 }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div className="sc-viewer" role="dialog" aria-modal="true" aria-label="展望图高清查看">
      <div className="sc-viewer-bar">
        <b>{title}</b>
        <span className="mono" style={{ fontSize: 12, color: '#a9b3ab' }}>{meta}</span>
        <div className="sc-viewer-btns">
          <button type="button" onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))} aria-label="缩小">－</button>
          <span className="mono" style={{ fontSize: 12, minWidth: 44, textAlign: 'center' }}>{Math.round(scale * 100)}%</span>
          <button type="button" onClick={() => setScale((s) => Math.min(5, +(s + 0.25).toFixed(2)))} aria-label="放大">＋</button>
          <button type="button" onClick={() => { setScale(1); setPos({ x: 0, y: 0 }); }}>重置</button>
          <a href={src} target="_blank" rel="noopener noreferrer" download>下载原图</a>
          <button type="button" onClick={onClose}>✕ 关闭</button>
        </div>
      </div>
      <div
        className="sc-viewer-stage"
        style={{ touchAction: 'none' }}
        onWheel={(e) => {
          e.preventDefault();
          setScale((s) => Math.min(5, Math.max(0.5, +(s + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2))));
        }}
        onDoubleClick={() => {
          if (scale > 1.2) { setScale(1); setPos({ x: 0, y: 0 }); }
          else setScale(2.4);
        }}
        onMouseDown={(e) => { setDragging(true); dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y }; }}
        onMouseMove={(e) => {
          if (!dragRef.current.active) return;
          setPos({ x: dragRef.current.ox + (e.clientX - dragRef.current.sx), y: dragRef.current.oy + (e.clientY - dragRef.current.sy) });
        }}
        onMouseUp={() => { setDragging(false); dragRef.current.active = false; }}
        onMouseLeave={() => { setDragging(false); dragRef.current.active = false; }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            pinchRef.current = { dist: d, scale };
            setDragging(false); dragRef.current.active = false;
          } else if (e.touches.length === 1) {
            setDragging(true); dragRef.current = { active: true, sx: e.touches[0].clientX, sy: e.touches[0].clientY, ox: pos.x, oy: pos.y };
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchRef.current) {
            const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
            setScale(Math.min(5, Math.max(0.5, +(pinchRef.current.scale * (d / pinchRef.current.dist)).toFixed(2))));
          } else if (e.touches.length === 1 && dragRef.current.active) {
            setPos({ x: dragRef.current.ox + (e.touches[0].clientX - dragRef.current.sx), y: dragRef.current.oy + (e.touches[0].clientY - dragRef.current.sy) });
          }
        }}
        onTouchEnd={() => { setDragging(false); dragRef.current.active = false; pinchRef.current = null; }}
      >
        <ProductImage
          src={src}
          alt={title}
          style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, transition: dragging ? 'none' : 'transform 0.08s ease' }}
        />
      </div>
    </div>
  );
};
