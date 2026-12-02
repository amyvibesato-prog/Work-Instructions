import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Check,
  Undo2,
  RotateCcw,
  MoveUpRight,
  Square,
  PenTool,
  Type,
} from 'lucide-react';
import { StepPhoto } from '../types';

interface PhotoAnnotatorModalProps {
  photo: StepPhoto | null;
  onSave: (updatedDataUrl: string) => void;
  onClose: () => void;
}

type ToolType = 'arrow' | 'rect' | 'pen' | 'text';

interface DrawAction {
  tool: ToolType;
  color: string;
  lineWidth: number;
  points?: { x: number; y: number }[];
  startX?: number;
  startY?: number;
  endX?: number;
  endY?: number;
  text?: string;
}

const COLORS = [
  { id: '#ef4444', label: 'Червоний' },
  { id: '#f59e0b', label: 'Жовтий' },
  { id: '#0284c7', label: 'Синій' },
  { id: '#10b981', label: 'Зелений' },
];

export const PhotoAnnotatorModal: React.FC<PhotoAnnotatorModalProps> = ({
  photo,
  onSave,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [tool, setTool] = useState<ToolType>('arrow');
  const [color, setColor] = useState<string>('#ef4444');
  const [lineWidth, setLineWidth] = useState<number>(4);
  const [actions, setActions] = useState<DrawAction[]>([]);
  const [currentAction, setCurrentAction] = useState<DrawAction | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [textInputPrompt, setTextInputPrompt] = useState<{ x: number; y: number; value: string } | null>(null);

  useEffect(() => {
    if (!photo) return;
    setActions([]);
    setCurrentAction(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = img.naturalWidth || 800;
      canvas.height = img.naturalHeight || 600;
      renderCanvas(img, [], null);
    };
    img.src = photo.dataUrl;
  }, [photo]);

  const drawSingleAction = (ctx: CanvasRenderingContext2D, act: DrawAction) => {
    ctx.save();
    ctx.strokeStyle = act.color;
    ctx.fillStyle = act.color;
    ctx.lineWidth = act.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (act.tool === 'rect' && act.startX !== undefined && act.startY !== undefined && act.endX !== undefined && act.endY !== undefined) {
      ctx.strokeRect(
        act.startX,
        act.startY,
        act.endX - act.startX,
        act.endY - act.startY
      );
    } else if (act.tool === 'arrow' && act.startX !== undefined && act.startY !== undefined && act.endX !== undefined && act.endY !== undefined) {
      const headLen = Math.max(14, act.lineWidth * 3.5);
      const dx = act.endX - act.startX;
      const dy = act.endY - act.startY;
      const angle = Math.atan2(dy, dx);
      ctx.beginPath();
      ctx.moveTo(act.startX, act.startY);
      ctx.lineTo(act.endX, act.endY);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(act.endX, act.endY);
      ctx.lineTo(
        act.endX - headLen * Math.cos(angle - Math.PI / 6),
        act.endY - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        act.endX - headLen * Math.cos(angle + Math.PI / 6),
        act.endY - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (act.tool === 'pen' && act.points && act.points.length > 0) {
      ctx.beginPath();
      ctx.moveTo(act.points[0].x, act.points[0].y);
      for (let i = 1; i < act.points.length; i++) {
        ctx.lineTo(act.points[i].x, act.points[i].y);
      }
      ctx.stroke();
    } else if (act.tool === 'text' && act.text && act.startX !== undefined && act.startY !== undefined) {
      const fontSize = Math.max(16, act.lineWidth * 5);
      ctx.font = `bold ${fontSize}px "Segoe UI", sans-serif`;
      const metrics = ctx.measureText(act.text);
      const pad = 6;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(
        act.startX - pad,
        act.startY - fontSize - pad / 2,
        metrics.width + pad * 2,
        fontSize + pad * 1.5
      );
      ctx.fillStyle = act.color;
      ctx.fillText(act.text, act.startX, act.startY);
    }
    ctx.restore();
  };

  const renderCanvas = (
    img: HTMLImageElement | null,
    list: DrawAction[],
    active: DrawAction | null
  ) => {
    const canvas = canvasRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const a of list) {
      drawSingleAction(ctx, a);
    }
    if (active) {
      drawSingleAction(ctx, active);
    }
  };

  useEffect(() => {
    renderCanvas(imgRef.current, actions, currentAction);
  }, [actions, currentAction]);

  if (!photo) return null;

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCanvasCoords(e);
    const scaleFactor = Math.max(1, (canvasRef.current?.width || 800) / 800);
    const scaledWidth = Math.round(lineWidth * scaleFactor);

    if (tool === 'text') {
      setTextInputPrompt({ x, y, value: '' });
      return;
    }

    setIsDrawing(true);
    if (tool === 'pen') {
      setCurrentAction({
        tool: 'pen',
        color,
        lineWidth: scaledWidth,
        points: [{ x, y }],
      });
    } else {
      setCurrentAction({
        tool,
        color,
        lineWidth: scaledWidth,
        startX: x,
        startY: y,
        endX: x,
        endY: y,
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentAction) return;
    const { x, y } = getCanvasCoords(e);
    if (currentAction.tool === 'pen') {
      setCurrentAction({
        ...currentAction,
        points: [...(currentAction.points || []), { x, y }],
      });
    } else {
      setCurrentAction({
        ...currentAction,
        endX: x,
        endY: y,
      });
    }
  };

  const handleMouseUp = () => {
    if (!isDrawing || !currentAction) return;
    setIsDrawing(false);
    setActions((prev) => [...prev, currentAction]);
    setCurrentAction(null);
  };

  const handleAddTextConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInputPrompt || !textInputPrompt.value.trim()) {
      setTextInputPrompt(null);
      return;
    }
    const scaleFactor = Math.max(1, (canvasRef.current?.width || 800) / 800);
    setActions((prev) => [
      ...prev,
      {
        tool: 'text',
        color,
        lineWidth: Math.round(lineWidth * scaleFactor),
        startX: textInputPrompt.x,
        startY: textInputPrompt.y,
        text: textInputPrompt.value.trim(),
      },
    ]);
    setTextInputPrompt(null);
  };

  const handleSaveAnnotated = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    onSave(dataUrl);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 animate-fadeIn">
      <div className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[94vh] overflow-hidden">
        {/* Toolbar */}
        <div className="px-5 py-3 bg-slate-900 text-white border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-200 mr-2">
              Позначки на фото:
            </span>
            <button
              type="button"
              onClick={() => setTool('arrow')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                tool === 'arrow' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <MoveUpRight className="w-3.5 h-3.5" />
              <span>Стрілка</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('rect')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                tool === 'rect' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Square className="w-3.5 h-3.5" />
              <span>Рамка</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('pen')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                tool === 'pen' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <PenTool className="w-3.5 h-3.5" />
              <span>Маркер</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('text')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                tool === 'text' ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Підпис</span>
            </button>

            <div className="h-5 w-px bg-slate-700 mx-1" />

            {/* Colors */}
            <div className="flex items-center gap-1.5">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                    color === c.id ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.id }}
                  title={c.label}
                />
              ))}
            </div>

            <div className="h-5 w-px bg-slate-700 mx-1" />

            <button
              type="button"
              onClick={() => setActions((prev) => prev.slice(0, -1))}
              disabled={actions.length === 0}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
              title="Скасувати останню дію"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Назад</span>
            </button>
            <button
              type="button"
              onClick={() => setActions([])}
              disabled={actions.length === 0}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
              title="Очистити всі позначки"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Очистити</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveAnnotated}
              className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Check className="w-4 h-4" />
              <span>Зберегти на фото</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Text input bar if placing text */}
        {textInputPrompt && (
          <form
            onSubmit={handleAddTextConfirm}
            className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 flex items-center gap-2 text-xs"
          >
            <span className="font-bold text-amber-900 dark:text-amber-200">
              Текст підпису на фото:
            </span>
            <input
              type="text"
              value={textInputPrompt.value}
              onChange={(e) => setTextInputPrompt({ ...textInputPrompt, value: e.target.value })}
              placeholder="Введіть текст позначки..."
              autoFocus
              className="flex-1 px-3 py-1 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
            >
              Додати підпис
            </button>
            <button
              type="button"
              onClick={() => setTextInputPrompt(null)}
              className="px-2.5 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              Скасувати
            </button>
          </form>
        )}

        {/* Canvas Workspace */}
        <div className="flex-1 overflow-auto p-6 bg-slate-950 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-2xl border border-slate-700 cursor-crosshair bg-white"
          />
        </div>
      </div>
    </div>
  );
};
