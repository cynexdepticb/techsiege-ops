import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import pg from "pg";
import { allocateClassrooms, type ClassroomTeam, type UnallocatedClassroomTeam } from "../src/lib/classroom-allocation";

const CLASSROOM_CAPACITY = 23;
const LABELS_PER_PAGE = 14;
const OUTPUT_DIR = path.resolve(process.cwd(), "../exports");
const FONT_BOLD = "/usr/share/fonts/noto/NotoSans-Bold.ttf";

type EventSlug = "hackathon" | "ctf";
type DeskLabel = { team: ClassroomTeam; eventName: string };
type TeamRow = {
  id: string;
  team_code: string;
  team_name: string;
  institution: string;
  city: string;
  track_id: string;
  member_count: number;
  leader_name: string | null;
};

const EVENTS: { slug: EventSlug; name: string }[] = [
  { slug: "hackathon", name: "Hackathon" },
  { slug: "ctf", name: "CTF" },
];

function fittedSize(pdf: PDFKit.PDFDocument, text: string, maximum: number, width: number): number {
  let size = maximum;
  while (size > 12 && pdf.fontSize(size).widthOfString(text) > width) size -= 1;
  return size;
}

function drawLabel(
  pdf: PDFKit.PDFDocument,
  team: ClassroomTeam | undefined,
  eventName: string,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  pdf.save();
  pdf.lineWidth(1.1).strokeColor("#102D28").rect(x, y, width, height).stroke();
  if (!team) {
    pdf.restore();
    return;
  }

  const inset = 11;
  pdf.font(FONT_BOLD).fontSize(7).fillColor("#007C6D")
    .text(`TECHSIEGE 2026 · ${eventName.toUpperCase()}`, x + inset, y + 8, { width: width * 0.58, height: 12, ellipsis: true });
  pdf.font(FONT_BOLD).fontSize(7).fillColor("#4B635F")
    .text(`ROOM ${team.roomNumber} · DESK ${team.seatNumber}`, x + width * 0.58, y + 8, { width: width * 0.42 - inset, height: 12, align: "right", ellipsis: true });

  const textWidth = width - 24;
  const nameSize = fittedSize(pdf.font(FONT_BOLD), team.teamName, 20, textWidth);
  pdf.font(FONT_BOLD).fontSize(nameSize).fillColor("#102D28")
    .text(team.teamName, x + 12, y + 34, { width: textWidth, height: 30, align: "center", ellipsis: true });

  const codeSize = fittedSize(pdf.font(FONT_BOLD), team.teamCode, 17, textWidth);
  pdf.font(FONT_BOLD).fontSize(codeSize).fillColor("#007C6D")
    .text(team.teamCode, x + 12, y + 73, { width: textWidth, height: 26, align: "center", characterSpacing: 1.1, ellipsis: true });
  pdf.restore();
}

function drawPage(pdf: PDFKit.PDFDocument, labels: DeskLabel[]): void {
  const margin = 18;
  const width = (pdf.page.width - margin * 2) / 2;
  const height = (pdf.page.height - margin * 2) / 7;
  for (let index = 0; index < LABELS_PER_PAGE; index += 1) {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const label = labels[index];
    drawLabel(pdf, label?.team, label?.eventName ?? "", margin + column * width, margin + row * height, width, height);
  }
  // Anchor every page once at its lower edge. This keeps a partially filled
  // final sheet on the same coordinate system as a full sheet.
  pdf.save().fillColor("#FFFFFF").font(FONT_BOLD).fontSize(1)
    .text(".", margin + 1, pdf.page.height - margin - 3, { width: 1, height: 1 })
    .text(".", pdf.page.width - margin - 2, pdf.page.height - margin - 3, { width: 1, height: 1 });
  pdf.restore();
}

async function writePdf(filename: string, sections: { eventName: string; teams: ClassroomTeam[] }[]): Promise<void> {
  const output = path.join(OUTPUT_DIR, filename);
  const labels = sections.flatMap((section) =>
    section.teams.map((team) => ({ team, eventName: section.eventName })),
  );
  const pdf = new PDFDocument({
    size: "A4",
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: "TechSiege 2026 Classroom Desk Labels",
      Subject: "Cut-ready Hackathon and CTF team desk labels",
      Author: "TechSiege Operations",
    },
  });
  await new Promise<void>((resolve, reject) => {
    const stream = createWriteStream(output);
    pdf.pipe(stream);
    stream.on("finish", resolve);
    stream.on("error", reject);
    pdf.on("error", reject);
    for (let index = 0; index < labels.length; index += LABELS_PER_PAGE) {
      pdf.addPage();
      drawPage(pdf, labels.slice(index, index + LABELS_PER_PAGE));
    }
    pdf.end();
  });
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  await mkdir(OUTPUT_DIR, { recursive: true });

  try {
    const sections: { slug: EventSlug; eventName: string; teams: ClassroomTeam[] }[] = [];
    for (const event of EVENTS) {
      const result = await pool.query<TeamRow>(
        `SELECT
           t.id::text, t.team_code, t.team_name, t.institution, t.city, t.track_id,
           COUNT(m.id)::int AS member_count,
           MAX(m.full_name) FILTER (WHERE m.is_lead) AS leader_name
         FROM public.teams t
         LEFT JOIN public.members m ON m.team_id = t.id
         WHERE t.event_slug = $1
           AND t.registration_status = 'CONFIRMED'
           AND t.payment_status = 'VERIFIED'
         GROUP BY t.id
         ORDER BY t.team_code ASC, t.team_name ASC`,
        [event.slug],
      );
      const unallocated: UnallocatedClassroomTeam[] = result.rows.map((team) => ({
        id: team.id,
        teamCode: team.team_code,
        teamName: team.team_name,
        institution: team.institution,
        city: team.city,
        trackId: team.track_id,
        memberCount: team.member_count,
        leaderName: team.leader_name,
      }));
      sections.push({ slug: event.slug, eventName: event.name, teams: allocateClassrooms(unallocated, CLASSROOM_CAPACITY) });
    }

    for (const section of sections) {
      await writePdf(`techsiege-${section.slug}-desk-labels.pdf`, [section]);
    }
    await writePdf("techsiege-all-desk-labels.pdf", sections);

    for (const section of sections) {
      console.log(`${section.eventName}: ${section.teams.length} labels, ${Math.ceil(section.teams.length / LABELS_PER_PAGE)} pages`);
    }
  } finally {
    await pool.end();
  }
}

void main();
