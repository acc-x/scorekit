import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import { publicReportUrl } from "@/lib/urls";

import { scoreLevelForPillar, type PillarAnswers } from "@scorekit/core";
import { questions, sections } from "@/lib/questions";
import { projectReport, type ReportModel } from "@/lib/report-model";
import { getActiveTemplateContent } from "@/lib/active-template";
import { isLocalDemo, isLoopbackRequest } from "@/lib/local-demo";
import { REPORT_UNAVAILABLE } from "@/lib/report-version";
import type { ReportRecord } from "@/lib/report-store/types";
import { buildPdfTheme, type PdfTheme } from "./theme";

// PDF punctuation applies to template copy only. Keep verbatim free text.
const textQuestions = new Set(questions.filter((q) => q.inputType === "text").map((q) => q.id));

/**
 * Fallback PDF labels for templates that don't override them via
 * `content.report.pdfLabels` (and the hero headline, via `bandIntros[band].headline`).
 * Deliberately template-agnostic — they must never contain "readiness" (or any
 * other template-specific noun), so an under-specified template can't leak the
 * wrong wording. The AI Readiness template supplies its own "readiness" wording
 * explicitly via its `pdfLabels`.
 */
export const PDF_LABEL_DEFAULTS = {
  heroHeadline: "Your results in context",
  overall: "OVERALL SCORE",
  pillarScores: "Score by area",
  scoredAppendixSubtitle:
    "Your answers to the scored questions used to calculate your scores.",
} as const;

type PdfRequestBody = {
  token: string;
  report?: ReportRecord;
};

export const runtime = "nodejs";

// ---------------------------------------------------------------------------
// Shared helpers (module-level so all page renderers can use them)
// ---------------------------------------------------------------------------

const cardRadius = 4.5;
const sectionContentY = 128;

function scoreColor(score: number, colors: PdfTheme["colors"]): string {
  const level = scoreLevelForPillar(score);
  if (level === "low") return colors.scoreLow;
  if (level === "medium") return colors.scoreMedium;
  return colors.scoreHigh;
}

function drawOverline(
  doc: PDFKit.PDFDocument,
  colors: PdfTheme["colors"],
  label: string,
  x: number,
  y: number,
  width: number,
  { dark = false, align = "left" }: { dark?: boolean; align?: "left" | "right" } = {},
): number {
  doc.font("Helvetica-Bold").fontSize(10).fillColor(dark ? colors.accentTextOnDark : colors.accentText)
    .text(label.toUpperCase(), x, y, { width, align });
  const ruleX = align === "right" ? x + width - 24 : x;
  const ruleY = doc.y + 3;
  doc.save().moveTo(ruleX, ruleY).lineTo(ruleX + 24, ruleY).lineWidth(1.5).stroke(colors.accent).restore();
  return ruleY + 6;
}

function drawSectionHeader(doc: PDFKit.PDFDocument, theme: PdfTheme, title: string, subtitle: string) {
  const { colors } = theme;
  const x = doc.page.margins.left;
  const right = doc.page.width - doc.page.margins.right;
  doc.save().rect(0, 0, doc.page.width, 112).fill(colors.headerBg).restore();
  const hasLogo = drawReportLogo(doc, theme, right - 102, 44, 17);
  const titleWidth = right - x - (hasLogo ? 129 : 0);

  doc.font("Helvetica-Bold").fontSize(20).fillColor(colors.headerText)
    .text(title, x, 44, { width: titleWidth });
  doc.font("Helvetica").fontSize(10).fillColor(colors.headerText)
    .text(subtitle, x, doc.y + 6, { width: right - x });
}

function levelLabel(l: "low" | "medium" | "high"): string {
  if (l === "low") return "Needs focus";
  if (l === "medium") return "Building";
  return "Strong";
}

// ---------------------------------------------------------------------------
// Shared logo and section header
// ---------------------------------------------------------------------------

