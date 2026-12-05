import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import PDFDocument from "pdfkit";
import pg from "pg";
import { allocateClassrooms, type ClassroomTeam, type UnallocatedClassroomTeam } from "../src/lib/classroom-allocation";

const OUTPUT_DIR = path.resolve(process.cwd(), "../exports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "techsiege-classroom-allotment-participants.pdf");
const HACKATHON_OUTPUT_FILE = path.join(OUTPUT_DIR, "techsiege-hackathon-classroom-allotment.pdf");
const CTF_OUTPUT_FILE = path.join(OUTPUT_DIR, "techsiege-ctf-classroom-allotment.pdf");
const FONT_REGULAR = "/usr/share/fonts/noto/NotoSans-Regular.ttf";
const FONT_BOLD = "/usr/share/fonts/noto/NotoSans-Bold.ttf";
const CLASSROOM_CAPACITY = 23;

type EventSlug = "hackathon" | "ctf";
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
type ListedTeam = ClassroomTeam & { eventName: "Hackathon" | "CTF" };
type PhysicalClass = {
  classNumber: number;
  room: string;
  note: string;
  teams: ListedTeam[];
};

function anchorPage(pdf: PDFKit.PDFDocument): void {
  const margin = 24;
  pdf.save().fillColor("#FFFFFF").font(FONT_BOLD).fontSize(1)
    .text(".", margin + 1, margin + 1, { width: 1, height: 1 })
    .text(".", pdf.page.width - margin - 2, margin + 1, { width: 1, height: 1 })
    .text(".", margin + 1, pdf.page.height - margin - 3, { width: 1, height: 1 })
    .text(".", pdf.page.width - margin - 2, pdf.page.height - margin - 3, { width: 1, height: 1 });
  pdf.restore();
}

function drawSummaryPage(
  pdf: PDFKit.PDFDocument,
  classes: PhysicalClass[],
  heading: string,
  subtitle: string,
): void {
  pdf.addPage();
  const margin = 42;
  pdf.font(FONT_BOLD).fontSize(10).fillColor("#008775")
    .text("TECHSIEGE 2026 · PARTICIPANT INFORMATION", margin, 38, { characterSpacing: 1.4 });
  pdf.font(FONT_BOLD).fontSize(29).fillColor("#102D28")
    .text(heading, margin, 62);
  pdf.font(FONT_REGULAR).fontSize(10).fillColor("#536B67")
    .text(subtitle, margin, 104);
  pdf.font(FONT_REGULAR).fontSize(8).fillColor("#71837F")
    .text("Prepared on 3 December 2026", margin, 121);

  const cardWidth = 360;
  const cardHeight = 92;
  const gapX = 24;
  const gapY = 18;
  const startY = 144;
  classes.forEach((item, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const x = margin + column * (cardWidth + gapX);
    const y = startY + row * (cardHeight + gapY);
    pdf.fillColor(index === 5 ? "#E5F5F1" : "#F4F8F6").roundedRect(x, y, cardWidth, cardHeight, 8).fill();
    pdf.lineWidth(1).strokeColor("#9BB8B1").roundedRect(x, y, cardWidth, cardHeight, 8).stroke();
    pdf.font(FONT_BOLD).fontSize(9).fillColor("#008775")
      .text(`CLASS ${item.classNumber}`, x + 18, y + 14, { characterSpacing: 1 });
    pdf.font(FONT_BOLD).fontSize(24).fillColor("#102D28")
      .text(item.room, x + 18, y + 34, { width: 150 });
    pdf.font(FONT_BOLD).fontSize(9).fillColor("#536B67")
      .text(`${item.teams.length} teams`, x + 180, y + 39, { width: 160, align: "right" });
    pdf.font(FONT_REGULAR).fontSize(8.5).fillColor("#536B67")
      .text(item.note, x + 180, y + 58, { width: 160, align: "right" });
  });

  pdf.font(FONT_BOLD).fontSize(9).fillColor("#102D28")
    .text("Important", margin, 574);
  pdf.font(FONT_REGULAR).fontSize(8.5).fillColor("#536B67")
    .text("Class 6 (L1 05) is shared by Hackathon and CTF teams. Check the event column before proceeding.", margin + 66, 574, { width: 620 });
  anchorPage(pdf);
}

async function writeDocument(
  outputFile: string,
  classes: PhysicalClass[],
  heading: string,
  subtitle: string,
  includeSummary = true,
): Promise<void> {
  const pdf = new PDFDocument({
    size: "A4",
    layout: "landscape",
    margin: 0,
    autoFirstPage: false,
    info: {
      Title: `TechSiege 2026 ${heading}`,
      Subject: "Participant classroom allotment",
      Author: "TechSiege Operations",
    },
  });

  await new Promise<void>((resolve, reject) => {
    const stream = createWriteStream(outputFile);
    pdf.pipe(stream);
    stream.on("finish", resolve);
    stream.on("error", reject);
    pdf.on("error", reject);
    if (includeSummary) drawSummaryPage(pdf, classes, heading, subtitle);
    classes.forEach((item, index) => drawClassPage(pdf, item, index + (includeSummary ? 2 : 1)));
    pdf.end();
  });
}

function drawClassPage(pdf: PDFKit.PDFDocument, item: PhysicalClass, pageNumber: number): void {
  pdf.addPage();
  const margin = 34;
  const tableWidth = pdf.page.width - margin * 2;
  pdf.font(FONT_BOLD).fontSize(9).fillColor("#008775")
    .text("TECHSIEGE 2026 · CLASSROOM ALLOTMENT", margin, 27, { characterSpacing: 1 });
  pdf.font(FONT_BOLD).fontSize(26).fillColor("#102D28")
    .text(`Class ${item.classNumber} · ${item.room}`, margin, 48);
  pdf.font(FONT_REGULAR).fontSize(9).fillColor("#536B67")
    .text(item.note, margin, 82);
  pdf.font(FONT_BOLD).fontSize(8).fillColor("#536B67")
    .text(`PAGE ${pageNumber}`, pdf.page.width - 100, 34, { width: 66, align: "right" });

  const columns = [
    { label: "Event", width: 82 },
    { label: "Team ID", width: 100 },
    { label: "Team name", width: 250 },
    { label: "College", width: tableWidth - 432 },
  ];
  const headerY = 106;
  const headerHeight = 24;
  let x = margin;
  pdf.fillColor("#DDF3EE").rect(margin, headerY, tableWidth, headerHeight).fill();
  for (const column of columns) {
    pdf.lineWidth(0.6).strokeColor("#78938D").rect(x, headerY, column.width, headerHeight).stroke();
    pdf.font(FONT_BOLD).fontSize(8).fillColor("#102D28")
      .text(column.label, x + 5, headerY + 7, { width: column.width - 10, height: 12, ellipsis: true });
    x += column.width;
  }

  const rowHeight = 18.3;
  item.teams.forEach((team, index) => {
    const y = headerY + headerHeight + index * rowHeight;
    if (index % 2 === 1) pdf.fillColor("#F4F8F6").rect(margin, y, tableWidth, rowHeight).fill();
    const values = [team.eventName, team.teamCode, team.teamName, team.institution];
    x = margin;
    columns.forEach((column, columnIndex) => {
      pdf.lineWidth(0.4).strokeColor("#A5B7B3").rect(x, y, column.width, rowHeight).stroke();
      pdf.font(FONT_REGULAR).fontSize(7.8).fillColor("#102D28")
        .text(values[columnIndex]!, x + 5, y + 5, { width: column.width - 10, height: 10, ellipsis: true, lineBreak: false });
      x += column.width;
    });
  });

  pdf.font(FONT_REGULAR).fontSize(8).fillColor("#71837F")
    .text("Carry your college ID and quote your Team ID at the venue. Do not exchange classrooms without organizer approval.", margin, 566, { width: tableWidth });
  anchorPage(pdf);
}

async function fetchAllocation(pool: pg.Pool, slug: EventSlug): Promise<ClassroomTeam[]> {
  const result = await pool.query<TeamRow>(`
    SELECT
      t.id::text, t.team_code, t.team_name, t.institution, t.city, t.track_id,
      COUNT(m.id)::int AS member_count,
      MAX(m.full_name) FILTER (WHERE m.is_lead) AS leader_name
    FROM public.teams t
    LEFT JOIN public.members m ON m.team_id = t.id
    WHERE t.event_slug = $1
      AND t.registration_status = 'CONFIRMED'
      AND t.payment_status = 'VERIFIED'
    GROUP BY t.id
    ORDER BY t.team_code, t.team_name
  `, [slug]);
  const teams: UnallocatedClassroomTeam[] = result.rows.map((team) => ({
    id: team.id,
    teamCode: team.team_code,
    teamName: team.team_name,
    institution: team.institution,
    city: team.city,
    trackId: team.track_id,
    memberCount: team.member_count,
    leaderName: team.leader_name,
  }));
  return allocateClassrooms(teams, CLASSROOM_CAPACITY);
}

function teamsInRoom(teams: ClassroomTeam[], roomNumber: number, eventName: ListedTeam["eventName"]): ListedTeam[] {
  return teams.filter((team) => team.roomNumber === roomNumber).map((team) => ({ ...team, eventName }));
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  await mkdir(OUTPUT_DIR, { recursive: true });

  try {
    const [hackathon, ctf] = await Promise.all([
      fetchAllocation(pool, "hackathon"),
      fetchAllocation(pool, "ctf"),
    ]);
    const hackathonClasses: PhysicalClass[] = [
      { classNumber: 1, room: "G05", note: "Hackathon", teams: teamsInRoom(hackathon, 1, "Hackathon") },
      { classNumber: 2, room: "G06", note: "Hackathon", teams: teamsInRoom(hackathon, 2, "Hackathon") },
      { classNumber: 3, room: "G01", note: "Hackathon", teams: teamsInRoom(hackathon, 3, "Hackathon") },
      { classNumber: 4, room: "G03", note: "Hackathon", teams: teamsInRoom(hackathon, 4, "Hackathon") },
      { classNumber: 5, room: "L1 04", note: "Hackathon", teams: teamsInRoom(hackathon, 5, "Hackathon") },
      { classNumber: 6, room: "L1 05", note: "Hackathon", teams: teamsInRoom(hackathon, 6, "Hackathon") },
    ];
    const ctfClasses: PhysicalClass[] = [
      {
        classNumber: 6,
        room: "L1 05",
        note: "CTF (shared room)",
        teams: teamsInRoom(ctf, 2, "CTF"),
      },
      { classNumber: 7, room: "G04", note: "CTF", teams: teamsInRoom(ctf, 1, "CTF") },
    ];
    const classes: PhysicalClass[] = [
      ...hackathonClasses.slice(0, 5),
      {
        classNumber: 6,
        room: "L1 05",
        note: "Hackathon + CTF (mixed)",
        teams: [...hackathonClasses[5]!.teams, ...ctfClasses[0]!.teams],
      },
      ctfClasses[1]!,
    ];

    await writeDocument(
      OUTPUT_FILE,
      classes,
      "Classroom Allotment",
      "Hackathon and CTF · Use your Team ID to find the assigned classroom.",
    );
    await writeDocument(
      HACKATHON_OUTPUT_FILE,
      hackathonClasses,
      "Hackathon Classroom Allotment",
      "Hackathon teams only · Use your Team ID to find the assigned classroom.",
      false,
    );
    await writeDocument(
      CTF_OUTPUT_FILE,
      ctfClasses,
      "CTF Classroom Allotment",
      "CTF teams only · Use your Team ID to find the assigned classroom.",
      false,
    );

    console.log(`Teams: ${classes.reduce((sum, item) => sum + item.teams.length, 0)}`);
    classes.forEach((item) => console.log(`Class ${item.classNumber} (${item.room}): ${item.teams.length}`));
    console.log(`Output: ${OUTPUT_FILE}`);
    console.log(`Hackathon output: ${HACKATHON_OUTPUT_FILE}`);
    console.log(`CTF output: ${CTF_OUTPUT_FILE}`);
  } finally {
    await pool.end();
  }
}

void main();
