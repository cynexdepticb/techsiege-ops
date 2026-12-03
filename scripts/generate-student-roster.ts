import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import pg from "pg";

const OUTPUT_DIR = path.resolve(process.cwd(), "../exports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "techsiege-student-roster-minus-15-hackathon-teams.pdf");
const FONT_REGULAR = "/usr/share/fonts/noto/NotoSans-Regular.ttf";
const FONT_BOLD = "/usr/share/fonts/noto/NotoSans-Bold.ttf";
const EXCLUDED_HACKATHON_TEAMS = 15;
const RANDOM_SEED = "techsiege-student-roster-minus-15-v1";

type StudentRow = {
  team_id: string;
  team_code: string;
  team_name: string;
  event_slug: "hackathon" | "ctf";
  institution: string;
  member_id: string;
  full_name: string;
  branch_year: string;
  is_lead: boolean;
};

type Column = {
  key: "number" | "event" | "teamCode" | "teamName" | "student" | "college" | "branch";
  label: string;
  width: number;
};

const COLUMNS: Column[] = [
  { key: "number", label: "No.", width: 28 },
  { key: "event", label: "Event", width: 52 },
  { key: "teamCode", label: "Team ID", width: 70 },
  { key: "teamName", label: "Team name", width: 112 },
  { key: "student", label: "Student name", width: 128 },
  { key: "college", label: "College", width: 240 },
  { key: "branch", label: "Branch / year", width: 150 },
];

function randomRank(teamId: string): string {
  return createHash("sha256").update(`${RANDOM_SEED}:${teamId}`).digest("hex");
}

function eventName(slug: StudentRow["event_slug"]): string {
  return slug === "hackathon" ? "Hackathon" : "CTF";
}

function valueFor(row: StudentRow, number: number, key: Column["key"]): string {
  switch (key) {
    case "number": return String(number);
    case "event": return eventName(row.event_slug);
    case "teamCode": return row.team_code;
    case "teamName": return row.team_name;
    case "student": return row.full_name;
    case "college": return row.institution;
    case "branch": return row.branch_year;
  }
}

function drawPageHeader(
  pdf: PDFKit.PDFDocument,
  pageNumber: number,
  studentCount: number,
  hackathonTeams: number,
  ctfTeams: number,
): number {
  const margin = 24;
  pdf.font(FONT_BOLD).fontSize(16).fillColor("#102D28")
    .text("TechSiege 2026 · Student Roster", margin, 22, { lineBreak: false });
  pdf.font(FONT_REGULAR).fontSize(7.5).fillColor("#4B635F")
    .text(
      `${studentCount} students · ${hackathonTeams} Hackathon teams after random 15-team exclusion · ${ctfTeams} CTF teams`,
      margin,
      44,
      { width: 600, lineBreak: false },
    );
  pdf.font(FONT_BOLD).fontSize(7.5).fillColor("#4B635F")
    .text(`PAGE ${pageNumber}`, pdf.page.width - 90, 28, { width: 66, align: "right", lineBreak: false });

  const headerY = 62;
  let x = margin;
  pdf.fillColor("#DDF3EE").rect(margin, headerY, COLUMNS.reduce((sum, column) => sum + column.width, 0), 23).fill();
  pdf.lineWidth(0.6).strokeColor("#6D8782");
  for (const column of COLUMNS) {
    pdf.rect(x, headerY, column.width, 23).stroke();
    pdf.font(FONT_BOLD).fontSize(7).fillColor("#102D28")
      .text(column.label, x + 4, headerY + 7, { width: column.width - 8, height: 12, ellipsis: true });
    x += column.width;
  }
  return headerY + 23;
}

function rowHeight(pdf: PDFKit.PDFDocument, row: StudentRow, number: number): number {
  pdf.font(FONT_REGULAR).fontSize(7.2);
  return Math.max(
    20,
    ...COLUMNS.map((column) =>
      pdf.heightOfString(valueFor(row, number, column.key), { width: column.width - 8 }) + 8,
    ),
  );
}

async function writeRoster(rows: StudentRow[], hackathonTeams: number, ctfTeams: number): Promise<number> {
  await mkdir(OUTPUT_DIR, { recursive: true });
  const pdf = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: "TechSiege 2026 Student Roster",
      Subject: "Confirmed and verified Hackathon and CTF student list",
      Author: "TechSiege Operations",
    },
  });

  let pageNumber = 0;
  let y = 0;
  const margin = 24;
  const tableWidth = COLUMNS.reduce((sum, column) => sum + column.width, 0);
  const bottom = 568;

  const anchorPage = () => {
    pdf.save().fillColor("#FFFFFF").font(FONT_BOLD).fontSize(1)
      .text(".", margin + 1, pdf.page.height - margin - 3, { width: 1, height: 1 })
      .text(".", pdf.page.width - margin - 2, pdf.page.height - margin - 3, { width: 1, height: 1 });
    pdf.restore();
  };

  const addPage = () => {
    if (pageNumber > 0) anchorPage();
    pdf.addPage();
    pageNumber += 1;
    y = drawPageHeader(pdf, pageNumber, rows.length, hackathonTeams, ctfTeams);
  };

  await new Promise<void>((resolve, reject) => {
    const stream = createWriteStream(OUTPUT_FILE);
    pdf.pipe(stream);
    stream.on("finish", resolve);
    stream.on("error", reject);
    pdf.on("error", reject);

    addPage();
    rows.forEach((row, index) => {
      const height = rowHeight(pdf, row, index + 1);
      if (y + height > bottom) addPage();

      if (index % 2 === 1) pdf.fillColor("#F4F8F6").rect(margin, y, tableWidth, height).fill();
      let x = margin;
      pdf.lineWidth(0.45).strokeColor("#A5B7B3");
      for (const column of COLUMNS) {
        pdf.rect(x, y, column.width, height).stroke();
        pdf.font(FONT_REGULAR).fontSize(7.2).fillColor("#102D28")
          .text(valueFor(row, index + 1, column.key), x + 4, y + 4, {
            width: column.width - 8,
            height: height - 8,
            ellipsis: true,
          });
        x += column.width;
      }
      y += height;
    });

    // Preserve full A4 geometry even when the final page has only a few rows.
    anchorPage();
    pdf.end();
  });

  return pageNumber;
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const result = await pool.query<StudentRow>(`
      SELECT
        t.id::text AS team_id,
        t.team_code,
        t.team_name,
        t.event_slug,
        t.institution,
        m.id::text AS member_id,
        m.full_name,
        m.branch_year,
        m.is_lead
      FROM public.teams t
      JOIN public.members m ON m.team_id = t.id
      WHERE t.event_slug IN ('hackathon', 'ctf')
        AND t.registration_status = 'CONFIRMED'
        AND t.payment_status = 'VERIFIED'
      ORDER BY
        CASE WHEN t.event_slug = 'hackathon' THEN 0 ELSE 1 END,
        t.team_code,
        m.is_lead DESC,
        m.created_at,
        m.id
    `);

    const hackathonTeamIds = [...new Set(
      result.rows.filter((row) => row.event_slug === "hackathon").map((row) => row.team_id),
    )];
    if (hackathonTeamIds.length < EXCLUDED_HACKATHON_TEAMS) {
      throw new Error(`Only ${hackathonTeamIds.length} Hackathon teams are available.`);
    }

    const excludedIds = new Set(
      hackathonTeamIds
        .sort((a, b) => randomRank(a).localeCompare(randomRank(b)))
        .slice(0, EXCLUDED_HACKATHON_TEAMS),
    );
    const includedRows = result.rows.filter((row) => !excludedIds.has(row.team_id));
    const includedHackathonTeams = hackathonTeamIds.length - excludedIds.size;
    const includedCtfTeams = new Set(
      includedRows.filter((row) => row.event_slug === "ctf").map((row) => row.team_id),
    ).size;
    const excludedStudents = result.rows.filter((row) => excludedIds.has(row.team_id)).length;
    const excludedCodes = [...new Map(
      result.rows.filter((row) => excludedIds.has(row.team_id)).map((row) => [row.team_id, row.team_code]),
    ).values()].sort();

    const pages = await writeRoster(includedRows, includedHackathonTeams, includedCtfTeams);
    console.log(`Included students: ${includedRows.length}`);
    console.log(`Excluded Hackathon teams: ${excludedIds.size} (${excludedStudents} students)`);
    console.log(`Excluded team IDs: ${excludedCodes.join(", ")}`);
    console.log(`Pages: ${pages}`);
    console.log(`Output: ${OUTPUT_FILE}`);
  } finally {
    await pool.end();
  }
}

void main();