function drawReportLogo(doc: PDFKit.PDFDocument, theme: PdfTheme, x: number, y: number, height: number): boolean {
  if (theme.logo?.src) {
    const rawSrc = theme.logo.src;
    const rawRelPath = rawSrc.replace(/^\//, "");

    const relCandidates: string[] = [];
    const pushRel = (rel: string | undefined) => {
      if (!rel) return;
      if (!relCandidates.includes(rel)) relCandidates.push(rel);
    };

    // Prefer a raster logo for PDFKit, even if the configured src is SVG.
    if (/\.svg$/i.test(rawRelPath)) {
      pushRel(rawRelPath.replace(/\.svg$/i, ".png"));
    }
    pushRel(rawRelPath);

    // Back-compat: if template uses /brands/{id}/logo-*.png, also try /logos/{id}.png
    const parts = rawRelPath.split("/");
    if (parts[0] === "brands" && parts.length >= 3) {
      const brandId = parts[1];
      pushRel(`logos/${brandId}.png`);
    }

    const cwd = process.cwd();
    const baseDirs = [
      path.join(cwd, "public"),
      path.join(cwd, "apps/web/public"),
      path.join(cwd, "..", "public"),
      path.join(cwd, "..", "apps/web/public"),
    ];

    for (const relPath of relCandidates) {
      for (const baseDir of baseDirs) {
        const absPath = path.join(baseDir, relPath);
        try {
          if (!fs.existsSync(absPath)) continue;
          doc.image(absPath, x, y, { fit: [height * 6, height] });
          return true;
        } catch {
          // ignore logo issues
        }
      }
    }

    console.warn(`[pdf] Logo not rendered. src=${rawSrc}`);
  }
  return false;
}

// ---------------------------------------------------------------------------
// Page 1 — Executive Snapshot
// ---------------------------------------------------------------------------

function renderPage1ExecutiveSnapshot(
  doc: PDFKit.PDFDocument,
  model: ReportModel,
  theme: PdfTheme,
) {
  const { colors } = theme;
  const { result, lead, scores, priority, strength } = model;

  const pageW = doc.page.width;
  const pageH = doc.page.height;
  const pageX = doc.page.margins.left;
  const contentW = pageW - doc.page.margins.left - doc.page.margins.right;
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

  doc.save().rect(0, 0, pageW, pageH).fill(colors.pageBg).restore();
  doc.save().rect(0, 0, pageW, 150).fill(colors.headerBg).restore();
  const logoRendered = drawReportLogo(doc, theme, pageX, 28, 22);
  const headerTextX = pageX;
  const headerTextY = logoRendered ? 72 : 34;

  drawOverline(doc, colors, "Executive snapshot", headerTextX, 32, contentW, { dark: true, align: "right" });

  doc
    .font("Helvetica-Bold")
    .fontSize(22)
    .fillColor(colors.headerText)
    .text(model.reportTitle, headerTextX, headerTextY, { width: contentW });

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(colors.headerText)
    .text(`Prepared for ${lead.name} · ${lead.company}`, headerTextX, headerTextY + 28, { width: contentW });

  const heroX = pageX;
  const heroY = Math.max(108, doc.y + 12);
  if (heroY + 16 > 150) {
    doc.save().rect(0, 150, pageW, heroY + 16 - 150).fill(colors.headerBg).restore();
  }
  const heroW = contentW;

  const leftW = 142;
  const heroPad = 18;
  const leftX = heroX + heroPad;
  const rightX = heroX + heroPad + leftW + 18;
  const rightW = heroW - (rightX - heroX) - heroPad;

  const bandLabel = result.band;
  const bandCopy = model.band;
  const bandHeadline = bandCopy?.headline ?? PDF_LABEL_DEFAULTS.heroHeadline;
  const bandIntroText = bandCopy?.intro ?? "";

  doc.font("Helvetica-Bold").fontSize(10);
  const heroHeadlineY = heroY + 27 + doc.heightOfString("WHAT YOUR SCORE MEANS", { width: rightW });
  doc.font("Helvetica-Bold").fontSize(14);
  const heroHeadlineH = doc.heightOfString(bandHeadline, { width: rightW });

  const heroIntroY = heroHeadlineY + heroHeadlineH + 6;
  doc.font("Helvetica").fontSize(10);
  const introH = doc.heightOfString(bandIntroText, { width: rightW, lineGap: 2 });

  const computedHeroH = Math.max(140, Math.ceil(heroIntroY - heroY + introH + 18));

  doc
    .save()
    .roundedRect(heroX, heroY, heroW, computedHeroH, cardRadius)
    .fillAndStroke(colors.surface, colors.border)
    .restore();

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(colors.mutedText)
    .text(model.pdfLabels?.overall ?? PDF_LABEL_DEFAULTS.overall, leftX, heroY + 18);

  doc
    .font("Helvetica-Bold")
    .fontSize(44)
    .fillColor(colors.text)
    .text(`${result.percentage}%`, leftX, heroY + 34);

  const levelText = `Level: ${bandLabel}`;
  doc.font("Helvetica-Bold").fontSize(10);
  const pillW = Math.min(leftW, Math.ceil(doc.widthOfString(levelText)) + 20);
  const pillH = Math.ceil(doc.heightOfString(levelText, { width: pillW - 20 })) + 12;
  const pillY = heroY + 88;

  doc.save().roundedRect(leftX, pillY, pillW, pillH, cardRadius).fill(colors.headerBg).restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(10)
    .fillColor(colors.headerText)
    .text(levelText, leftX + 10, pillY + 6, { width: pillW - 20 });

  drawOverline(doc, colors, "What your score means", rightX, heroY + 18, rightW);

  doc
    .font("Helvetica-Bold")
    .fontSize(14)
    .fillColor(colors.text)
    .text(bandHeadline, rightX, heroHeadlineY, { width: rightW });

  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(colors.mutedText)
    .text(bandIntroText, rightX, heroIntroY, { width: rightW, lineGap: 2 });

  const gridTopY = heroY + computedHeroH + 26;
  const gutter = 24;
  const colW = (contentW - gutter) / 2;
  const col1X = pageX;
  const col2X = pageX + colW + gutter;

  const recommendation = priority?.recommendation;

  const drawSectionLabel = (x: number, y: number, label: string) => {
    doc.font("Helvetica-Bold").fontSize(10).fillColor(colors.mutedText).text(label.toUpperCase(), x, y, { width: colW });
  };

  let leftY = drawOverline(doc, colors, "Where to focus", col1X, gridTopY, colW) + 12;

  for (const [label, area] of [["Highest score", strength], ["Lowest score", priority]] as const) {
    if (!area) continue;

    drawSectionLabel(col1X, leftY, label);
    doc
      .font("Helvetica-Bold")
      .fontSize(13)
      .fillColor(colors.text)
      .text(`${area.label} · ${area.score.toFixed(1)}/5`, col1X, doc.y + 3, { width: colW });
    leftY = doc.y + 14;
  }

  if (recommendation) {
    drawSectionLabel(col1X, leftY, "A practical first step");
    doc
      .font("Helvetica-Bold")
      .fontSize(11)
      .fillColor(colors.text)
      .text(recommendation.headline, col1X, doc.y + 4, { width: colW });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.mutedText)
      .text(recommendation.action, col1X, doc.y + 4, { width: colW, lineGap: 2 });
  } else {
    const focusMessage = scores.length > 1 && !priority
      ? "There’s no single lowest score. Use the recommendations on the next page to choose a place to start."
      : "See the next page for recommendations you can put into practice.";
    doc.font("Helvetica").fontSize(10).fillColor(colors.text).text(focusMessage, col1X, leftY, { width: colW, lineGap: 2 });
  }
  leftY = doc.y;

  let rightY = drawOverline(doc, colors, model.pdfLabels?.pillarScores ?? PDF_LABEL_DEFAULTS.pillarScores, col2X, gridTopY, colW) + 12;

  if (!scores.length) {
    doc.font("Helvetica").fontSize(10).fillColor(colors.mutedText)
      .text("No area scores available.", col2X, rightY, { width: colW });
    rightY = doc.y;
  }

  const barW = colW;
  const barH = 8;

  for (const { label, score } of scores) {
    const barColor = scoreColor(score, colors);

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.text)
      .text(label, col2X, rightY, { width: colW - 40 });
    const labelBottom = doc.y;
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(colors.mutedText)
      .text(`${score.toFixed(1)}/5`, col2X + colW - 36, rightY, { width: 36, align: "right" });

    const barY = Math.max(labelBottom, doc.y) + 4;
    doc.save().roundedRect(col2X, barY, barW, barH, 4).fill(colors.pageBg).stroke(colors.border).restore();
    doc.save().roundedRect(col2X, barY, barW * clamp(score / 5, 0, 1), barH, 4).fill(barColor).restore();

    rightY = barY + barH + 12;
  }

  const bottomY = pageH - doc.page.margins.bottom;
  drawCtaCard(doc, theme, model.cta, Math.max(leftY, rightY) + 20, bottomY, undefined, model.cta.summaryHeadline);

  // Footer is now drawn globally across all pages — see drawGlobalFooters().
}

