import { jsPDF } from 'jspdf';
import { getTemplateMeta } from './resumeTemplates';

function hexToRgb(hex) {
  const clean = String(hex || '#20245B').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [32, 36, 91];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Generates a selectable-text, multi-page A4 PDF directly from structured resume data.
 * Matches all 10 templates (single, centered executive/academic, band-header, split-top,
 * tech-edge dark header, fresh-start left accent bar, minimal-one wide margins, and
 * creative-flow two-column sidebar) using vector text primitives (never canvas screenshots).
 */
export function downloadResumePdf(resumeData, filename = 'Resume') {
  const data = resumeData || {};
  const style = data.style || {};
  const tpl = getTemplateMeta(style.template);
  const accent = hexToRgb(style.accentColor || tpl.defaultAccent);
  const isJakeAts = tpl.id === 'jake-ats';
  const baseFont = (style.fontFamily || tpl.defaultFont) === 'serif' ? 'times' : 'helvetica';
  const bodySize = Math.max(8.5, Math.min(11.5, Number(style.fontSize || 11) - (isJakeAts ? 1.8 : 1.5)));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const isMinimalOne = tpl.id === 'minimal-one';
  const margin = isMinimalOne ? 20 : isJakeAts ? 11.5 : 14;
  const contentWidth = pageWidth - margin * 2;
  const hiddenSet = new Set(Array.isArray(data.hiddenSections) ? data.hiddenSections : []);

  let y = margin;

  const ensureSpace = (neededMm = 12, currentX = margin) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    return currentX;
  };

  const writeWrapped = (text, opts = {}) => {
    const str = String(text || '').trim();
    if (!str) return;
    const size = opts.size || bodySize;
    const lineHeight = opts.lineHeight || size * 0.44;
    const color = opts.color || [38, 44, 66];
    const bold = opts.bold || false;
    const x = opts.x ?? margin;
    const maxW = opts.width ?? contentWidth;
    const align = opts.align || 'left';

    doc.setFont(baseFont, bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);

    const lines = doc.splitTextToSize(str, maxW);
    for (const line of lines) {
      if (opts.onEnsureSpace) {
        opts.onEnsureSpace(lineHeight + 1);
      } else {
        ensureSpace(lineHeight + 1);
      }
      doc.text(line, x, opts.getY ? opts.getY() : y, { align });
      if (opts.addY) opts.addY(lineHeight);
      else y += lineHeight;
    }
  };

  const p = data.personalInfo || {};
  const isCentered = tpl.headerAlign === 'center';
  const headerX = isCentered ? pageWidth / 2 : margin;

  // Template Header Variations
  if (tpl.id === 'tech-edge') {
    doc.setFillColor(...accent);
    doc.rect(0, 0, pageWidth, 34, 'F');
    y = 12;
    writeWrapped(p.fullName || 'Student Resume', {
      size: 18,
      lineHeight: 6.8,
      bold: true,
      color: [255, 255, 255],
      x: margin,
    });
    if (p.professionalTitle) {
      writeWrapped(p.professionalTitle, {
        size: bodySize + 0.4,
        lineHeight: 4.5,
        bold: true,
        color: [219, 234, 254],
        x: margin,
      });
    }
    const contactParts = [p.email, p.phone, p.location].filter(Boolean);
    if (contactParts.length) {
      writeWrapped(contactParts.join('  |  '), {
        size: bodySize - 0.8,
        lineHeight: 4,
        color: [226, 232, 240],
        x: margin,
      });
    }
    const linkParts = [p.linkedin, p.github, p.portfolio].filter(Boolean);
    if (linkParts.length) {
      writeWrapped(linkParts.join('  |  '), {
        size: bodySize - 1,
        lineHeight: 4,
        color: [191, 219, 254],
        x: margin,
      });
    }
    y = Math.max(y + 4, 39);
  } else {
    if (tpl.layout === 'band-header') {
      doc.setFillColor(...accent);
      doc.rect(0, 0, pageWidth, tpl.id === 'modern-edge' ? 7 : 5, 'F');
      if (tpl.id === 'modern-edge') {
        doc.setFillColor(248, 250, 252);
        doc.rect(0, 7, pageWidth, 26, 'F');
      }
      y = 15;
    }

    if (tpl.id === 'executive') {
      doc.setDrawColor(...accent);
      doc.setLineWidth(0.5);
      doc.line(margin, y, pageWidth - margin, y);
      y += 5;
    }

    const headerStartY = y;
    const textStartX = tpl.id === 'fresh-start' ? margin + 4 : headerX;

    writeWrapped(p.fullName || 'Student Resume', {
      size: isJakeAts ? 19 : 18,
      lineHeight: isJakeAts ? 6.5 : 7,
      bold: true,
      color: accent,
      x: textStartX,
      align: isCentered ? 'center' : 'left',
    });

    if (p.professionalTitle && !isJakeAts) {
      writeWrapped(p.professionalTitle, {
        size: bodySize + 0.5,
        lineHeight: 4.5,
        bold: true,
        color: [71, 85, 105],
        x: textStartX,
        align: isCentered ? 'center' : 'left',
      });
    }

    const contactParts = [p.email, p.phone, p.location].filter(Boolean);
    const linkParts = [p.linkedin, p.github, p.portfolio].filter(Boolean);

    if (isJakeAts) {
      const combined = [p.phone, p.email, p.linkedin, p.github, p.portfolio, p.location].filter(Boolean);
      if (combined.length) {
        writeWrapped(combined.join('  |  '), {
          size: bodySize - 0.6,
          lineHeight: 4,
          color: [51, 65, 85],
          x: textStartX,
          align: 'center',
        });
      }
      y += 1.5;
    } else if (tpl.id === 'data-pro') {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y + 0.5, contentWidth, 10, 'F');
      y += 4;
      if (contactParts.length) {
        writeWrapped(contactParts.join('  ·  '), {
          size: bodySize - 0.8,
          lineHeight: 4,
          color: [71, 85, 105],
          x: margin + 2,
          width: contentWidth / 2 - 3,
        });
      }
      if (linkParts.length) {
        doc.setFont(baseFont, 'normal');
        doc.setFontSize(bodySize - 1);
        doc.setTextColor(...accent);
        doc.text(linkParts.join(' · '), pageWidth - margin - 2, y - 4, { align: 'right', maxWidth: contentWidth / 2 - 4 });
      }
      y += 2;
    } else {
      if (contactParts.length) {
        writeWrapped(contactParts.join('  |  '), {
          size: bodySize - 0.8,
          lineHeight: 4.2,
          color: [71, 85, 105],
          x: textStartX,
          align: isCentered ? 'center' : 'left',
        });
      }
      if (linkParts.length) {
        writeWrapped(linkParts.join('  |  '), {
          size: bodySize - 1,
          lineHeight: 4.2,
          color: accent,
          x: textStartX,
          align: isCentered ? 'center' : 'left',
        });
      }
    }

    if (tpl.id === 'fresh-start') {
      doc.setFillColor(...accent);
      doc.rect(margin, headerStartY - 2, 1.5, Math.max(12, y - headerStartY + 1), 'F');
    }

    if (!isJakeAts) {
      y += 2;
      doc.setDrawColor(...(tpl.id === 'executive' || tpl.id === 'academic-plus' ? accent : [210, 218, 234]));
      doc.setLineWidth(tpl.id === 'executive' ? 0.5 : 0.25);
      doc.line(margin, y, pageWidth - margin, y);
      if (tpl.id === 'academic-plus') {
        doc.line(margin, y + 1.1, pageWidth - margin, y + 1.1);
        y += 1.5;
      }
      y += 3;
    } else {
      y += 1;
    }
  }

  const renderSectionContent = (key, colX, colWidth, getY, setY, ensureColSpace) => {
    const writeCol = (text, opts = {}) => {
      writeWrapped(text, {
        ...opts,
        x: opts.x ?? colX,
        width: opts.width ?? colWidth,
        getY,
        addY: (delta) => setY(getY() + delta),
        onEnsureSpace: ensureColSpace,
      });
    };

    const drawHeader = (title) => {
      ensureColSpace(13);
      setY(getY() + 2.5);
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(bodySize + 0.8);
      doc.setTextColor(...(isMinimalOne ? [51, 65, 85] : accent));
      if (tpl.id === 'modern-edge') {
        doc.setFillColor(...accent);
        doc.rect(colX, getY() - 3.2, 1.2, 4, 'F');
        doc.text(title.toUpperCase(), colX + 3, getY());
      } else {
        doc.text(title.toUpperCase(), colX, getY());
      }
      setY(getY() + 1.5);
      doc.setDrawColor(...(isMinimalOne ? [203, 213, 225] : accent));
      doc.setLineWidth(isMinimalOne ? 0.2 : 0.35);
      doc.line(colX, getY(), colX + colWidth, getY());
      setY(getY() + 3.8);
    };

    if (key === 'summary' && data.summary) {
      drawHeader('Professional Summary');
      writeCol(data.summary);
    } else if (key === 'education' && Array.isArray(data.education) && data.education.some((e) => e.course || e.institution)) {
      drawHeader('Education');
      for (const edu of data.education) {
        if (!edu.course && !edu.institution) continue;
        ensureColSpace(12);
        const heading = [edu.course, edu.specialization ? `(${edu.specialization})` : ''].filter(Boolean).join(' ');
        writeCol(heading || 'Degree / Course', { bold: true, color: [15, 23, 42] });
        const meta = [
          edu.institution,
          edu.startYear || edu.endYear ? `${edu.startYear || ''}${edu.startYear && edu.endYear ? ' – ' : ''}${edu.endYear || ''}` : '',
          edu.cgpa ? `CGPA / Score: ${edu.cgpa}` : '',
        ].filter(Boolean);
        if (meta.length) writeCol(meta.join('  ·  '), { size: bodySize - 0.5, color: [71, 85, 105] });
        if (edu.relevantCoursework) writeCol(`Coursework: ${edu.relevantCoursework}`, { size: bodySize - 0.6, color: [71, 85, 105] });
        if (edu.description) writeCol(edu.description, { size: bodySize - 0.4 });
        setY(getY() + 1.5);
      }
    } else if (key === 'technicalSkills' && Array.isArray(data.technicalSkills) && data.technicalSkills.length) {
      drawHeader('Technical Skills');
      writeCol(data.technicalSkills.join('  ·  '));
    } else if (key === 'softSkills' && Array.isArray(data.softSkills) && data.softSkills.length) {
      drawHeader('Soft Skills');
      writeCol(data.softSkills.join('  ·  '));
    } else if (key === 'projects' && Array.isArray(data.projects) && data.projects.some((pItem) => pItem.title || pItem.description)) {
      drawHeader('Projects');
      for (const proj of data.projects) {
        if (!proj.title && !proj.description) continue;
        ensureColSpace(14);
        const titleLine = [proj.title || 'Project', proj.duration ? `(${proj.duration})` : ''].filter(Boolean).join(' ');
        writeCol(titleLine, { bold: true, color: [15, 23, 42] });
        if (proj.technologies) writeCol(`Technologies: ${proj.technologies}`, { size: bodySize - 0.5, color: accent });
        if (proj.description) writeCol(`• ${proj.description}`);
        if (proj.contribution) writeCol(`• Contribution: ${proj.contribution}`);
        if (proj.link) writeCol(`Link: ${proj.link}`, { size: bodySize - 0.8, color: [71, 85, 105] });
        setY(getY() + 1.5);
      }
    } else if (key === 'internships' && Array.isArray(data.internships) && data.internships.some((x) => x.organization || x.role || x.responsibilities)) {
      drawHeader('Internship & Work Experience');
      for (const exp of data.internships) {
        if (!exp.organization && !exp.role && !exp.responsibilities) continue;
        ensureColSpace(14);
        const titleLine = [exp.role, exp.organization, exp.duration].filter(Boolean).join(' — ');
        writeCol(titleLine, { bold: true, color: [15, 23, 42] });
        if (exp.skillsUsed) writeCol(`Skills Used: ${exp.skillsUsed}`, { size: bodySize - 0.5, color: accent });
        if (exp.responsibilities) writeCol(`• ${exp.responsibilities}`);
        if (exp.achievements) writeCol(`• Outcome: ${exp.achievements}`);
        setY(getY() + 1.5);
      }
    } else if (key === 'certifications' && Array.isArray(data.certifications) && data.certifications.some((c) => c.name)) {
      drawHeader('Certifications');
      for (const cert of data.certifications) {
        if (!cert.name) continue;
        writeCol(`• ${[cert.name, cert.issuer, cert.year].filter(Boolean).join(' — ')}`);
      }
    } else if (key === 'achievements' && Array.isArray(data.achievements) && data.achievements.some((a) => a.title || a.description)) {
      drawHeader('Achievements');
      for (const ach of data.achievements) {
        if (!ach.title && !ach.description) continue;
        writeCol(`• ${[ach.title, ach.year ? `(${ach.year})` : ''].filter(Boolean).join(' ')}${ach.description ? `: ${ach.description}` : ''}`);
      }
    } else if (key === 'positions' && Array.isArray(data.positions) && data.positions.some((pos) => pos.title || pos.organization)) {
      drawHeader('Positions of Responsibility');
      for (const pos of data.positions) {
        if (!pos.title && !pos.organization) continue;
        writeCol([pos.title, pos.organization, pos.duration].filter(Boolean).join(' — '), { bold: true, color: [15, 23, 42] });
        if (pos.description) writeCol(`• ${pos.description}`);
      }
    } else if (key === 'languages' && Array.isArray(data.languages) && data.languages.some((l) => l.name)) {
      drawHeader('Languages');
      writeCol(data.languages.filter((l) => l.name).map((l) => (l.proficiency ? `${l.name} (${l.proficiency})` : l.name)).join('  ·  '));
    } else if (key === 'objective' && data.objective) {
      drawHeader('Career Objective');
      writeCol(data.objective);
    } else if (key === 'workExperience' && Array.isArray(data.workExperience) && data.workExperience.some((x) => x.organization || x.role || x.responsibilities)) {
      drawHeader('Work Experience');
      for (const exp of data.workExperience) {
        if (!exp.organization && !exp.role && !exp.responsibilities) continue;
        ensureColSpace(14);
        writeCol([exp.role, exp.organization, exp.duration].filter(Boolean).join(' — '), { bold: true, color: [15, 23, 42] });
        if (exp.skillsUsed) writeCol(`Skills Used: ${exp.skillsUsed}`, { size: bodySize - 0.5, color: accent });
        if (exp.responsibilities) writeCol(`• ${exp.responsibilities}`);
        if (exp.achievements) writeCol(`• Outcome: ${exp.achievements}`);
        setY(getY() + 1.5);
      }
    } else if (key === 'trainingWorkshops' && Array.isArray(data.trainingWorkshops) && data.trainingWorkshops.some((w) => w.title || w.organization)) {
      drawHeader('Training & Workshops');
      for (const w of data.trainingWorkshops) {
        if (!w.title && !w.organization) continue;
        writeCol(`• ${[w.title, w.organization, w.duration].filter(Boolean).join(' — ')}${w.description ? `: ${w.description}` : ''}`);
      }
    } else if (key === 'extracurricular' && Array.isArray(data.extracurricular) && data.extracurricular.some((ex) => ex.title || ex.description)) {
      drawHeader('Extracurricular Activities');
      for (const ex of data.extracurricular) {
        if (!ex.title && !ex.description) continue;
        writeCol(`• ${[ex.title, ex.role, ex.year].filter(Boolean).join(' — ')}${ex.description ? `: ${ex.description}` : ''}`);
      }
    } else if (key === 'additionalInfo' && data.additionalInfo) {
      drawHeader('Additional Information');
      writeCol(data.additionalInfo);
    }
  };

  const order = (Array.isArray(data.sectionOrder) ? data.sectionOrder : []).filter((k) => !hiddenSet.has(k));

  if (tpl.layout === 'sidebar') {
    const sidebarKeys = ['technicalSkills', 'softSkills', 'languages', 'certifications'];
    const railKeys = order.filter((k) => sidebarKeys.includes(k));
    const mainKeys = order.filter((k) => !sidebarKeys.includes(k));
    const leftWidth = contentWidth * 0.34;
    const rightWidth = contentWidth * 0.62;
    const leftX = margin;
    const rightX = margin + leftWidth + contentWidth * 0.04;
    const startY = y;

    // Draw subtle sidebar background on page 1
    doc.setFillColor(248, 250, 252);
    doc.rect(leftX - 2, startY, leftWidth + 4, pageHeight - margin - startY, 'F');

    let leftY = startY + 2;
    for (const k of railKeys) {
      renderSectionContent(
        k,
        leftX,
        leftWidth,
        () => leftY,
        (v) => { leftY = v; },
        (needed) => {
          if (leftY + needed > pageHeight - margin) {
            doc.addPage();
            leftY = margin;
          }
        }
      );
    }

    doc.setPage(1);
    let rightY = startY + 2;
    let rightPage = 1;
    for (const k of mainKeys) {
      renderSectionContent(
        k,
        rightX,
        rightWidth,
        () => rightY,
        (v) => { rightY = v; },
        (needed) => {
          if (rightY + needed > pageHeight - margin) {
            rightPage += 1;
            if (rightPage > doc.getNumberOfPages()) doc.addPage();
            else doc.setPage(rightPage);
            rightY = margin;
          }
        }
      );
    }
    doc.setPage(doc.getNumberOfPages());
    y = Math.max(leftY, rightY);
  } else {
    for (const key of order) {
      renderSectionContent(
        key,
        margin,
        contentWidth,
        () => y,
        (v) => { y = v; },
        (needed) => ensureSpace(needed)
      );
    }
  }

  // Custom Sections
  if (Array.isArray(data.customSections) && data.customSections.length) {
    for (const cs of data.customSections) {
      if (!cs.title && !cs.content) continue;
      ensureSpace(14);
      y += 2.5;
      doc.setFont(baseFont, 'bold');
      doc.setFontSize(bodySize + 0.8);
      doc.setTextColor(...accent);
      doc.text(String(cs.title || 'Custom Section').toUpperCase(), margin, y);
      y += 1.5;
      doc.setDrawColor(...accent);
      doc.setLineWidth(0.35);
      doc.line(margin, y, pageWidth - margin, y);
      y += 3.8;
      if (cs.content) writeWrapped(cs.content);
    }
  }

  const safeName = String(filename || data.personalInfo?.fullName || 'Resume')
    .trim()
    .replace(/[^a-z0-9_-]+/gi, '_')
    .replace(/^_+|_+$/g, '');
  doc.save(`${safeName || 'Resume'}.pdf`);
}
