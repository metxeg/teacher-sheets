import React, { useState, useEffect } from 'react';
import { X, Upload, Link as LinkIcon, Image as ImageIcon, Check, Sparkles, Loader2 } from 'lucide-react';
import { RecipeSheet } from '../types';
import { compressImageDataUrl } from '../utils/imageCompression';

interface ImageChangeModalProps {
  isOpen: boolean;
  recipe: RecipeSheet | null;
  onClose: () => void;
  onSaveImage: (recipeId: string, newImageUrl: string) => void;
}

export const ImageChangeModal: React.FC<ImageChangeModalProps> = ({
  isOpen,
  recipe,
  onClose,
  onSaveImage,
}) => {
  const [activeTab, setActiveTab] = useState<'ai' | 'upload' | 'url'>('ai');
  const [urlInput, setUrlInput] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  useEffect(() => {
    if (isOpen && recipe) {
      setPreviewUrl(recipe.imageUrl || '');
      setUrlInput(recipe.imageUrl || '');
      setErrorMsg(null);
      setIsGeneratingAi(false);
    }
  }, [isOpen, recipe?.id, recipe?.imageUrl]);

  if (!isOpen || !recipe) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMsg('Por favor selecciona un archivo de imagen (JPG, PNG, WEBP).');
      return;
    }

    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = async () => {
      const raw = reader.result as string;
      const compressed = await compressImageDataUrl(raw);
      setPreviewUrl(compressed);
      setUrlInput(compressed);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateWithAi = async () => {
    setIsGeneratingAi(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/generate-dish-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: recipe.title,
          category: recipe.category,
          description: recipe.subtitle,
          ingredients: recipe.ingredients,
          presentation: recipe.presentation,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.imageUrl) {
        throw new Error(data.error || 'No se pudo generar la fotografía del plato.');
      }
      const compressed = await compressImageDataUrl(data.imageUrl);
      setPreviewUrl(compressed);
      setUrlInput(compressed);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al generar la fotografía con IA.');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const handleApply = () => {
    if (!previewUrl) {
      setErrorMsg('Genera una fotografía con IA, sube una imagen o introduce una URL.');
      return;
    }
    onSaveImage(recipe.id, previewUrl);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-950 via-slate-900 to-emerald-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-400 text-slate-950 rounded-xl shadow-md">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold font-serif uppercase tracking-tight">
                Fotografía del Plato
              </h2>
              <p className="text-xs text-amber-200 truncate max-w-xs">
                {recipe.title}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-5 text-xs">
          
          {/* Current Preview Box */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-700 block uppercase tracking-wider text-[11px]">
                Vista Previa de la Imagen:
              </label>
              <span className="text-[10px] text-emerald-800 font-bold">
                {previewUrl ? '✓ Foto lista' : 'Sin foto'}
              </span>
            </div>
            <div className="relative h-52 rounded-2xl overflow-hidden border-2 border-slate-300 bg-slate-100 flex items-center justify-center shadow-inner">
              {isGeneratingAi ? (
                <div className="text-center p-4 text-emerald-900 space-y-2">
                  <Loader2 className="w-8 h-8 mx-auto animate-spin text-amber-500" />
                  <p className="font-bold">Creando fotografía acorde con "{recipe.title}"...</p>
                </div>
              ) : previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Vista previa"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="text-center p-4 text-slate-400 space-y-1">
                  <ImageIcon className="w-8 h-8 mx-auto text-slate-300" />
                  <p>Genera una foto con IA, sube una imagen o introduce un enlace URL</p>
                </div>
              )}
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 font-bold text-[11px]">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === 'ai' ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Generar con IA
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === 'upload' ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Upload className="w-3.5 h-3.5" /> Subir Foto
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('url')}
              className={`py-2 rounded-xl flex items-center justify-center gap-1 transition-all cursor-pointer ${
                activeTab === 'url' ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" /> Enlace URL
            </button>
          </div>

          {/* TAB 1: AI PHOTO GENERATION */}
          {activeTab === 'ai' && (
            <div className="space-y-3 bg-amber-50/60 p-4 rounded-2xl border border-amber-200">
              <p className="text-slate-700 leading-relaxed">
                Genera una fotografía gastronómica realista teniendo en cuenta el título <strong>({recipe.title})</strong>, sus ingredientes y la descripción de emplatado.
              </p>
              <button
                type="button"
                onClick={handleGenerateWithAi}
                disabled={isGeneratingAi}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl shadow-sm transition-all disabled:opacity-50 cursor-pointer"
              >
                {isGeneratingAi ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generando fotografía del plato...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-950" />
                    <span>{previewUrl ? 'Regenerar Fotografía con IA' : 'Generar Fotografía con IA'}</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* TAB 2: FILE UPLOAD */}
          {activeTab === 'upload' && (
            <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <label className="block text-slate-700 font-bold">
                Selecciona una foto desde tu ordenador o móvil:
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="block w-full text-xs text-slate-600 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-900 file:text-white hover:file:bg-emerald-800 cursor-pointer"
              />
              <p className="text-[11px] text-slate-500">Formatos compatibles: JPG, PNG, WEBP.</p>
            </div>
          )}

          {/* TAB 3: URL INPUT */}
          {activeTab === 'url' && (
            <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
              <label className="block text-slate-700 font-bold">
                Pega la dirección web (URL) de la imagen:
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setPreviewUrl(e.target.value);
                }}
                placeholder="https://ejemplo.com/imagen-de-plato.jpg"
                className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-slate-900 font-mono text-xs focus:ring-2 focus:ring-emerald-800 focus:outline-none"
              />
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl font-medium text-xs">
              {errorMsg}
            </div>
          )}

          {/* Modal Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={handleApply}
              disabled={isGeneratingAi}
              className="flex items-center gap-2 px-5 py-2 bg-emerald-900 hover:bg-emerald-950 text-white font-bold rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-amber-400" />
              <span>Guardar Fotografía</span>
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};