// ---------------------------------------------------------------------------
// Shared CTA card — used on both the insights page and the final appendix page
// ---------------------------------------------------------------------------

/**
 * Draws a CTA card: headline + body text, then a centred button.
 * Handles pagination — adds a new page if there isn't enough room.
 * Returns the Y position immediately after the card.
 */
function drawCtaCard(
  doc: PDFKit.PDFDocument,
  theme: PdfTheme,
  cta: ReportModel["cta"],
  cursorY: number,
  bottomY: number,
  onNewPage?: () => number,
  headline = cta.headline,
): number {
  const { colors } = theme;
  const pageX = doc.page.margins.left;
  const contentW = doc.page.width - doc.page.margins.left - doc.page.margins.right;

  const ctaPad = 20;
  const innerW = contentW - ctaPad * 2;
  const buttonW = 240;
  const buttonH = 32;

  doc.font("Helvetica-Bold").fontSize(15);
  const headlineH = doc.heightOfString(headline, { width: innerW });

  doc.font("Helvetica").fontSize(10);
  const bodyH = doc.heightOfString(cta.body, { width: innerW, lineGap: 2 });

  const ctaH = Math.ceil(ctaPad + headlineH + 8 + bodyH + 16 + buttonH + ctaPad);

  let y = cursorY;
  if (y + ctaH > bottomY) {
    doc.addPage();
    y = onNewPage?.() ?? doc.page.margins.top + 20;
  }

  // Background card
  doc.save().roundedRect(pageX, y, contentW, ctaH, cardRadius).fill(colors.headerBg).restore();

  // Headline
  doc
    .font("Helvetica-Bold")
    .fontSize(15)
    .fillColor(colors.headerText)
    .text(headline, pageX + ctaPad, y + ctaPad, { width: innerW });

  // Body
  doc
    .font("Helvetica")
    .fontSize(10)
    .fillColor(colors.headerText)
    .text(cta.body, pageX + ctaPad, y + ctaPad + headlineH + 8, { width: innerW, lineGap: 2 });

  // Centred button
  const buttonX = pageX + Math.floor((contentW - buttonW) / 2);
  const buttonY = y + ctaH - ctaPad - buttonH;

  doc.save().roundedRect(buttonX, buttonY, buttonW, buttonH, cardRadius).fill(colors.action).restore();
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(colors.actionText)
    .text(cta.buttonText, buttonX + 12, buttonY + 10, { width: buttonW - 24, align: "center" });

  if (cta.url) {
    doc.link(pageX, y, contentW, ctaH, cta.url);
  }

  return y + ctaH;
}

