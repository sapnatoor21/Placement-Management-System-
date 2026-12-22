import React from 'react';
import { Check, LayoutTemplate } from 'lucide-react';
import { Modal } from '../common/Modal';
import { RESUME_TEMPLATES } from '../../utils/resumeTemplates';

const TemplateThumbnail = ({ tpl }) => {
  const accent = tpl.defaultAccent || '#20245B';

  return (
    <div className="h-32 w-full overflow-hidden rounded-lg border border-slate-200 bg-white p-2.5 text-[7px] text-slate-500">
      {tpl.layout === 'band-header' && (
        <div style={{ backgroundColor: accent }} className="-mx-2.5 -mt-2.5 mb-2 h-3.5 w-[calc(100%+20px)]" />
      )}
      {tpl.id === 'tech-edge' && (
        <div className="-mx-2.5 -mt-2.5 mb-2 flex items-center justify-between bg-slate-900 px-2.5 py-1.5 text-white">
          <div className="h-1.5 w-16 rounded bg-white/90" />
          <div className="h-1 w-10 rounded bg-sky-300" />
        </div>
      )}

      {tpl.id !== 'tech-edge' && (
        <div
          className={`pb-1.5 mb-1.5 border-b ${
            tpl.headerAlign === 'center' ? 'text-center' : 'text-left'
          }`}
          style={{ borderColor: accent }}
        >
          <div
            className={`h-2 w-20 rounded ${tpl.headerAlign === 'center' ? 'mx-auto' : ''}`}
            style={{ backgroundColor: accent }}
          />
          <div
            className={`mt-1 h-1 w-24 rounded bg-slate-300 ${tpl.headerAlign === 'center' ? 'mx-auto' : ''}`}
          />
        </div>
      )}

      {tpl.layout === 'sidebar' ? (
        <div className="grid grid-cols-[0.38fr_0.62fr] gap-2 pt-0.5">
          <div className="space-y-1.5 rounded bg-slate-50 p-1">
            <div className="h-1 w-8 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
            <div className="h-1 w-4/5 rounded bg-slate-200" />
            <div className="mt-2 h-1 w-9 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
          </div>
          <div className="space-y-1.5">
            <div className="h-1 w-12 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
            <div className="h-1 w-5/6 rounded bg-slate-200" />
            <div className="mt-1.5 h-1 w-10 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
            <div className="h-1 w-3/4 rounded bg-slate-200" />
          </div>
        </div>
      ) : tpl.layout === 'split-top' ? (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5 rounded bg-slate-50 p-1">
            <div className="h-1 w-full rounded bg-slate-300" />
            <div className="h-1 w-4/5 rounded bg-slate-300" />
          </div>
          <div className="h-1 w-14 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-11/12 rounded bg-slate-200" />
          <div className="h-1 w-14 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-5/6 rounded bg-slate-200" />
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="h-1 w-14 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-11/12 rounded bg-slate-200" />
          <div className="mt-1 h-1 w-12 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-4/5 rounded bg-slate-200" />
          <div className="mt-1 h-1 w-16 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-5/6 rounded bg-slate-200" />
        </div>
      )}
    </div>
  );
};

export const TemplateGalleryModal = ({ isOpen, onClose, activeTemplateId, onSelectTemplate }) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="11 Free ATS & Modern Resume Templates"
      subtitle="Switch templates anytime without losing your entered content."
      maxWidth="2xl"
    >
      <div className="max-h-[72vh] overflow-y-auto pr-1">
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {RESUME_TEMPLATES.map((tpl) => {
            const isSelected = activeTemplateId === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelectTemplate?.(tpl);
                  onClose();
                }}
                className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-[#3154B8] bg-[#F5F7FF] ring-2 ring-[#3154B8]/25'
                    : 'border-[#DCE3F5] bg-white hover:border-[#3154B8]/60 hover:bg-[#FBFCFF]'
                }`}
              >
                <div className="w-full space-y-2.5">
                  <TemplateThumbnail tpl={tpl} />
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <LayoutTemplate size={13} className="text-[#3154B8]" />
                      <span className="text-xs font-extrabold text-[#20245B]">{tpl.name}</span>
                    </div>
                    <span className="rounded border border-[#DCE3F5] bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-[#66739A]">
                      {tpl.tag}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#66739A]">{tpl.description}</p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[#EDF0F7] pt-2 text-[11px] font-bold">
                  <span className="text-emerald-700">Free</span>
                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-[#3154B8]">
                      <Check size={12} /> Active
                    </span>
                  ) : (
                    <span className="text-[#20245B] group-hover:text-[#3154B8]">Use Template →</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
