import React, { useRef, useState, useEffect } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { RecipeFolder, RecipeSheet } from '../types';
import { ALL_ALLERGENS, formatAllergenName } from '../utils/calculations';
import { ImageChangeModal } from './ImageChangeModal';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import {
  Printer,
  Download,
  FileDown,
  Loader2,
  Edit,
  Copy,
  Trash2,
  Sparkles,
  ArrowLeft,
  Clock,
  Flame,
  Scale,
  GraduationCap,
  AlertTriangle,
  Star,
  CheckCircle2,
  Utensils,
  BookOpen,
  ChefHat,
  Info,
  ShieldAlert,
  Thermometer,
  Layers,
  Folder,
  Image as ImageIcon,
  PenTool,
  Stamp,
  Check,
  Sliders,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  X
} from 'lucide-react';

const WATERMARK_SIGNATURE_SRC = '/assets/aistudio/Miriam_Echezarreta_Garc_a_Culinary_Signature_6a1cb032.png';

interface OfficialPdfSheetViewProps {
  recipe: RecipeSheet;
  onBack: () => void;
  onEdit: (recipe: RecipeSheet) => void;
  onDuplicate: (recipe: RecipeSheet) => void;
  onDelete: (id: string) => void;
  onUpdateImage?: (recipeId: string, newImageUrl: string) => void;
  onGenerateImage?: (recipe: RecipeSheet) => void;
  isGeneratingImage?: boolean;
  folders?: RecipeFolder[];
  onMoveFolder?: (recipeId: string, folderId: string) => void;
}

interface GeneratedPdfData {
  blobUrl: string;
  fileName: string;
  pageCount: number;
  fileSizeMb: string;
}