// ---------------------------------------------------------------------------
// Page 2 — Insights & Recommendations
// ---------------------------------------------------------------------------

function renderPage2InsightsAndRecommendations(
  doc: PDFKit.PDFDocument,
  model: ReportModel,
  theme: PdfTheme,
) {
  const { colors } = theme;
  const { focus, strength: strongest } = model;

  const pageH = doc.page.height;
  const pageX = doc.page.margins.left;
  const contentW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottomMarginY = pageH - doc.page.margins.bottom;

  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

  const drawPageHeader = () => drawSectionHeader(
    doc, theme, "Insights and recommendations", "The most valuable actions to take in the next 30–90 days",
  );

  doc.addPage();
  drawPageHeader();

  let cursorY = sectionContentY;

  // Strength callout — expanded to include insight text and score chip (HTML parity).
  if (strongest && strongest.level !== "low") {
    const { level } = strongest;
    const strengthInsightText = strongest.insight.insight;

    const innerX = pageX + 18;
    const innerW = contentW - 36;

    // Score chip (same style as focus cards for visual consistency)
    const strongChipText = `${strongest.score.toFixed(1)}/5 · ${levelLabel(level)}`;
    doc.font("Helvetica-Bold").fontSize(10);
    const strongChipW = clamp(doc.widthOfString(strongChipText) + 26, 90, 150);

    doc.font("Helvetica-Bold").fontSize(14);
    const strongTitleH = doc.heightOfString(strongest.label, {
      width: innerW - (strongChipW + 12),
    });

    doc.font("Helvetica").fontSize(10);
    const insightH = strengthInsightText
      ? doc.heightOfString(strengthInsightText, { width: innerW, lineGap: 2 })
      : 0;

    // Dynamic height: label + title + optional insight + padding
    const strengthCardH = Math.ceil(40 + strongTitleH + 6 + insightH + 14);

    doc
      .save()
      .roundedRect(pageX, cursorY, contentW, strengthCardH, cardRadius)
      .fillAndStroke(colors.surface, colors.border)
      .restore();
    const strongTitleY = drawOverline(doc, colors, "Strength", innerX, cursorY + 16, innerW - strongChipW - 12);
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.text)
      .text(strongest.label, innerX, strongTitleY, {
        width: innerW - (strongChipW + 12),
      });

    // Score chip — top-right of the card, aligned with the label row
    const strongChipH = 22;
    const strongChipX = pageX + contentW - strongChipW - 18;
    const strongChipY = cursorY + 14;
    doc
      .save()
      .lineWidth(1)
      .roundedRect(strongChipX, strongChipY, strongChipW, strongChipH, 999)
      .fillAndStroke(colors.pageBg, colors.border)
      .restore();
    doc.save().circle(strongChipX + 9, strongChipY + 11, 2.5).fill(scoreColor(strongest.score, colors)).restore();
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(colors.mutedText)
      .text(strongChipText, strongChipX + 16, strongChipY + 6, {
        width: strongChipW - 22,
        align: "center",
      });

    if (strengthInsightText) {
      doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(colors.mutedText)
        .text(strengthInsightText, innerX, strongTitleY + strongTitleH + 6, {
          width: innerW,
          lineGap: 2,
        });
    }

    cursorY += strengthCardH + 18;
  }

  // Focus area cards — one per bottom-3 pillar, with pagination if needed.
  // IMPORTANT: We compute RELATIVE offsets first (independent of position),
  // then check pagination, then compute ABSOLUTE y-positions from the FINAL
  // cursorY. This avoids the bug where y-positions computed from a pre-pagination
  // cursorY become invalid after a page break resets cursorY.
  for (const p of focus) {
    const { level, insight, recommendation: rec } = p;

    const innerX = pageX + 18;
    const innerW = contentW - 36;
    const titleText = p.label;
    const insightTitleText = insight?.title ?? "";
    const insightBodyText = insight?.insight ?? "";

    const chipText = `${p.score.toFixed(1)}/5 · ${levelLabel(level)}`;
    doc.font("Helvetica-Bold").fontSize(10);
    const chipW = clamp(doc.widthOfString(chipText) + 26, 90, 150);

    // --- Step 1: Measure text heights (position-independent) ---
    doc.font("Helvetica-Bold").fontSize(14);
    const titleH = doc.heightOfString(titleText, { width: innerW - (chipW + 12), lineGap: 2 });

    doc.font("Helvetica").fontSize(10);
    const insightTitleH = doc.heightOfString(insightTitleText, { width: innerW });

    doc.font("Helvetica").fontSize(10);
    const insightBodyH = doc.heightOfString(insightBodyText, { width: innerW, lineGap: 2 });

    const recWidth = innerW - 24;
    const recHeadline = rec?.headline ?? "Recommendation";
    const recAction = rec?.action ?? "";
    doc.font("Helvetica-Bold").fontSize(10);
    const recHeadlineH = doc.heightOfString(recHeadline, { width: recWidth });
    doc.font("Helvetica").fontSize(10);
    const recActionH = doc.heightOfString(recAction, { width: recWidth });
    const recH = Math.ceil(16 + recHeadlineH + 2 + recActionH);

    // --- Step 2: Compute RELATIVE offsets from card top ---
    const relLabel = 16;
    const relTitle = 40;
    const relInsightTitle = relTitle + titleH + 6;
    const relInsightBody = relInsightTitle + insightTitleH + 6;
    const relRec = relInsightBody + insightBodyH + 12;
    const cardH = Math.ceil(relRec + recH + 12);

    // --- Step 3: Pagination check (may reset cursorY) ---
    if (cursorY + cardH > bottomMarginY - 8) {
      doc.addPage();
      drawPageHeader();
      cursorY = sectionContentY;
    }

    // --- Step 4: Compute ABSOLUTE positions from FINAL cursorY ---
    const yLabel = cursorY + relLabel;
    const yTitle = cursorY + relTitle;
    const yInsightTitle = cursorY + relInsightTitle;
    const yInsightBody = cursorY + relInsightBody;
    const yRec = cursorY + relRec;

    doc.save().roundedRect(pageX, cursorY, contentW, cardH, cardRadius).fillAndStroke(colors.surface, colors.border).restore();
    drawOverline(doc, colors, "Focus area", innerX, yLabel, innerW - chipW - 12);

    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor(colors.text)
      .text(titleText, innerX, yTitle, { width: innerW - (chipW + 12), lineGap: 2 });

    const chipH = 22;
    const chipX = pageX + contentW - chipW - 18;
    const chipY = yLabel - 2; // Align with the label row, not the title
    doc
      .save()
      .lineWidth(1)
      .roundedRect(chipX, chipY, chipW, chipH, 999)
      .fillAndStroke(colors.pageBg, colors.border)
      .restore();
    doc.save().circle(chipX + 9, chipY + 11, 2.5).fill(scoreColor(p.score, colors)).restore();
    doc
      .font("Helvetica-Bold")
      .fontSize(9)
      .fillColor(colors.mutedText)
      .text(chipText, chipX + 16, chipY + 6, { width: chipW - 22, align: "center" });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.mutedText)
      .text(insightTitleText, innerX, yInsightTitle, { width: innerW });

    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.text)
      .text(insightBodyText, innerX, yInsightBody, { width: innerW, lineGap: 2 });

    doc
      .save()
      .lineWidth(1)
      .roundedRect(innerX, yRec, innerW, recH, cardRadius)
      .fillAndStroke(colors.pageBg, colors.border)
      .restore();
    doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(colors.text)
      .text(recHeadline, innerX + 12, yRec + 8, { width: recWidth });
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor(colors.mutedText)
      .text(recAction, innerX + 12, yRec + 10 + recHeadlineH, { width: recWidth });

    cursorY += cardH + 18;
  }

  // CTA — shared design via drawCtaCard
  drawCtaCard(doc, theme, model.cta, cursorY, bottomMarginY, () => {
    drawPageHeader();
    return sectionContentY;
  });
}

