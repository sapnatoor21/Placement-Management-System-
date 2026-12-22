const {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
} = require("docx");

function asText(value) {
  return String(value ?? "").trim();
}

function headingParagraph(title, accentHex = "20245B") {
  return new Paragraph({
    spacing: { before: 220, after: 80 },
    border: {
      bottom: {
        color: accentHex.replace("#", ""),
        space: 2,
        style: BorderStyle.SINGLE,
        size: 6,
      },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        size: 21,
        color: accentHex.replace("#", ""),
      }),
    ],
  });
}

function bulletParagraph(text) {
  return new Paragraph({
    bullet: { level: 0 },
    spacing: { after: 40 },
    children: [new TextRun({ text: asText(text), size: 20, color: "1E293B" })],
  });
}

async function generateResumeDocxBuffer(resumeData = {}) {
  const data = resumeData || {};
  const p = data.personalInfo || {};
  const hiddenSet = new Set(Array.isArray(data.hiddenSections) ? data.hiddenSections : []);
  const accent = String(data.style?.accentColor || "#20245B").replace("#", "") || "20245B";
  const children = [];

  // Header
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: asText(p.fullName) || "Candidate Resume",
          bold: true,
          size: 36,
          color: accent,
        }),
      ],
    })
  );

  if (asText(p.professionalTitle)) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: asText(p.professionalTitle),
            bold: true,
            size: 21,
            color: "475569",
          }),
        ],
      })
    );
  }

  const contactParts = [p.email, p.phone, p.location].map(asText).filter(Boolean);
  if (contactParts.length) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 20 },
        children: [new TextRun({ text: contactParts.join("  |  "), size: 19, color: "334155" })],
      })
    );
  }

  const linkParts = [p.linkedin, p.github, p.portfolio].map(asText).filter(Boolean);
  if (linkParts.length) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        children: [new TextRun({ text: linkParts.join("  |  "), size: 18, color: accent })],
      })
    );
  }

  const defaultOrder = [
    "objective",
    "summary",
    "education",
    "technicalSkills",
    "softSkills",
    "projects",
    "internships",
    "workExperience",
    "certifications",
    "trainingWorkshops",
    "achievements",
    "positions",
    "extracurricular",
    "languages",
    "additionalInfo",
  ];
  const order = Array.isArray(data.sectionOrder) && data.sectionOrder.length
    ? [...data.sectionOrder, ...defaultOrder.filter((k) => !data.sectionOrder.includes(k))]
    : defaultOrder;

  for (const key of order) {
    if (hiddenSet.has(key)) continue;

    if (key === "objective" && asText(data.objective)) {
      children.push(headingParagraph("Career Objective", accent));
      children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: asText(data.objective), size: 20, color: "1E293B" })] }));
    } else if (key === "summary" && asText(data.summary)) {
      children.push(headingParagraph("Professional Summary", accent));
      children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: asText(data.summary), size: 20, color: "1E293B" })] }));
    } else if (key === "education" && Array.isArray(data.education) && data.education.some((e) => e.course || e.institution)) {
      children.push(headingParagraph("Education", accent));
      for (const edu of data.education) {
        if (!edu.course && !edu.institution) continue;
        const head = [edu.course, edu.specialization ? `(${edu.specialization})` : ""].filter(Boolean).join(" ");
        children.push(new Paragraph({ spacing: { before: 40, after: 15 }, children: [new TextRun({ text: head || "Degree", bold: true, size: 20, color: "0F172A" })] }));
        const meta = [
          edu.institution,
          edu.startYear || edu.endYear ? `${edu.startYear || ""}${edu.startYear && edu.endYear ? " – " : ""}${edu.endYear || ""}` : "",
          edu.cgpa ? `CGPA / Score: ${edu.cgpa}` : "",
        ].filter(Boolean);
        if (meta.length) {
          children.push(new Paragraph({ spacing: { after: 20 }, children: [new TextRun({ text: meta.join("  ·  "), italics: true, size: 19, color: "475569" })] }));
        }
        if (asText(edu.relevantCoursework)) {
          children.push(new Paragraph({ spacing: { after: 30 }, children: [new TextRun({ text: `Coursework: ${asText(edu.relevantCoursework)}`, size: 19, color: "334155" })] }));
        }
        if (asText(edu.description)) {
          children.push(new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: asText(edu.description), size: 19, color: "334155" })] }));
        }
      }
    } else if (key === "technicalSkills" && Array.isArray(data.technicalSkills) && data.technicalSkills.length) {
      children.push(headingParagraph("Technical Skills", accent));
      children.push(new Paragraph({ spacing: { after: 50 }, children: [new TextRun({ text: data.technicalSkills.join("  ·  "), size: 20, color: "1E293B" })] }));
    } else if (key === "softSkills" && Array.isArray(data.softSkills) && data.softSkills.length) {
      children.push(headingParagraph("Soft Skills", accent));
      children.push(new Paragraph({ spacing: { after: 50 }, children: [new TextRun({ text: data.softSkills.join("  ·  "), size: 20, color: "1E293B" })] }));
    } else if (key === "projects" && Array.isArray(data.projects) && data.projects.some((x) => x.title || x.description)) {
      children.push(headingParagraph("Projects", accent));
      for (const proj of data.projects) {
        if (!proj.title && !proj.description) continue;
        const t = [proj.title || "Project", proj.duration ? `(${proj.duration})` : ""].filter(Boolean).join(" ");
        children.push(new Paragraph({ spacing: { before: 50, after: 15 }, children: [new TextRun({ text: t, bold: true, size: 20, color: "0F172A" })] }));
        if (asText(proj.technologies)) {
          children.push(new Paragraph({ spacing: { after: 15 }, children: [new TextRun({ text: `Technologies: ${asText(proj.technologies)}`, italics: true, size: 18, color: accent })] }));
        }
        if (asText(proj.description)) children.push(bulletParagraph(proj.description));
        if (asText(proj.contribution)) children.push(bulletParagraph(`Contribution: ${proj.contribution}`));
        if (asText(proj.link)) {
          children.push(new Paragraph({ spacing: { after: 25 }, children: [new TextRun({ text: `Link: ${asText(proj.link)}`, size: 18, color: "475569" })] }));
        }
      }
    } else if ((key === "internships" || key === "workExperience") && Array.isArray(data[key]) && data[key].some((x) => x.organization || x.role || x.responsibilities)) {
      children.push(headingParagraph(key === "internships" ? "Internships" : "Work Experience", accent));
      for (const exp of data[key]) {
        if (!exp.organization && !exp.role && !exp.responsibilities) continue;
        children.push(new Paragraph({ spacing: { before: 50, after: 15 }, children: [new TextRun({ text: [exp.role, exp.organization, exp.duration].filter(Boolean).join(" — "), bold: true, size: 20, color: "0F172A" })] }));
        if (asText(exp.skillsUsed)) {
          children.push(new Paragraph({ spacing: { after: 15 }, children: [new TextRun({ text: `Skills: ${asText(exp.skillsUsed)}`, italics: true, size: 18, color: accent })] }));
        }
        if (asText(exp.responsibilities)) children.push(bulletParagraph(exp.responsibilities));
        if (asText(exp.achievements)) children.push(bulletParagraph(`Outcome: ${exp.achievements}`));
      }
    } else if (key === "certifications" && Array.isArray(data.certifications) && data.certifications.some((c) => c.name)) {
      children.push(headingParagraph("Certifications", accent));
      for (const c of data.certifications) {
        if (!c.name) continue;
        children.push(bulletParagraph([c.name, c.issuer, c.year].filter(Boolean).join(" — ")));
      }
    } else if (key === "trainingWorkshops" && Array.isArray(data.trainingWorkshops) && data.trainingWorkshops.some((w) => w.title || w.organization)) {
      children.push(headingParagraph("Training & Workshops", accent));
      for (const w of data.trainingWorkshops) {
        if (!w.title && !w.organization) continue;
        children.push(bulletParagraph([w.title, w.organization, w.duration].filter(Boolean).join(" — ") + (w.description ? `: ${w.description}` : "")));
      }
    } else if (key === "achievements" && Array.isArray(data.achievements) && data.achievements.some((a) => a.title || a.description)) {
      children.push(headingParagraph("Achievements & Awards", accent));
      for (const a of data.achievements) {
        if (!a.title && !a.description) continue;
        children.push(bulletParagraph([a.title, a.year ? `(${a.year})` : ""].filter(Boolean).join(" ") + (a.description ? `: ${a.description}` : "")));
      }
    } else if (key === "positions" && Array.isArray(data.positions) && data.positions.some((pos) => pos.title || pos.organization)) {
      children.push(headingParagraph("Positions of Responsibility", accent));
      for (const pos of data.positions) {
        if (!pos.title && !pos.organization) continue;
        children.push(new Paragraph({ spacing: { before: 35, after: 10 }, children: [new TextRun({ text: [pos.title, pos.organization, pos.duration].filter(Boolean).join(" — "), bold: true, size: 20, color: "0F172A" })] }));
        if (asText(pos.description)) children.push(bulletParagraph(pos.description));
      }
    } else if (key === "extracurricular" && Array.isArray(data.extracurricular) && data.extracurricular.some((ex) => ex.title || ex.description)) {
      children.push(headingParagraph("Extracurricular Activities", accent));
      for (const ex of data.extracurricular) {
        if (!ex.title && !ex.description) continue;
        children.push(bulletParagraph([ex.title, ex.role, ex.year].filter(Boolean).join(" — ") + (ex.description ? `: ${ex.description}` : "")));
      }
    } else if (key === "languages" && Array.isArray(data.languages) && data.languages.some((l) => l.name)) {
      children.push(headingParagraph("Languages", accent));
      children.push(new Paragraph({ spacing: { after: 50 }, children: [new TextRun({ text: data.languages.filter((l) => l.name).map((l) => (l.proficiency ? `${l.name} (${l.proficiency})` : l.name)).join("  ·  "), size: 20, color: "1E293B" })] }));
    } else if (key === "additionalInfo" && asText(data.additionalInfo)) {
      children.push(headingParagraph("Additional Information", accent));
      children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: asText(data.additionalInfo), size: 20, color: "1E293B" })] }));
    }
  }

  if (Array.isArray(data.customSections)) {
    for (const cs of data.customSections) {
      if (!asText(cs?.title) && !asText(cs?.content)) continue;
      children.push(headingParagraph(asText(cs.title) || "Additional Section", accent));
      if (asText(cs.content)) {
        children.push(new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: asText(cs.content), size: 20, color: "1E293B" })] }));
      }
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 680, right: 720, bottom: 680, left: 720 },
          },
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}

module.exports = { generateResumeDocxBuffer };
