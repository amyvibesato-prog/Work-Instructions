import React from 'react';
import { X, Download } from 'lucide-react';
import { StepPhoto } from '../types';
import { saveAttachmentOrPhotoAs } from '../services/storage';

interface PhotoLightboxProps {
  photo: StepPhoto | null;
  onClose: () => void;
}

export const PhotoLightbox: React.FC<PhotoLightboxProps> = ({ photo, onClose }) => {
  if (!photo) return null;

  const handleDownload = () => {
    saveAttachmentOrPhotoAs({
      name: photo.name || 'photo.png',
      dataUrl: photo.dataUrl,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[90vh] flex flex-col bg-slate-900 rounded-xl overflow-hidden shadow-2xl border border-slate-700"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 border-b border-slate-800 text-slate-200">
          <span className="text-sm font-medium truncate max-w-md">{photo.name}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownload}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              title="Завантажити фото"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
              title="Закрити"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image content */}
        <div className="flex items-center justify-center p-4 bg-slate-950 overflow-auto">
          <img
            src={photo.dataUrl}
            alt={photo.name}
            className="max-h-[75vh] max-w-full object-contain rounded"
          />
        </div>
      </div>
    </div>
  );
};