// ---------------------------------------------------------------------------
// Page 3+ — Answer Appendix
// ---------------------------------------------------------------------------

/**
 * Renders the answer appendix pages and returns the final cursorY position
 * so the caller can append a CTA block after the last pillar group.
 */
function renderPage3AnswerAppendix(
  doc: PDFKit.PDFDocument,
  theme: PdfTheme,
  model: ReportModel,
): number | undefined {
  const { colors } = theme;
  const { scoredPillars, contextPillars } = model;

  if (!scoredPillars.length && !contextPillars.length) {
    return;
  }

  const pageH = doc.page.height;
  const pageX = doc.page.margins.left;
  const contentW = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const bottomY = pageH - doc.page.margins.bottom;

  const drawHeader = (subtitle: string) => drawSectionHeader(doc, theme, "Answer appendix", subtitle);

  const ensureSpace = (neededHeight: number, cursorY: number, sectionSubtitle: string) => {
    if (cursorY + neededHeight <= bottomY - 12) return cursorY;
    doc.addPage();
    drawHeader(sectionSubtitle);
    return sectionContentY;
  };

  // Compact table-row layout: one card per pillar containing all Q&A rows with thin
  // dividers — matches the HTML report's dense, scannable format.
  const renderPillarGroup = (pillars: PillarAnswers[], sectionSubtitle: string, cursorY: number) => {
    let y = cursorY;

    for (const pillar of pillars) {
      const pillarTitle = pillar.pillarName;
      const score = model.result.pillarScores[pillar.pillarId];
      const scoreText = typeof score === "number" ? `${score.toFixed(1)} / 5` : undefined;

      // --- Pillar header bar ---
      y = ensureSpace(40, y, sectionSubtitle);
      const headerH = 32;
      doc
        .save()
        .roundedRect(pageX, y, contentW, headerH, cardRadius)
        .fill(colors.surface)
        .restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(10)
        .fillColor(colors.text)
        .text(pillarTitle, pageX + 16, y + 10, { width: contentW - 120 });

      if (scoreText && typeof score === "number") {
        doc.save().circle(pageX + contentW - 53, y + 15, 2.5).fill(scoreColor(score, colors)).restore();
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(colors.mutedText)
          .text(scoreText, pageX + contentW - 80, y + 10, { width: 68, align: "right" });
      }

      y += headerH + 2;

      // --- Q&A rows (compact, tight spacing) ---
      for (let qi = 0; qi < pillar.answers.length; qi++) {
        const answer = pillar.answers[qi];
        const qText = answer.questionText.replaceAll(" — ", ": ");
        const aText = textQuestions.has(answer.questionId)
          ? answer.displayAnswer
          : answer.displayAnswer.replaceAll(" — ", ": ");

        doc.font("Helvetica").fontSize(9);
        const qH = doc.heightOfString(qText, { width: contentW - 32 });
        doc.font("Helvetica-Bold").fontSize(9);
        const aH = doc.heightOfString(aText, { width: contentW - 32 });

        const rowH = Math.ceil(6 + qH + 2 + aH + 6);
        y = ensureSpace(rowH + 2, y, sectionSubtitle);

        // Question text (muted, small)
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(colors.mutedText)
          .text(qText, pageX + 16, y + 6, { width: contentW - 32 });

        // Answer text (bold, darker)
        doc
          .font("Helvetica-Bold")
          .fontSize(9)
          .fillColor(colors.text)
          .text(aText, pageX + 16, y + 6 + qH + 2, { width: contentW - 32 });

        y += rowH;

        // Thin divider between rows (except after the last row)
        if (qi < pillar.answers.length - 1) {
          doc
            .save()
            .moveTo(pageX + 16, y)
            .lineTo(pageX + contentW - 16, y)
            .lineWidth(0.5)
            .strokeOpacity(0.3)
            .stroke(colors.border)
            .restore();
          y += 1;
        }
      }

      y += 14; // gap between pillar groups
    }

    return y;
  };

  // --- Scored pillars section ---
  if (scoredPillars.length > 0) {
    const scoredSubtitle =
      model.pdfLabels?.scoredAppendixSubtitle ??
      PDF_LABEL_DEFAULTS.scoredAppendixSubtitle;
    doc.addPage();
    drawHeader(scoredSubtitle);

    let y = sectionContentY;

    y = drawOverline(doc, colors, "How we calculated your scores", pageX, y, contentW) + 12;

    y = renderPillarGroup(scoredPillars, scoredSubtitle, y);

    // --- Context/Profile section ---
    if (contextPillars.length > 0) {
      const profileSubtitle = "The context you provided during the assessment.";
      const profileStartPage = doc.page;

      if (y + 120 > bottomY) {
        doc.addPage();
        drawHeader(profileSubtitle);
        y = sectionContentY;
      } else {
        y += 10;
      }

      y = drawOverline(doc, colors, "Your profile", pageX, y, contentW) + 12;
      if (doc.page === profileStartPage) {
        doc.font("Helvetica").fontSize(9).fillColor(colors.mutedText)
          .text(profileSubtitle, pageX, y - 6, { width: contentW });
        y = doc.y + 8;
      }

      y = renderPillarGroup(contextPillars, profileSubtitle, y);
    }

    return y;
  } else {
    const subtitle = "Your answers, grouped by pillar.";
    doc.addPage();
    drawHeader(subtitle);
    return renderPillarGroup(contextPillars, subtitle, sectionContentY);
  }
}