export const OfficialPdfSheetView: React.FC<OfficialPdfSheetViewProps> = ({
  recipe,
  onBack,
  onEdit,
  onDuplicate,
  onDelete,
  onUpdateImage,
  onGenerateImage,
  isGeneratingImage,
  folders = [],
  onMoveFolder,
}) => {
  const printRef = useRef<HTMLDivElement>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  // Preloaded Base64 Watermark to completely avoid any CORS or tainted canvas errors in html2canvas
  const [watermarkDataUri, setWatermarkDataUri] = useState<string>(WATERMARK_SIGNATURE_SRC);

  useEffect(() => {
    // Convert signature image to data URI on mount for instant zero-network capture
    fetch(WATERMARK_SIGNATURE_SRC)
      .then((res) => {
        if (!res.ok) throw new Error('Watermark fetch failed');
        return res.blob();
      })
      .then((blob) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            setWatermarkDataUri(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch((err) => {
        console.warn('No se pudo precargar la marca de agua como data URI:', err);
      });
  }, []);

  // Watermark state (Miriam Echezarreta García culinary signature)
  const [watermarkEnabled, setWatermarkEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('teachersheet_watermark_enabled');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [watermarkOpacity, setWatermarkOpacity] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('teachersheet_watermark_opacity');
      return saved ? parseFloat(saved) : 0.14;
    } catch {
      return 0.14;
    }
  });

  const [showWatermarkPopover, setShowWatermarkPopover] = useState(false);

  const handleToggleWatermark = (val: boolean) => {
    setWatermarkEnabled(val);
    try {
      localStorage.setItem('teachersheet_watermark_enabled', String(val));
    } catch {}
  };

  const handleChangeOpacity = (op: number) => {
    setWatermarkOpacity(op);
    try {
      localStorage.setItem('teachersheet_watermark_opacity', String(op));
    } catch {}
  };

  // PDF Generation State & Modal
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [pdfSuccess, setPdfSuccess] = useState(false);
  const [pdfStatusMessage, setPdfStatusMessage] = useState<string | null>(null);
  const [pdfErrorMessage, setPdfErrorMessage] = useState<string | null>(null);
  const [generatedPdf, setGeneratedPdf] = useState<GeneratedPdfData | null>(null);
  const [showPdfModal, setShowPdfModal] = useState(false);

  // Helper to safely load external image as Data URI to avoid canvas taint
  const safeLoadImageDataUri = async (url: string): Promise<string | null> => {
    if (!url) return null;
    if (url.startsWith('data:')) return url;
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return null;
      const blob = await res.blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };

  const handleDownloadPdf = async () => {
    if (!printRef.current || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setPdfStatusMessage('Preparando ficha técnica y marca de agua oficial...');
    setPdfErrorMessage(null);

    try {
      const element = printRef.current;

      // Preload image as safe data URI if available
      let safeRecipeImageDataUri: string | null = null;
      if (recipe.imageUrl) {
        setPdfStatusMessage('Procesando fotografía de la receta...');
        safeRecipeImageDataUri = await safeLoadImageDataUri(recipe.imageUrl);
      }

      setPdfStatusMessage('Renderizando documento A4 en alta resolución...');

      // Render the sheet container to canvas with high fidelity
      const canvas = await html2canvas(element, {
        scale: 2, // 2x sharp print quality (retina)
        useCORS: true,
        allowTaint: false, // Disallow tainting so toDataURL never fails
        backgroundColor: '#ffffff',
        logging: false,
        imageTimeout: 8000,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc) => {
          // If the recipe image was converted to safe Data URI, apply it to cloned document
          if (safeRecipeImageDataUri) {
            const photo = clonedDoc.querySelector('img[alt="' + recipe.title.replace(/"/g, '\\"') + '"]') as HTMLImageElement;
            if (photo) photo.src = safeRecipeImageDataUri;
          } else if (recipe.imageUrl) {
            // If external image cannot be fetched via CORS, hide it in the cloned PDF canvas to avoid failing render
            const photo = clonedDoc.querySelector('img[alt="' + recipe.title.replace(/"/g, '\\"') + '"]') as HTMLImageElement;
            if (photo) {
              photo.style.display = 'none';
            }
          }

          // Ensure all watermark images use the preloaded data URI
          if (watermarkDataUri) {
            const watermarkImgs = clonedDoc.querySelectorAll('img[alt*="Miriam Echezarreta García"]');
            watermarkImgs.forEach((img) => {
              (img as HTMLImageElement).src = watermarkDataUri;
            });
          }
        },
      });

      setPdfStatusMessage('Compilando páginas de documento PDF...');

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });

      const pdfWidth = pdf.internal.pageSize.getWidth(); // 210mm
      const pdfHeight = pdf.internal.pageSize.getHeight(); // 297mm

      // Margins for clean professional document
      const margin = 6;
      const contentWidth = pdfWidth - margin * 2; // 198mm
      const pageAvailableHeight = pdfHeight - margin * 2; // 285mm

      // Slicing math to prevent page overlap or clipping
      const pageCanvasHeight = Math.floor((canvas.width * pageAvailableHeight) / contentWidth);
      let renderedHeight = 0;
      let pageIndex = 0;

      while (renderedHeight < canvas.height) {
        if (pageIndex > 0) {
          pdf.addPage();
        }

        const sliceHeight = Math.min(pageCanvasHeight, canvas.height - renderedHeight);
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = sliceHeight;

        const ctx = pageCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
          ctx.drawImage(
            canvas,
            0,
            renderedHeight,
            canvas.width,
            sliceHeight,
            0,
            0,
            canvas.width,
            sliceHeight
          );
        }

        const pageImgData = pageCanvas.toDataURL('image/jpeg', 0.95);
        const pageMmHeight = (sliceHeight * contentWidth) / canvas.width;

        pdf.addImage(pageImgData, 'JPEG', margin, margin, contentWidth, pageMmHeight, undefined, 'FAST');

        renderedHeight += sliceHeight;
        pageIndex++;
      }

      const cleanCode = (recipe.code || 'FT').replace(/[^a-zA-Z0-9_-]/g, '');
      const rawTitle = recipe.generalData.denomination || recipe.title || 'Receta';
      const cleanTitle = rawTitle
        .trim()
        .replace(/[^a-zA-Z0-9_\u00C0-\u017F\s-]/g, '')
        .replace(/\s+/g, '_');

      const fileName = `Ficha_Tecnica_${cleanCode}_${cleanTitle}.pdf`;

      // Generate blob and blob URL
      const pdfBlob = pdf.output('blob');
      const pdfBlobUrl = URL.createObjectURL(pdfBlob);
      const sizeMb = (pdfBlob.size / (1024 * 1024)).toFixed(2);

      const generatedData: GeneratedPdfData = {
        blobUrl: pdfBlobUrl,
        fileName,
        pageCount: pageIndex,
        fileSizeMb: sizeMb,
      };

      setGeneratedPdf(generatedData);

      // Attempt automatic download link click
      try {
        const link = document.createElement('a');
        link.href = pdfBlobUrl;
        link.download = fileName;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        setTimeout(() => {
          document.body.removeChild(link);
        }, 1000);
      } catch (dlErr) {
        console.warn('Auto download anchor was blocked or restricted:', dlErr);
      }

      setPdfSuccess(true);
      setPdfStatusMessage('¡Ficha PDF generada con éxito!');
      setShowPdfModal(true);

      setTimeout(() => {
        setPdfSuccess(false);
        setPdfStatusMessage(null);
      }, 5000);
    } catch (err: any) {
      console.error('Error generando archivo PDF:', err);
      setPdfErrorMessage(
        'El navegador bloqueó la captura gráfica automática o la imagen. Se abre el asistente de impresión alternativo.'
      );
      // Fallback to print window immediately
      setTimeout(() => {
        handlePrint();
      }, 500);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrint = () => {
    // Strategy 1: Open an isolated new window with printable stylesheet
    // This bypasses iframe sandbox restrictions (like missing allow-modals) in modern browsers!
    try {
      const printWindow = window.open('', '_blank', 'width=950,height=1050');
      if (printWindow) {
        const headStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
          .map((s) => s.outerHTML)
          .join('\n');

        const sheetEl = document.getElementById('official-pdf-sheet');
        const sheetHtml = sheetEl ? sheetEl.outerHTML : '';

        printWindow.document.open();
        printWindow.document.write(`
          <!DOCTYPE html>
          <html lang="es">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1.0" />
              <title>Ficha Técnica - ${recipe.title}</title>
              ${headStyles}
              <style>
                body {
                  background: #ffffff !important;
                  color: #0f172a !important;
                  margin: 0 !important;
                  padding: 15px !important;
                  -webkit-print-color-adjust: exact !important;
                  print-color-adjust: exact !important;
                }
                #official-pdf-sheet {
                  border: none !important;
                  box-shadow: none !important;
                  padding: 0 !important;
                  max-width: 100% !important;
                }
                @page {
                  size: A4 portrait;
                  margin: 8mm;
                }
                @media print {
                  .print\\:hidden { display: none !important; }
                }
              </style>
            </head>
            <body>
              ${sheetHtml}
              <script>
                window.onload = function() {
                  setTimeout(function() {
                    window.focus();
                    window.print();
                  }, 400);
                };
              </script>
            </body>
          </html>
        `);
        printWindow.document.close();
        return;
      }
    } catch (popupErr) {
      console.warn('Popup para imprimir bloqueado:', popupErr);
    }

    // Strategy 2: Direct window.print() (works in non-sandboxed or allowed environments)
    try {
      window.print();
      return;
    } catch (err) {
      console.warn('window.print() falló en iframe sandboxed:', err);
    }

    // Strategy 3: Generate PDF and open the interactive download & preview modal
    handleDownloadPdf();
  };

  return (
    <div className="space-y-6 pb-12">
      
      {/* Top Action Controls Bar (Hidden when printing) */}
      <div className="print:hidden bg-slate-900 text-white p-4 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-4">
        
        <button
          onClick={onBack}
          className="flex items-center gap-2 px-3 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-xs font-bold transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver al Catálogo</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          
          {onMoveFolder && (
            <div className="flex items-center gap-1.5 bg-slate-800 border border-slate-700 px-3 py-1.5 rounded-xl text-xs">
              <Folder className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-slate-300 font-semibold hidden sm:inline">Carpeta:</span>
              <select
                value={recipe.folderId || ''}
                onChange={(e) => onMoveFolder(recipe.id, e.target.value)}
                className="bg-slate-900 border border-slate-700 text-white rounded-lg px-2 py-1 text-xs font-bold focus:outline-none"
              >
                <option value="">Sin carpeta</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    📁 {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={() => onEdit(recipe)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl text-xs transition-colors shadow-md cursor-pointer"
            title="Modificar cualquier dato, ingrediente, tiempo o texto de esta ficha"
          >
            <Edit className="w-4 h-4 text-emerald-950" />
            <span>Editar Ficha / Corregir</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImageModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer"
          >
            <ImageIcon className="w-4 h-4 text-amber-400" />
            <span>Cambiar Foto</span>
          </button>

          {onGenerateImage && (
            <button
              type="button"
              onClick={() => onGenerateImage(recipe)}
              disabled={isGeneratingImage}
              className="flex items-center gap-1.5 px-3 py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer disabled:opacity-50"
              title="Generar automáticamente una fotografía acorde con esta receta usando IA"
            >
              {isGeneratingImage ? (
                <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-300" />
              )}
              <span>{isGeneratingImage ? 'Creando Foto...' : 'Foto IA'}</span>
            </button>
          )}

          {/* Watermark Configuration Popover & Toggle */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowWatermarkPopover(!showWatermarkPopover)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer border ${
                watermarkEnabled
                  ? 'bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border-emerald-500/50'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-400 border-slate-700'
              }`}
              title="Ajustar o previsualizar marca de agua de Miriam Echezarreta García"
            >
              <PenTool className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Marca de Agua:</span>
              <span className={`font-black ${watermarkEnabled ? 'text-amber-300' : 'text-slate-400'}`}>
                {watermarkEnabled ? 'Miriam E. García ✓' : 'Desactivada'}
              </span>
            </button>

            {showWatermarkPopover && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-4 text-xs text-white z-50 animate-in fade-in zoom-in-95 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-1.5 font-bold text-amber-300">
                    <Stamp className="w-4 h-4 text-amber-400" />
                    <span>Marca de Agua Oficial</span>
                  </div>
                  <button
                    onClick={() => setShowWatermarkPopover(false)}
                    className="text-slate-400 hover:text-white text-xs font-bold p-1"
                  >
                    ✕
                  </button>
                </div>

                <div className="bg-white/95 p-3 rounded-xl border border-slate-300 flex items-center justify-center">
                  <img
                    src={WATERMARK_SIGNATURE_SRC}
                    alt="Firma Culinaria Miriam Echezarreta García"
                    className="h-10 w-auto object-contain"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-medium">Marca en fichas y PDF:</span>
                  <button
                    type="button"
                    onClick={() => handleToggleWatermark(!watermarkEnabled)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      watermarkEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {watermarkEnabled ? 'Activada' : 'Desactivada'}
                  </button>
                </div>

                {watermarkEnabled && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-800">
                    <span className="text-slate-400 text-[11px] block">Opacidad / Intensidad:</span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[
                        { label: 'Sutil (9%)', val: 0.09 },
                        { label: 'Media (14%)', val: 0.14 },
                        { label: 'Marcada (22%)', val: 0.22 },
                      ].map((item) => (
                        <button
                          key={item.val}
                          type="button"
                          onClick={() => handleChangeOpacity(item.val)}
                          className={`py-1 px-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                            Math.abs(watermarkOpacity - item.val) < 0.02
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-[10px] text-slate-400 italic leading-tight">
                  La firma culinaria de Miriam Echezarreta García se coloca como marca de agua en todas las páginas generadas e impresas.
                </p>
              </div>
            )}
          </div>

          {/* Quick Access to Generated PDF Viewer / Download Hub */}
          {generatedPdf && (
            <button
              type="button"
              onClick={() => setShowPdfModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 bg-emerald-950/90 hover:bg-emerald-900 text-emerald-300 border border-emerald-500/60 font-bold rounded-xl text-xs transition-colors shadow-xs cursor-pointer animate-in fade-in"
              title="Abrir el visor integrado y enlaces directos de descarga del PDF generado"
            >
              <Eye className="w-4 h-4 text-emerald-400" />
              <span>Ver PDF Listo ({generatedPdf.pageCount}p)</span>
            </button>
          )}

          {/* Direct Download PDF Button */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isGeneratingPdf}
            className={`flex items-center gap-2 px-4 py-2 font-black rounded-xl text-xs transition-all shadow-md cursor-pointer ${
              pdfSuccess
                ? 'bg-emerald-500 text-white shadow-emerald-900/30'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95 shadow-emerald-950/40'
            } disabled:opacity-75 disabled:cursor-wait`}
            title="Descargar directamente el archivo PDF oficial con la marca de agua y formato A4 a tu dispositivo"
          >
            {isGeneratingPdf ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                <span>{pdfStatusMessage || 'Generando PDF...'}</span>
              </>
            ) : pdfSuccess ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                <span>¡PDF Generado!</span>
              </>
            ) : (
              <>
                <FileDown className="w-4 h-4 text-amber-300" />
                <span>Descargar PDF (.pdf)</span>
              </>
            )}
          </button>

          {/* Secondary Print Button */}
          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold rounded-xl text-xs transition-colors border border-slate-700 shadow-xs cursor-pointer"
            title="Abre la ventana de impresión del navegador (impresora o 'Guardar como PDF')"
          >
            <Printer className="w-4 h-4 text-slate-400" />
            <span>Imprimir en Papel</span>
          </button>

          <button
            onClick={() => onDuplicate(recipe)}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-colors"
          >
            <Copy className="w-4 h-4" />
            <span>Duplicar</span>
          </button>

          <button
            type="button"
            onClick={() => setIsConfirmDeleteOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-rose-950/80 hover:bg-rose-900 text-rose-200 font-bold rounded-xl text-xs transition-colors"
            title="Eliminar Ficha"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar</span>
          </button>

        </div>
      </div>

      {/* PDF Export Floating Notification Toast */}
      {pdfStatusMessage && (
        <div className="print:hidden fixed bottom-6 right-6 z-50 bg-slate-900/95 border-2 border-emerald-500 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs backdrop-blur-md animate-in slide-in-from-bottom-3 duration-200">
          {isGeneratingPdf ? (
            <Loader2 className="w-5 h-5 text-amber-400 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <div>
            <p className="font-bold text-white">{pdfStatusMessage}</p>
            <p className="text-[10px] text-slate-300">
              {isGeneratingPdf
                ? 'Procesando diseño A4 con marca de agua...'
                : 'Ficha lista para guardar o imprimir'}
            </p>
          </div>
          {generatedPdf && !isGeneratingPdf && (
            <button
              onClick={() => setShowPdfModal(true)}
              className="ml-2 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[11px] cursor-pointer"
            >
              Abrir Visor
            </button>
          )}
        </div>
      )}

      {/* Error notification banner if any */}
      {pdfErrorMessage && (
        <div className="print:hidden bg-rose-500/10 border border-rose-500/40 rounded-2xl p-3 text-xs text-rose-200 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{pdfErrorMessage}</span>
          </div>
          <button
            onClick={handlePrint}
            className="px-3 py-1 bg-rose-900/60 hover:bg-rose-800 text-white rounded-lg font-bold text-xs shrink-0 cursor-pointer"
          >
            Abrir Impresión
          </button>
        </div>
      )}

      {/* Tip Banner for Editing */}
      <div className="print:hidden bg-amber-500/10 border border-amber-400/30 rounded-2xl p-3 text-xs text-amber-200 flex items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-2">
          <Edit className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>¿Detectas algún error o dato por ajustar?</strong> Puedes corregir cualquier apartado, ingrediente, peso o texto pulsando el botón <strong className="text-amber-300">"Editar Ficha / Corregir"</strong>.
          </span>
        </div>
        <button
          onClick={() => onEdit(recipe)}
          className="underline font-bold text-amber-300 hover:text-white shrink-0 text-xs"
        >
          Abrir Editor
        </button>
      </div>

      {/* OFFICIAL PDF PRINT CONTAINER (Exact 1:1 Layout of Spanish Culinary School Sheet) */}
      <div
        ref={printRef}
        id="official-pdf-sheet"
        className="relative bg-white border border-slate-300 rounded-2xl shadow-xl max-w-4xl mx-auto p-4 sm:p-6 text-slate-900 font-sans print:p-0 print:border-none print:shadow-none print:max-w-none text-xs leading-snug space-y-4 overflow-hidden"
      >
        {/* PRINT REPEATING WATERMARK: Fixed element that repeats on every printed page in PDF & Print */}
        {watermarkEnabled && (
          <div
            className="hidden print:block print-page-watermark select-none pointer-events-none"
            style={{ opacity: watermarkOpacity }}
          >
            <img
              src={watermarkDataUri || WATERMARK_SIGNATURE_SRC}
              alt="Marca de agua de Miriam Echezarreta García"
              className="w-full h-auto object-contain filter drop-shadow-xs"
            />
          </div>
        )}

        {/* ON-SCREEN WATERMARK OVERLAYS: Non-intrusive subtle background signature layers */}
        {watermarkEnabled && (
          <div
            className="absolute inset-0 z-0 pointer-events-none select-none flex flex-col justify-around items-center overflow-hidden print:hidden"
            style={{ opacity: watermarkOpacity }}
            aria-hidden="true"
          >
            {/* Watermark Upper section */}
            <div className="w-[85%] max-w-[620px] transform -rotate-12 transition-opacity my-12 pointer-events-none">
              <img
                src={watermarkDataUri || WATERMARK_SIGNATURE_SRC}
                alt="Firma Culinaria Miriam Echezarreta García"
                className="w-full h-auto object-contain select-none"
                loading="eager"
              />
            </div>
            {/* Watermark Lower section */}
            <div className="w-[85%] max-w-[620px] transform -rotate-12 transition-opacity my-12 pointer-events-none">
              <img
                src={watermarkDataUri || WATERMARK_SIGNATURE_SRC}
                alt="Firma Culinaria Miriam Echezarreta García"
                className="w-full h-auto object-contain select-none"
                loading="eager"
              />
            </div>
          </div>
        )}

        {/* SHEET CONTENT (Rendered with relative z-10 so text, badges & tables are 100% sharp and readable) */}
        <div className="relative z-10 sheet-print-content space-y-4">

          {/* HEADER BAR */}
          <div className="flex flex-col-reverse sm:flex-row print:flex-row items-center sm:items-stretch justify-between gap-4 border-b-2 border-emerald-900 pb-3">
            
            {/* Badge, Title & Author Seal */}
            <div className="flex-1 space-y-2 w-full min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 bg-emerald-900 text-white px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider max-w-full">
                  <ChefHat className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">FICHA TÉCNICA — {recipe.category}</span>
                </div>

                <div className="bg-emerald-900 text-white px-3 py-1 rounded-md font-mono font-black text-sm shrink-0">
                  {recipe.code}
                </div>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black text-emerald-950 font-serif tracking-tight uppercase border-b border-emerald-100 pb-1 break-words">
                {recipe.title}
              </h1>

              {recipe.subtitle && (
                <p className="text-xs text-slate-600 font-medium italic break-words">
                  {recipe.subtitle}
                </p>
              )}

              {/* Author & Academic Accreditation Badge */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-950 border border-emerald-200 text-[10px] font-bold">
                  <Stamp className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Docencia & Autoría: <strong>Miriam Echezarreta García</strong></span>
                </span>
                <span className="text-[10px] text-slate-400 hidden sm:inline">•</span>
                <span className="text-[10px] text-slate-500 font-medium hidden sm:inline">
                  Ficha Homologada de Hostelería & Cocina
                </span>
              </div>
            </div>

          {/* Header Image */}
          <div className="relative group w-full sm:w-36 h-40 sm:h-28 rounded-xl overflow-hidden border border-slate-300 shrink-0 shadow-2xs bg-slate-100 flex flex-col items-center justify-center">
            {recipe.imageUrl ? (
              <img
                src={recipe.imageUrl}
                alt={recipe.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-2 text-center text-slate-400">
                <Utensils className="w-6 h-6 opacity-40 mb-1" />
                <span className="text-[9px] font-bold text-slate-500">Sin foto</span>
              </div>
            )}

            {/* Hover overlay to change, upload, or generate AI photo */}
            <button
              type="button"
              onClick={() => setIsImageModalOpen(true)}
              className="print:hidden absolute inset-0 bg-slate-950/75 text-white flex flex-col items-center justify-center p-1 text-[10px] font-bold opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-2xs cursor-pointer"
              title="Generar con IA, cambiar o subir foto de la elaboración"
            >
              <ImageIcon className="w-5 h-5 text-amber-400 mb-0.5" />
              <span>{recipe.imageUrl ? 'Cambiar / Foto IA' : 'Añadir / Foto IA'}</span>
            </button>
          </div>

        </div>

        {/* SECTION 1: DATOS GENERALES */}
        <div className="space-y-1.5">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide flex items-center gap-1">
            <span className="text-emerald-800 font-mono font-bold">1.</span> DATOS GENERALES
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 print:grid-cols-5 gap-2 text-center">
            <div className="border border-slate-300 rounded-xl p-2 bg-slate-50/50 flex flex-col justify-center items-center min-w-0">
              <span className="block text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 truncate w-full" title="RACIONES">RACIONES</span>
              <span className="font-bold text-slate-900 text-xs sm:text-sm">{recipe.generalData.portions}</span>
            </div>
            <div className="border border-slate-300 rounded-xl p-2 bg-slate-50/50 flex flex-col justify-center items-center min-w-0">
              <span className="block text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 truncate w-full" title="PREELABORACIÓN">PREELABORACIÓN</span>
              <span className="font-bold text-slate-900 text-xs sm:text-sm">{recipe.generalData.preElaborationMinutes} min</span>
            </div>
            <div className="border border-slate-300 rounded-xl p-2 bg-slate-50/50 flex flex-col justify-center items-center min-w-0">
              <span className="block text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 truncate w-full" title="ELABORACIÓN">ELABORACIÓN</span>
              <span className="font-bold text-slate-900 text-xs sm:text-sm">{recipe.generalData.elaborationMinutes} min</span>
            </div>
            <div className="border border-slate-300 rounded-xl p-2 bg-slate-50/50 flex flex-col justify-center items-center min-w-0">
              <span className="block text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 truncate w-full" title="TIEMPO TOTAL">TIEMPO TOTAL</span>
              <span className="font-bold text-slate-900 text-xs sm:text-sm">{recipe.generalData.totalMinutes} min</span>
            </div>
            <div className="border border-slate-300 rounded-xl p-2 bg-slate-50/50 flex flex-col justify-center items-center min-w-0 col-span-2 sm:col-span-1">
              <span className="block text-[9px] sm:text-[10px] uppercase font-bold text-slate-500 truncate w-full" title="DIFICULTAD">DIFICULTAD</span>
              <span className="font-black text-emerald-900 text-xs sm:text-sm">{recipe.generalData.difficulty}</span>
            </div>
          </div>
        </div>

        {/* SECTION 2: OBJETIVO DE LA ELABORACIÓN */}
        <div className="space-y-1">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
            <span className="text-emerald-800 font-mono font-bold">2.</span> OBJETIVO DE LA ELABORACIÓN
          </h2>
          <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-[11px] leading-snug">
            {recipe.objective}
          </div>
        </div>

        {/* SECTION 3 & 4: NIVEL FORMATIVO Y MÓDULOS PROFESIONALES */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          
          {/* 3. NIVEL FORMATIVO */}
          <div className="md:col-span-4 space-y-1">
            <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
              <span className="text-emerald-800 font-mono font-bold">3.</span> NIVEL FORMATIVO RECOMENDADO
            </h2>
            <div className="border border-slate-200 rounded-xl p-2 space-y-1.5 bg-slate-50/30">
              {(['Grado Básico', 'Grado Medio', 'Grado Superior'] as const).map((lvl) => {
                const isActive = recipe.recommendedLevel === lvl;
                return (
                  <div
                    key={lvl}
                    className={`flex items-center gap-2 p-1.5 rounded-lg border text-[11px] font-semibold ${
                      isActive
                        ? 'bg-emerald-900 text-white border-emerald-900 font-bold'
                        : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    <GraduationCap className={`w-3.5 h-3.5 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
                    <span>{lvl}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. MÓDULOS PROFESIONALES RELACIONADOS */}
          <div className="md:col-span-8 space-y-1">
            <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
              <span className="text-emerald-800 font-mono font-bold">4.</span> MÓDULOS PROFESIONALES RELACIONADOS
            </h2>
            <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/30 grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-2 text-[10px]">
              
              <div className="space-y-1 border-r border-slate-200 pr-2">
                <span className="font-bold text-emerald-950 block border-b pb-0.5">FORMACIÓN PROFESIONAL BÁSICA</span>
                <p className="text-[9px] font-semibold text-slate-700">Título Profesional Básico en Cocina y Restauración</p>
                <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                  {recipe.relatedModules?.fpBasica?.map((m, i) => (
                    <li key={i}>{m}</li>
                  )) || <li>Técnicas elementales de preelaboración.</li>}
                </ul>
              </div>

              <div className="space-y-1 border-r border-slate-200 pr-2">
                <span className="font-bold text-emerald-950 block border-b pb-0.5">GRADO MEDIO</span>
                <p className="text-[9px] font-semibold text-slate-700">Técnico en Cocina y Gastronomía</p>
                <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                  {recipe.relatedModules?.gradoMedio?.map((m, i) => (
                    <li key={i}>{m}</li>
                  )) || <li>Preelaboración y conservación.</li>}
                </ul>
              </div>

              <div className="space-y-1">
                <span className="font-bold text-emerald-950 block border-b pb-0.5">GRADO SUPERIOR</span>
                <p className="text-[9px] font-semibold text-slate-700">Técnico Superior Dirección Cocina</p>
                <ul className="list-disc list-inside text-slate-600 space-y-0.5">
                  {recipe.relatedModules?.gradoSuperior?.map((m, i) => (
                    <li key={i}>{m}</li>
                  )) || <li>Procesos de elaboración culinaria.</li>}
                </ul>
              </div>

            </div>
          </div>

        </div>

        {/* SECTION 5 & 6: INGREDIENTES Y UTILLAJE */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          
          {/* 5. INGREDIENTES TABLE */}
          <div className="md:col-span-7 space-y-1">
            <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
              <span className="text-emerald-800 font-mono font-bold">5.</span> INGREDIENTES
            </h2>

            <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="bg-emerald-900 text-white font-bold uppercase text-[10px]">
                    <th className="py-1.5 px-3">INGREDIENTE</th>
                    <th className="py-1.5 px-3 text-right">CANTIDAD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {recipe.ingredients.map((ing, idx) => (
                    <tr key={ing.id || idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="py-1.5 px-3 font-semibold text-slate-900">{ing.name}</td>
                      <td className="py-1.5 px-3 text-right font-bold text-emerald-950">
                        {ing.quantity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 6. UTILLAJE Y MAQUINARIA */}
          <div className="md:col-span-5 space-y-1">
            <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
              <span className="text-emerald-800 font-mono font-bold">6.</span> UTILLAJE Y MAQUINARIA
            </h2>
            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 min-h-[140px]">
              <ul className="grid grid-cols-1 gap-1 text-[10px]">
                {recipe.utensilsAndMachinery.map((u, i) => (
                  <li key={i} className="flex items-center gap-1.5 text-slate-800">
                    <span className="w-1.5 h-1.5 bg-emerald-800 rounded-full shrink-0"></span>
                    <span>{u}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

        </div>

        {/* SECTION 7: PREELABORACIÓN */}
        <div className="space-y-1">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
            <span className="text-emerald-800 font-mono font-bold">7.</span> PREELABORACIÓN ({recipe.generalData.preElaborationMinutes} min)
          </h2>
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/30 space-y-1.5">
            {recipe.preElaborationSteps.map((step, idx) => (
              <div key={idx} className="flex items-start gap-2 text-[11px]">
                <span className="w-5 h-5 bg-emerald-900 text-white rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-slate-800 pt-0.5">{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 8: ELABORACIÓN */}
        <div className="space-y-1">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
            <span className="text-emerald-800 font-mono font-bold">8.</span> ELABORACIÓN ({recipe.generalData.elaborationMinutes} min)
          </h2>
          <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/30 space-y-1.5">
            {recipe.elaborationSteps.map((step, idx) => (
              <div key={idx} className="flex items-start gap-2 text-[11px]">
                <span className="w-5 h-5 bg-slate-900 text-white rounded-full flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-slate-900 font-medium pt-0.5">{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 9: TÉCNICAS CULINARIAS APLICADAS */}
        <div className="space-y-1">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
            <span className="text-emerald-800 font-mono font-bold">9.</span> TÉCNICAS CULINARIAS APLICADAS
          </h2>
          <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50/50 flex flex-wrap gap-x-4 gap-y-1 text-[10px]">
            {recipe.appliedTechniques.map((tech, i) => (
              <div key={i} className="flex items-center gap-1 font-medium text-slate-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>{tech}</span>
              </div>
            ))}
          </div>
        </div>

        {/* SECTION 10: INCIDENCIAS FRECUENTES Y POSIBLES CAUSAS */}
        <div className="space-y-1">
          <h2 className="font-bold text-xs text-emerald-950 uppercase tracking-wide">
            <span className="text-emerald-800 font-mono font-bold">10.</span> INCIDENCIAS FRECUENTES Y POSIBLES CAUSAS
          </h2>
          <div className="border border-rose-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-[10px] border-collapse">
              <thead>
                <tr className="bg-rose-900 text-white font-bold uppercase text-[9px]">
                  <th className="py-1 px-3 w-1/3 border-r border-rose-800">INCIDENCIA</th>
                  <th className="py-1 px-3">POSIBLES CAUSAS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rose-100 bg-rose-50/20">
                {recipe.frequentIncidences.map((item, i) => (
                  <tr key={i}>
                    <td className="py-1 px-3 font-bold text-rose-950 border-r border-rose-100">{item.incidence}</td>
                    <td className="py-1 px-3 text-slate-800">{item.causes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 11: PUNTOS CRÍTICOS / APPCC */}
        <div className="space-y-1">
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 text-[10px] space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-xs text-amber-900 border-b border-amber-200 pb-0.5">
              <ShieldAlert className="w-4 h-4 text-amber-700" />
              <span>11. PUNTOS CRÍTICOS / APPCC</span>
            </div>
            <ul className="list-disc list-inside space-y-0.5 pl-1 text-slate-800 font-medium">
              {recipe.criticalPointsAppcc.map((pt, i) => (
                <li key={i}>{pt}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* SECTION 12, 13, 14, 15, 16: GRID DE TARJETAS DE SERVICIO */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 print:grid-cols-5 gap-2 text-[10px]">
          
          {/* 12. CONSERVACIÓN */}
          <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/50 space-y-1">
            <span className="font-bold text-emerald-950 block border-b pb-0.5">12. CONSERVACIÓN</span>
            <p className="text-slate-700 leading-snug">{recipe.preservation}</p>
          </div>

          {/* 13. REGENERACIÓN */}
          <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/50 space-y-1">
            <span className="font-bold text-emerald-950 block border-b pb-0.5">13. REGENERACIÓN</span>
            <p className="text-slate-700 leading-snug">{recipe.regeneration}</p>
          </div>

          {/* 14. PRESENTACIÓN */}
          <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/50 space-y-1">
            <span className="font-bold text-emerald-950 block border-b pb-0.5">14. PRESENTACIÓN</span>
            <p className="text-slate-700 leading-snug">{recipe.presentation}</p>
          </div>

          {/* 15. ALÉRGENOS */}
          <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/50 space-y-1 text-center">
            <span className="font-bold text-emerald-950 block border-b pb-0.5">15. ALÉRGENOS</span>
            <div className="flex flex-wrap justify-center gap-1 pt-1">
              {recipe.allergens.map((alg) => (
                <span key={alg} className="bg-rose-100 text-rose-900 border border-rose-300 font-bold px-2 py-0.5 rounded text-[9px]">
                  {formatAllergenName(alg)}
                </span>
              ))}
            </div>
          </div>

          {/* 16. VALOR NUTRICIONAL */}
          <div className="border border-slate-200 rounded-xl p-2 bg-slate-50/50 space-y-1">
            <span className="font-bold text-emerald-950 block border-b pb-0.5">16. VALOR NUTRICIONAL</span>
            <p className="text-slate-700 text-[9px] leading-tight">{recipe.nutritionalValue}</p>
          </div>

        </div>

        {/* SECTION 17: CRITERIOS DE CALIDAD DEL RESULTADO FINAL */}
        <div className="space-y-1">
          <div className="bg-emerald-950 text-white border border-emerald-800 rounded-xl p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-xs text-amber-300 border-b border-emerald-800 pb-1">
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              <span>17. CRITERIOS DE CALIDAD DEL RESULTADO FINAL</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[10px]">
              {recipe.qualityCriteria.map((crit, i) => (
                <div key={i} className="flex items-center gap-1.5 text-emerald-100">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>{crit}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

          {/* FOOTER BAR WITH OFFICIAL CULINARY SIGNATURE */}
          <div className="pt-3 border-t-2 border-emerald-900/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-[10px] text-slate-600 font-semibold uppercase">
            <div className="flex items-center gap-3">
              <img
                src={watermarkDataUri || WATERMARK_SIGNATURE_SRC}
                alt="Firma Culinaria Miriam Echezarreta García"
                className="h-8 w-auto object-contain filter drop-shadow-2xs opacity-90"
              />
              <div className="text-[9px] normal-case text-slate-600 leading-tight">
                <span className="font-bold text-emerald-950 block uppercase tracking-wide">
                  Ficha Técnica Culinaria Homologada
                </span>
                <span>Docente Titular: <strong>Miriam Echezarreta García</strong></span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[9px] text-slate-500 font-mono">
              <span>CATEGORÍA: {recipe.category}</span>
              <span>•</span>
              <span>CÓDIGO: {recipe.code}</span>
              <span>•</span>
              <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200">PÁGINA 1</span>
            </div>
          </div>

        </div>

      </div>

      {/* Image Change Modal */}
      <ImageChangeModal
        isOpen={isImageModalOpen}
        recipe={recipe}
        onClose={() => setIsImageModalOpen(false)}
        onSaveImage={(recipeId, newImageUrl) => {
          if (onUpdateImage) {
            onUpdateImage(recipeId, newImageUrl);
          } else {
            onEdit({ ...recipe, imageUrl: newImageUrl, updatedAt: new Date().toISOString() });
          }
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isConfirmDeleteOpen}
        title="Eliminar Ficha Técnica"
        message={`¿Estás seguro de que deseas eliminar permanentemente la ficha técnica "${recipe.title}"?`}
        onClose={() => setIsConfirmDeleteOpen(false)}
        onConfirm={() => onDelete(recipe.id)}
      />

      {/* PDF Ready & Direct Download Hub Modal */}
      {showPdfModal && generatedPdf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Modal Header */}
            <div className="bg-emerald-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-emerald-900">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-emerald-800 text-amber-300 rounded-2xl shadow-inner">
                  <FileDown className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-white">
                    Ficha Técnica PDF Oficial Lista
                  </h3>
                  <p className="text-xs text-emerald-200 flex items-center gap-2">
                    <span>{recipe.title}</span>
                    <span>•</span>
                    <span>{generatedPdf.pageCount} {generatedPdf.pageCount === 1 ? 'página' : 'páginas'} ({generatedPdf.fileSizeMb} MB)</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-emerald-900 transition-colors cursor-pointer"
                title="Cerrar ventana"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body & Action Hub */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
              
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 sm:p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="font-bold text-emerald-950">
                    Tu documento oficial con formato A4 y la marca de agua culinaria de Miriam Echezarreta García está listo.
                  </p>
                  <p className="text-emerald-800 text-[11px]">
                    Si tu navegador restringió la descarga automática, puedes guardarlo directamente con el botón verde o abrirlo en una pestaña nueva con el visor nativo de tu dispositivo.
                  </p>
                </div>
              </div>

              {/* Action Buttons Hub */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href={generatedPdf.blobUrl}
                  download={generatedPdf.fileName}
                  className="flex items-center justify-center gap-2 p-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-black text-xs sm:text-sm shadow-lg shadow-emerald-900/20 active:scale-95 transition-all text-center cursor-pointer"
                  title="Descargar archivo .pdf directamente a tu dispositivo"
                >
                  <Download className="w-4 h-4 text-amber-300" />
                  <span>Guardar Archivo PDF (.pdf)</span>
                </a>

                <a
                  href={generatedPdf.blobUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 p-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl font-bold text-xs sm:text-sm shadow-md active:scale-95 transition-all text-center cursor-pointer"
                  title="Abrir en pestaña nueva para visualizar o imprimir con los controles del navegador"
                >
                  <ExternalLink className="w-4 h-4 text-amber-300" />
                  <span>Abrir en Pestaña Nueva</span>
                </a>
              </div>

              {/* Secondary Print Button */}
              <button
                type="button"
                onClick={() => {
                  try {
                    const iframe = document.getElementById('pdf-preview-embed-frame') as HTMLIFrameElement;
                    if (iframe && iframe.contentWindow) {
                      iframe.contentWindow.focus();
                      iframe.contentWindow.print();
                    } else {
                      window.open(generatedPdf.blobUrl, '_blank');
                    }
                  } catch (e) {
                    window.open(generatedPdf.blobUrl, '_blank');
                  }
                }}
                className="w-full flex items-center justify-center gap-2 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-300 transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-emerald-700" />
                <span>Imprimir documento desde el visor</span>
              </button>

              {/* Embedded Live PDF Preview Frame */}
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                  Vista Previa del Documento PDF
                </span>
                <div className="h-64 sm:h-80 rounded-2xl border border-slate-300 overflow-hidden bg-slate-100 shadow-inner">
                  <iframe
                    id="pdf-preview-embed-frame"
                    src={generatedPdf.blobUrl}
                    className="w-full h-full"
                    title="Vista previa del PDF generado"
                  />
                </div>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] text-slate-500 font-mono">
                {generatedPdf.fileName}
              </span>
              <button
                type="button"
                onClick={() => setShowPdfModal(false)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
