import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";

const OUTPUT_DIR = path.resolve(process.cwd(), "../exports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "techsiege-final-judge-evaluation.pdf");
const FONT = "/usr/share/fonts/noto/NotoSans-Regular.ttf";
const FONT_BOLD = "/usr/share/fonts/noto/NotoSans-Bold.ttf";
const TEAL = "#00A88F";
const INK = "#12332E";
const MUTED = "#5B716C";
const PALE = "#EEF7F4";
const LINE = "#B6CDC7";

type Rubric = { title: string; description: string; checks: string[] };

const RUBRICS: Rubric[] = [
  {
    title: "Working prototype and functionality",
    description: "Does the demonstrated solution work reliably from start to finish?",
    checks: ["Core workflow works end to end", "Key features match the stated solution", "Demo shows a usable, working outcome"],
  },
  {
    title: "Problem relevance and impact",
    description: "Does the solution address a real user need and create meaningful value?",
    checks: ["Problem and target users are clearly understood", "Outcome is relevant to the selected statement", "Potential impact is specific and credible"],
  },
  {
    title: "Technical quality and feasibility",
    description: "Is the technical approach appropriate, realistic, and responsible?",
    checks: ["Architecture and technology choices are justified", "Solution considers reliability, privacy, and constraints", "Approach can be extended beyond the prototype"],
  },
  {
    title: "Presentation and defence",
    description: "Can the team communicate the solution clearly and respond to questions?",
    checks: ["Story is clear and focused", "Demonstration is understandable", "Team answers questions honestly and explains limitations"],
  },
];

function line(pdf: PDFKit.PDFDocument, x1: number, y: number, x2: number, color = LINE): void {
  pdf.save().lineWidth(0.7).strokeColor(color).moveTo(x1, y).lineTo(x2, y).stroke().restore();
}

function field(pdf: PDFKit.PDFDocument, label: string, x: number, y: number, width: number): void {
  pdf.font(FONT_BOLD).fontSize(8).fillColor(MUTED).text(label.toUpperCase(), x, y, { width });
  line(pdf, x, y + 22, x + width);
}

function scoreBox(pdf: PDFKit.PDFDocument, x: number, y: number): void {
  pdf.save().lineWidth(1).strokeColor(TEAL).rect(x, y, 54, 31).stroke().restore();
  pdf.font(FONT_BOLD).fontSize(8).fillColor(MUTED).text("/ 10", x + 34, y + 10, { width: 18, align: "right" });
}

function rubricCard(pdf: PDFKit.PDFDocument, rubric: Rubric, x: number, y: number, width: number, height: number): void {
  pdf.save().fillColor(PALE).roundedRect(x, y, width, height, 5).fill().restore();
  pdf.save().lineWidth(1.2).strokeColor(TEAL).moveTo(x, y).lineTo(x, y + height).stroke().restore();
  pdf.font(FONT_BOLD).fontSize(10.5).fillColor(INK).text(rubric.title, x + 14, y + 13, { width: width - 88, lineGap: 1 });
  scoreBox(pdf, x + width - 70, y + 11);
  pdf.font(FONT).fontSize(8).fillColor(MUTED).text(rubric.description, x + 14, y + 49, { width: width - 28, lineGap: 1.2 });
  rubric.checks.forEach((check, index) => {
    const cy = y + 82 + index * 20;
    pdf.save().lineWidth(0.8).strokeColor(TEAL).rect(x + 14, cy, 9, 9).stroke().restore();
    pdf.font(FONT).fontSize(8.5).fillColor(INK).text(check, x + 31, cy - 1, { width: width - 45 });
  });
  line(pdf, x + 14, y + height - 19, x + width - 14);
  pdf.font(FONT).fontSize(7.5).fillColor(MUTED).text("Judge note", x + 14, y + height - 14, { width: 60 });
}

async function main(): Promise<void> {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const pdf = new PDFDocument({
    size: "A4",
    margin: 0,
    info: {
      Title: "TechSiege 2026 Final Judge Evaluation",
      Subject: "Final evaluation rubric out of 40 marks",
      Author: "TechSiege Operations",
    },
  });

  await new Promise<void>((resolve, reject) => {
    const stream = createWriteStream(OUTPUT_FILE);
    pdf.pipe(stream);
    stream.on("finish", resolve);
    stream.on("error", reject);
    pdf.on("error", reject);

    const pageWidth = pdf.page.width;
    const pageHeight = pdf.page.height;
    const margin = 42;
    const contentWidth = pageWidth - margin * 2;

    pdf.rect(0, 0, pageWidth, 10).fill(TEAL);
    pdf.font(FONT_BOLD).fontSize(8).fillColor(TEAL).text("TECHSIEGE 2026  /  HACKATHON", margin, 29, { characterSpacing: 1.4 });
    pdf.font(FONT_BOLD).fontSize(24).fillColor(INK).text("FINAL JUDGE EVALUATION", margin, 48);
    pdf.font(FONT).fontSize(9).fillColor(MUTED).text("Final evaluation: 40 marks divided across four equal rubric sections.", margin, 80);
    pdf.font(FONT_BOLD).fontSize(15).fillColor(TEAL).text("40", pageWidth - margin - 54, 48, { width: 54, align: "right" });
    pdf.font(FONT).fontSize(8).fillColor(MUTED).text("TOTAL MARKS", pageWidth - margin - 70, 68, { width: 70, align: "right" });
    line(pdf, margin, 102, pageWidth - margin, INK);

    field(pdf, "Team name", margin, 119, 210);
    field(pdf, "Team ID", margin + 230, 119, 120);
    field(pdf, "Track", margin + 370, 119, 140);
    field(pdf, "Judge name", margin, 157, 210);
    field(pdf, "Date / time", margin + 230, 157, 120);
    field(pdf, "Room / desk", margin + 370, 157, 140);

    pdf.font(FONT_BOLD).fontSize(9).fillColor(INK).text("SCORING GUIDANCE", margin, 199);
    pdf.font(FONT).fontSize(8.5).fillColor(MUTED).text("Award whole or half marks where appropriate. Score only what is demonstrated or clearly explained by the team. Record evidence in the judge note area.", margin, 214, { width: contentWidth, lineGap: 2 });

    const gap = 14;
    const cardWidth = (contentWidth - gap) / 2;
    const cardHeight = 153;
    rubricCard(pdf, RUBRICS[0], margin, 251, cardWidth, cardHeight);
    rubricCard(pdf, RUBRICS[1], margin + cardWidth + gap, 251, cardWidth, cardHeight);
    rubricCard(pdf, RUBRICS[2], margin, 420, cardWidth, cardHeight);
    rubricCard(pdf, RUBRICS[3], margin + cardWidth + gap, 420, cardWidth, cardHeight);

    pdf.font(FONT_BOLD).fontSize(11).fillColor(INK).text("FINAL SCORE", margin, 600);
    pdf.font(FONT).fontSize(8).fillColor(MUTED).text("Working prototype", margin, 622);
    pdf.font(FONT).fontSize(8).fillColor(MUTED).text("Problem relevance", margin + 120, 622);
    pdf.font(FONT).fontSize(8).fillColor(MUTED).text("Technical quality", margin + 240, 622);
    pdf.font(FONT).fontSize(8).fillColor(MUTED).text("Presentation", margin + 360, 622);
    [margin, margin + 120, margin + 240, margin + 360].forEach((x) => scoreBox(pdf, x, 635));
    pdf.font(FONT_BOLD).fontSize(8).fillColor(INK).text("TOTAL / 40", pageWidth - margin - 68, 622, { width: 68, align: "center" });
    pdf.save().lineWidth(1.4).strokeColor(TEAL).rect(pageWidth - margin - 68, 635, 68, 31).stroke().restore();
    pdf.font(FONT_BOLD).fontSize(10).fillColor(MUTED).text("/ 40", pageWidth - margin - 32, 646, { width: 25, align: "right" });

    pdf.font(FONT_BOLD).fontSize(9).fillColor(INK).text("FINAL COMMENTS / RECOMMENDATION", margin, 690);
    line(pdf, margin, 713, pageWidth - margin);
    line(pdf, margin, 732, pageWidth - margin);
    line(pdf, margin, 751, pageWidth - margin);
    pdf.font(FONT_BOLD).fontSize(8).fillColor(MUTED).text("Judge signature", margin, 776);
    line(pdf, margin, 797, margin + 180);
    pdf.font(FONT_BOLD).fontSize(8).fillColor(MUTED).text("Panel / coordinator review", margin + 260, 776);
    line(pdf, margin + 260, 797, pageWidth - margin);
    pdf.font(FONT).fontSize(7.5).fillColor(MUTED).text("TechSiege Operations  ·  Keep this sheet with the official evaluation record.", margin, pageHeight - 28, { width: contentWidth, align: "center" });
    pdf.end();
  });
  console.log(`Created ${OUTPUT_FILE}`);
}

main().catch((error) => { console.error(error); process.exit(1); });