// ---------------------------------------------------------------------------
// Main renderer
// ---------------------------------------------------------------------------

/**
 * Draws the CTA block at the end of the answer appendix — a compelling
 * "book a call" prompt so the PDF doesn't just trail off after raw answers.
 */
function renderFinalCta(
  doc: PDFKit.PDFDocument,
  theme: PdfTheme,
  cta: ReportModel["cta"],
  cursorY: number,
) {
  const pageH = doc.page.height;
  const bottomY = pageH - doc.page.margins.bottom;
  drawCtaCard(doc, theme, cta, cursorY + 10, bottomY);
}

/**
 * Draws a consistent footer bar on every page: report URL link + page number.
 * Called once after all content is rendered — iterates over the buffered pages
 * using pdfkit's page switching API.
 */
function drawGlobalFooters(
  doc: PDFKit.PDFDocument,
  theme: PdfTheme,
  reportUrl: string,
) {
  const { colors } = theme;
  const totalPages = doc.bufferedPageRange().count;
  const demo = isLocalDemo();
  const footerLink = demo ? "Local demo · Temporary report" : "View full report online";
  doc.font("Helvetica").fontSize(7.5);
  const linkWidth = doc.widthOfString(footerLink);

  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(i);

    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const pageX = doc.page.margins.left;
    const contentW = pageW - doc.page.margins.left - doc.page.margins.right;

    // Draw the footer IN the bottom margin area (below the content boundary).
    // pdfkit auto-flows text to a new page when y >= (pageH - bottomMargin),
    // so we temporarily zero the bottom margin while drawing the footer, then
    // restore it. This keeps footer rendering completely independent of content.
    const savedBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const footerY = pageH - 22;
    doc.save().rect(0, pageH - 36, pageW, 36).fill(colors.footerBg).restore();
    const hasLogo = drawReportLogo(doc, theme, pageX, footerY - 2, 12);
    const linkX = pageX + (hasLogo ? 88 : 0);
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(colors.footerLink)
      .text(footerLink, linkX, footerY, { lineBreak: false });
    if (!demo) {
      doc.save().moveTo(linkX, footerY + 9).lineTo(linkX + linkWidth, footerY + 9)
        .lineWidth(0.5).stroke(colors.footerLink).restore();
      doc.link(linkX, footerY - 2, linkWidth, 14, reportUrl);
    }

    // Right side: page number
    const pageLabel = `${i + 1} / ${totalPages}`;
    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(colors.headerText)
      .text(pageLabel, pageX + contentW - 50, footerY, {
        width: 50,
        align: "right",
        lineBreak: false,
      });

    // Restore the bottom margin so future operations (if any) see original margins.
    doc.page.margins.bottom = savedBottomMargin;
  }
}

