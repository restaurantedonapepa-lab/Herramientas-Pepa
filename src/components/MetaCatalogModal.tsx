import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Download, ExternalLink, Share2 } from 'lucide-react';
import { Product } from '../types';

interface MetaCatalogModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
}

const ALCOHOL_PATTERN =
  /\b(cerveza|cervezas|club colombia|aguardiente|ron|whisky|whiskey|vino|vinos|licor|licores|poker|aguila|águila|costeña|corona|heineken|bbc|michelada|tequila|vodka|ginebra|brandy|smirnoff)\b/i;

export const MetaCatalogModal: React.FC<MetaCatalogModalProps> = ({
  isOpen,
  onClose,
  products,
}) => {
  const [format, setFormat] = useState<'csv' | 'xml'>('csv');
  const [priceMode, setPriceMode] = useState<'menu' | 'delivery'>('menu');
  const [excludeAlcohol, setExcludeAlcohol] = useState(true);
  const [copied, setCopied] = useState(false);

  const feedUrl = useMemo(() => {
    const modeSlug = priceMode === 'delivery' ? 'delivery' : 'menu';
    const alcoholSuffix = excludeAlcohol ? '' : '-all';
    const path = `/api/meta-catalog-${modeSlug}${alcoholSuffix}.${format}`;
    return `${window.location.origin}${path}`;
  }, [format, priceMode, excludeAlcohol]);

  const stats = useMemo(() => {
    const active = products.filter((p) => p.active);
    const withImage = active.filter((p) => (p.imageId || '').trim() !== '' && (p.price || 0) > 0);
    const exported = excludeAlcohol
      ? withImage.filter((p) => !ALCOHOL_PATTERN.test(p.name) && !ALCOHOL_PATTERN.test(p.category))
      : withImage;
    const excludedAlcohol = withImage.length - exported.length;
    const skippedNoImage = active.length - withImage.length;

    return {
      totalActive: active.length,
      exported: exported.length,
      skippedNoImage,
      excludedAlcohol,
    };
  }, [products, excludeAlcohol]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = feedUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownload = async () => {
    const response = await fetch(feedUrl);
    if (!response.ok) return;
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meta-catalog-dona-pepa.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-3xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900">Feed Meta / WhatsApp</h2>
              <p className="text-xs text-gray-500 font-medium">
                Sincroniza tu menú automáticamente con Meta Commerce Manager
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-xl transition text-gray-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-3">
              <p className="text-2xl font-black text-emerald-700">{stats.exported}</p>
              <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">
                Listos para Meta
              </p>
            </div>
            <div className="bg-amber-50 border border-amber-100 rounded-2xl p-3">
              <p className="text-2xl font-black text-amber-700">{stats.skippedNoImage}</p>
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">
                Sin foto (omitidos)
              </p>
            </div>
            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-3">
              <p className="text-2xl font-black text-gray-700">{stats.excludedAlcohol}</p>
              <p className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">
                Alcohol excluido
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black text-gray-500 uppercase tracking-wider mb-1.5">
                Formato del Feed
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('csv')}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                    format === 'csv'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  CSV (Recomendado)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('xml')}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                    format === 'xml'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  XML (RSS)
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-black text-gray-500 uppercase tracking-wider mb-1.5">
                Precio a mostrar
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriceMode('menu')}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                    priceMode === 'menu'
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  Carta / Mesa
                </button>
                <button
                  type="button"
                  onClick={() => setPriceMode('delivery')}
                  className={`py-2.5 rounded-xl text-sm font-bold border transition ${
                    priceMode === 'delivery'
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  + Empaque
                </button>
              </div>
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 p-3.5 bg-gray-50 rounded-2xl border border-gray-100 cursor-pointer">
            <div>
              <p className="text-sm font-bold text-gray-900">Excluir cervezas y licores</p>
              <p className="text-xs text-gray-500">
                Evita rechazos por políticas comerciales de Meta y WhatsApp
              </p>
            </div>
            <input
              type="checkbox"
              checked={excludeAlcohol}
              onChange={(e) => setExcludeAlcohol(e.target.checked)}
              className="w-5 h-5 accent-emerald-600 rounded"
            />
          </label>

          <div>
            <label className="block text-[11px] font-black text-gray-500 uppercase tracking-wider mb-1.5">
              URL del Feed para Meta Commerce Manager
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={feedUrl}
                className="flex-1 bg-gray-100 border border-gray-200 rounded-xl px-3.5 py-2.5 text-xs font-mono text-gray-800 outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center gap-1.5 transition shrink-0"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 min-w-[160px] py-2.5 px-4 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <Download className="w-4 h-4" />
              Descargar {format.toUpperCase()}
            </button>
            <a
              href={feedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[160px] py-2.5 px-4 bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir Feed
            </a>
          </div>

          <div className="bg-blue-50/70 border border-blue-100 rounded-2xl p-4 space-y-2">
            <p className="text-xs font-black text-blue-900 uppercase tracking-wider">
              Pasos en Meta Commerce Manager
            </p>
            <ol className="text-xs text-blue-900/90 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                Entra a <b>business.facebook.com/commerce</b> → elige tu catálogo.
              </li>
              <li>
                Ve a <b>Orígenes de datos</b> → <b>Agregar artículos</b> → <b>Lista de datos</b> →{' '}
                <b>Lista programada</b>.
              </li>
              <li>Pega la URL de arriba (usando tu dominio público publicado, no el de prueba).</li>
              <li>
                Elige frecuencia (cada hora o diaria), moneda <b>COP</b> y vincula el catálogo en{' '}
                <b>WhatsApp Business</b>.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
