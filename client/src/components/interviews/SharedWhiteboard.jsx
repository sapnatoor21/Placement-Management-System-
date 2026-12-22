import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Minus, ArrowUpRight, Square, Circle, Eraser, Type, Undo2, Trash2, Download } from 'lucide-react';

const TOOLS = [
  { id: 'pen', label: 'Pen', icon: Pencil },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'rect', label: 'Rect', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
];

const COLORS = ['#20245B', '#3154B8', '#059669', '#D97706', '#DC2626', '#7C3AED'];

function drawElement(ctx, el) {
  if (!el) return;
  ctx.save();
  const isEraser = el.tool === 'eraser';
  ctx.strokeStyle = isEraser ? '#FFFFFF' : el.color || '#20245B';
  ctx.fillStyle = el.color || '#20245B';
  ctx.lineWidth = isEraser ? (el.lineWidth || 3) * 4 : el.lineWidth || 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (el.tool === 'pen' || el.tool === 'eraser') {
    const pts = el.points || [];
    if (pts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      if (pts.length === 1) ctx.lineTo(pts[0].x + 0.5, pts[0].y + 0.5);
      ctx.stroke();
    }
  } else if (el.tool === 'line' || el.tool === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(el.x1, el.y1);
    ctx.lineTo(el.x2, el.y2);
    ctx.stroke();
    if (el.tool === 'arrow') {
      const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
      const len = 12;
      ctx.beginPath();
      ctx.moveTo(el.x2, el.y2);
      ctx.lineTo(el.x2 - len * Math.cos(angle - Math.PI / 6), el.y2 - len * Math.sin(angle - Math.PI / 6));
      ctx.moveTo(el.x2, el.y2);
      ctx.lineTo(el.x2 - len * Math.cos(angle + Math.PI / 6), el.y2 - len * Math.sin(angle + Math.PI / 6));
      ctx.stroke();
    }
  } else if (el.tool === 'rect') {
    ctx.strokeRect(el.x1, el.y1, el.x2 - el.x1, el.y2 - el.y1);
  } else if (el.tool === 'circle') {
    const rx = Math.abs(el.x2 - el.x1) / 2;
    const ry = Math.abs(el.y2 - el.y1) / 2;
    const cx = Math.min(el.x1, el.x2) + rx;
    const cy = Math.min(el.y1, el.y2) + ry;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (el.tool === 'text' && el.text) {
    ctx.font = '600 15px "DM Sans", sans-serif';
    ctx.fillText(el.text, el.x1, el.y1);
  }
  ctx.restore();
}

export const SharedWhiteboard = ({ elements = [], onEmitOp }) => {
  const canvasRef = useRef(null);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState('#20245B');
  const [lineWidth, setLineWidth] = useState(2.5);
  const [draft, setDraft] = useState(null);
  const [textPromptPos, setTextPromptPos] = useState(null);
  const [textInput, setTextInput] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle dot grid
    ctx.fillStyle = '#E5E9F5';
    for (let x = 24; x < canvas.width; x += 24) {
      for (let y = 24; y < canvas.height; y += 24) {
        ctx.fillRect(x, y, 1.5, 1.5);
      }
    }

    for (const el of elements) {
      drawElement(ctx, el);
    }
    if (draft) {
      drawElement(ctx, draft);
    }
  }, [elements, draft]);

  const getCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: Math.round((e.clientX - rect.left) * scaleX),
      y: Math.round((e.clientY - rect.top) * scaleY),
    };
  };

  const handlePointerDown = (e) => {
    const pt = getCoords(e);
    if (tool === 'text') {
      setTextPromptPos(pt);
      setTextInput('');
      return;
    }
    const id = `wb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (tool === 'pen' || tool === 'eraser') {
      setDraft({ id, tool, color, lineWidth, points: [pt] });
    } else {
      setDraft({ id, tool, color, lineWidth, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerMove = (e) => {
    if (!draft) return;
    const pt = getCoords(e);
    if (draft.tool === 'pen' || draft.tool === 'eraser') {
      setDraft((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
    } else {
      setDraft((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
    }
  };

  const handlePointerUp = () => {
    if (!draft) return;
    onEmitOp?.({ op: 'add', element: draft });
    setDraft(null);
  };

  const commitText = (e) => {
    e.preventDefault();
    if (textPromptPos && textInput.trim()) {
      onEmitOp?.({
        op: 'add',
        element: {
          id: `wb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          tool: 'text',
          color,
          x1: textPromptPos.x,
          y1: textPromptPos.y,
          text: textInput.trim(),
        },
      });
    }
    setTextPromptPos(null);
    setTextInput('');
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `interview_whiteboard_${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="rounded-xl border border-[#DCE3F5] bg-white overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] bg-[#F8FAFF] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {TOOLS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              title={label}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                tool === id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#46527F] hover:bg-[#EEF0FF]'
              }`}
            >
              <Icon size={13} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
                className={`h-5 w-5 rounded-full border-2 ${color === c ? 'border-[#20245B] scale-110' : 'border-white'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
          <select
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="rounded-lg border border-[#DCE3F5] bg-white px-2 py-1 text-xs"
            aria-label="Stroke width"
          >
            <option value={2}>Thin</option>
            <option value={3.5}>Medium</option>
            <option value={6}>Thick</option>
          </select>
          <button
            type="button"
            onClick={() => onEmitOp?.({ op: 'undo' })}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
          >
            <Undo2 size={13} /> Undo
          </button>
          <button
            type="button"
            onClick={() => onEmitOp?.({ op: 'clear' })}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 size={13} /> Clear
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
          >
            <Download size={13} /> PNG
          </button>
        </div>
      </div>

      {textPromptPos && (
        <form onSubmit={commitText} className="flex items-center gap-2 border-b border-[#EDF0F7] bg-blue-50 px-4 py-2">
          <span className="text-xs font-semibold text-[#20245B]">Add Text Label:</span>
          <input
            type="text"
            autoFocus
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Type annotation and press Enter..."
            className="flex-1 rounded-lg border border-[#DCE3F5] bg-white px-3 py-1 text-xs"
          />
          <button type="submit" className="rounded-lg bg-[#3154B8] px-3 py-1 text-xs font-bold text-white">
            Place
          </button>
          <button type="button" onClick={() => setTextPromptPos(null)} className="text-xs text-[#66739A]">
            Cancel
          </button>
        </form>
      )}

      <div className="bg-white p-2">
        <canvas
          ref={canvasRef}
          width={960}
          height={460}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="w-full h-[380px] sm:h-[440px] cursor-crosshair rounded-lg border border-[#EDF0F7] touch-none"
        />
      </div>
    </div>
  );
};

export default SharedWhiteboard;