class UnsupportedReportError extends Error {}

export async function renderPdf(report: ReportRecord): Promise<Buffer> {
  const model = projectReport(report, getActiveTemplateContent(), { questions, sections });
  if (!model) throw new UnsupportedReportError(REPORT_UNAVAILABLE);
  return new Promise((resolve, reject) => {
    // bufferPages: true enables page switching after all content is rendered,
    // which is required for drawing footers on every page.
    const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", (err) => reject(err));

    const theme = buildPdfTheme();

    // Compute the shareable URL for this report. Used in footer and CTA hyperlinks.
    const reportUrl = publicReportUrl(report.token, `http://localhost:${process.env.PORT || 3000}`);

    // Page 1 — Executive snapshot
    renderPage1ExecutiveSnapshot(doc, model, theme);

    // Page 2 — Insights & recommendations (may overflow to page 3 with 3 focus cards)
    renderPage2InsightsAndRecommendations(doc, model, theme);

    // Answer appendix — scored Q&A then context/profile, with automatic pagination
    const finalY = renderPage3AnswerAppendix(doc, theme, model);

    // Final CTA — compelling "book a call" prompt at the end of the document.
    // Ensures the PDF doesn't trail off after raw answers with no call to action.
    if (finalY !== undefined) renderFinalCta(doc, theme, model.cta, finalY);

    // Global footers — report URL link + page numbers on every page.
    // Must be called after all content pages are created (uses page switching).
    drawGlobalFooters(doc, theme, reportUrl);

    doc.end();
  });
}

// ---------------------------------------------------------------------------
// HTTP handler
// ---------------------------------------------------------------------------

export async function POST(req: Request): Promise<Response> {
  if (isLocalDemo() && !isLoopbackRequest(req.headers)) {
    return Response.json({ error: "Local demo requires a loopback request" }, { status: 403 });
  }
  let body: PdfRequestBody;

  try {
    body = (await req.json()) as PdfRequestBody;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body?.token) {
    return Response.json({ error: "Missing token" }, { status: 400 });
  }

  if (!body.report) {
    return Response.json(
      { error: "Missing report payload (Stage 0 requires report in request body)" },
      { status: 400 },
    );
  }

  if (body.report.token !== body.token) {
    return Response.json({ error: "Token mismatch" }, { status: 400 });
  }

  try {
    const pdfBuffer = await renderPdf(body.report);
    const pdfBytes = new Uint8Array(pdfBuffer);

    return new Response(pdfBytes, {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename=scorekit-report-${body.token}.pdf`,
        "cache-control": "no-store",
      },
    });
  } catch (err) {
    if (err instanceof UnsupportedReportError) {
      return Response.json({ error: REPORT_UNAVAILABLE }, { status: 409 });
    }
    if (isLocalDemo()) return Response.json({ error: "Failed to generate demo PDF" }, { status: 500 });
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;

    console.error("Failed to generate PDF", err);

    return Response.json(
      {
        error: "Failed to generate PDF",
        message,
        ...(process.env.NODE_ENV === "development" ? { stack } : {}),
      },
      { status: 500 },
    );
  }
}
