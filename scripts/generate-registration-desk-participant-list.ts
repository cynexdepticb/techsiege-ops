import { execFileSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeightRule,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import pg from "pg";

const TEMPLATE_PATH = "/home/santhosh/Downloads/Participants Attendance Format (2).docx";
const OUTPUT_FILE = path.resolve(process.cwd(), "../exports/techsiege-registration-desk-participant-list.docx");
const HACKATHON_OUTPUT_FILE = path.resolve(process.cwd(), "../exports/techsiege-hackathon-registration-desk-participants.docx");
const CTF_OUTPUT_FILE = path.resolve(process.cwd(), "../exports/techsiege-ctf-registration-desk-participants.docx");

type ParticipantRow = {
  event_slug: "hackathon" | "ctf";
  team_code: string;
  team_name: string;
  institution: string;
  full_name: string;
  branch_year: string;
  is_lead: boolean;
};

const borders = {
  top: { style: BorderStyle.SINGLE, size: 4, color: "666666" },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: "666666" },
  left: { style: BorderStyle.SINGLE, size: 4, color: "666666" },
  right: { style: BorderStyle.SINGLE, size: 4, color: "666666" },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: "999999" },
};

const noBorders = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

function textCell(text: string, width: number, options?: { bold?: boolean; center?: boolean; shade?: string }): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: options?.shade ? { type: ShadingType.CLEAR, fill: options.shade, color: "auto" } : undefined,
    margins: { top: 55, bottom: 55, left: 65, right: 65 },
    children: [
      new Paragraph({
        alignment: options?.center ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [new TextRun({ text, bold: options?.bold, font: "Arial", size: 15 })],
      }),
    ],
  });
}

function institutionalHeaderContent(): (Table | Paragraph)[] {
  const leftLogo = execFileSync("unzip", ["-p", TEMPLATE_PATH, "word/media/image1.jpg"]);
  const rightLogo = execFileSync("unzip", ["-p", TEMPLATE_PATH, "word/media/image2.png"]);
  const center = (text: string, size: number, bold = false, color?: string) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 0, line: 210 },
      children: [new TextRun({ text, font: "Times New Roman", size, bold, color })],
    });

  return [
      new Table({
        width: { size: 10400, type: WidthType.DXA },
        columnWidths: [1300, 7800, 1300],
        borders: noBorders,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 1300, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                borders: noBorders,
                children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: leftLogo, type: "jpg", transformation: { width: 78, height: 78 } })] })],
              }),
              new TableCell({
                width: { size: 7800, type: WidthType.DXA },
                borders: noBorders,
                children: [
                  center("ALVA’S INSTITUTE OF ENGINEERING & TECHNOLOGY", 25, true, "C00000"),
                  center("A Unit of Alva’s Education Foundation (AEF) (R)", 17),
                  center("An Autonomous Institution Affiliated with Visvesvaraya Technological University, Belagavi.", 17, true),
                  center("Shobhavana Campus, Mijar, Moodbidri – 574 225, Mangaluru, D.K., Karnataka State.", 16),
                  center("Accredited by NAAC with A+ Grade and NBA (ECE, CSE & ISE)", 17, true),
                ],
              }),
              new TableCell({
                width: { size: 1300, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                borders: noBorders,
                children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ data: rightLogo, type: "png", transformation: { width: 90, height: 72 } })] })],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 70, after: 80 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 15, color: "111111" } },
        children: [],
      }),
    ];
}

function participantTable(rows: ParticipantRow[]): Table {
  const widths = [760, 1080, 1500, 1850, 2440, 1400, 1370];
  const headers = ["Event", "Team ID", "Team name", "Participant name", "College", "Branch / year", "Signature"];
  return new Table({
    width: { size: 10400, type: WidthType.DXA },
    columnWidths: widths,
    borders,
    rows: [
      new TableRow({
        tableHeader: true,
        height: { value: 390, rule: HeightRule.ATLEAST },
        children: headers.map((header, index) => textCell(header, widths[index]!, { bold: true, center: true, shade: "E2E8E6" })),
      }),
      ...rows.map((row) =>
        new TableRow({
          cantSplit: true,
          height: { value: 340, rule: HeightRule.ATLEAST },
          children: [
            textCell(row.event_slug === "hackathon" ? "Hackathon" : "CTF", widths[0]!),
            textCell(row.team_code, widths[1]!),
            textCell(row.team_name, widths[2]!),
            textCell(row.full_name, widths[3]!),
            textCell(row.institution, widths[4]!),
            textCell(row.branch_year, widths[5]!),
            textCell("", widths[6]!),
          ],
        }),
      ),
    ],
  });
}

function activityDetails(): Paragraph[] {
  const label = (name: string, value: string) =>
    new Paragraph({
      spacing: { after: 90 },
      children: [
        new TextRun({ text: `${name}: `, bold: true, font: "Times New Roman", size: 20 }),
        new TextRun({ text: value, font: "Times New Roman", size: 20 }),
      ],
    });
  return [
    label("Activity Name", "TechSiege 2026 – Registration Desk Participant Attendance"),
    label("Program Driven by", "Department of Computer Science Engineering – IoT, Cybersecurity and Blockchain Technology"),
    new Paragraph({
      spacing: { after: 90 },
      tabStops: [{ type: "right", position: 9200 }],
      children: [
        new TextRun({ text: "Date: ____________________", bold: true, font: "Times New Roman", size: 20 }),
        new TextRun({ text: "\tTime: ____________________", bold: true, font: "Times New Roman", size: 20 }),
      ],
    }),
    label("Venue", "Registration Desk / Auditorium"),
  ];
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 90, after: 80 },
    children: [new TextRun({ text, bold: true, font: "Times New Roman", size: 24 })],
  });
}

function approvalTable(): Table {
  return new Table({
    width: { size: 10400, type: WidthType.DXA },
    columnWidths: [3466, 3467, 3467],
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          textCell("Coordinator", 3466, { center: true }),
          textCell("H.O.D.", 3467, { center: true }),
          textCell("Principal", 3467, { center: true }),
        ],
      }),
    ],
  });
}

function registrationDocument(groups: { heading: string; rows: ParticipantRow[] }[]): Document {
  const participantSections: (Paragraph | Table)[] = [];
  groups.forEach((group, index) => {
    if (index > 0) participantSections.push(new Paragraph({ children: [new PageBreak()] }));
    participantSections.push(sectionHeading(group.heading), participantTable(group.rows));
  });

  return new Document({
    styles: {
      default: { document: { run: { font: "Arial", size: 18 }, paragraph: { spacing: { after: 0 } } } },
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 540, right: 540, bottom: 720, left: 540, header: 180, footer: 280 },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: "Registration Desk · Page ", font: "Arial", size: 15, color: "666666" }),
                  new TextRun({ children: [PageNumber.CURRENT], font: "Arial", size: 15, color: "666666" }),
                ],
              }),
            ],
          }),
        },
        children: [
          ...institutionalHeaderContent(),
          ...activityDetails(),
          ...participantSections,
          new Paragraph({ spacing: { before: 260 }, children: [] }),
          approvalTable(),
        ],
      },
    ],
  });
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const result = await pool.query<ParticipantRow>(`
      SELECT
        t.event_slug,
        t.team_code,
        t.team_name,
        t.institution,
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
    const hackathon = result.rows.filter((row) => row.event_slug === "hackathon");
    const ctf = result.rows.filter((row) => row.event_slug === "ctf");

    const document = registrationDocument([
      { heading: "Hackathon Participants", rows: hackathon },
      { heading: "CTF Participants", rows: ctf },
    ]);
    const hackathonDocument = registrationDocument([{ heading: "Hackathon Participants", rows: hackathon }]);
    const ctfDocument = registrationDocument([{ heading: "CTF Participants", rows: ctf }]);
    await writeFile(CTF_OUTPUT_FILE, await Packer.toBuffer(ctfDocument));
    await writeFile(HACKATHON_OUTPUT_FILE, await Packer.toBuffer(hackathonDocument));
    await writeFile(OUTPUT_FILE, await Packer.toBuffer(document));
    console.log(`Hackathon participants: ${hackathon.length}`);
    console.log(`CTF participants: ${ctf.length}`);
    console.log(`Total participants: ${result.rows.length}`);
    console.log(`Output: ${OUTPUT_FILE}`);
    console.log(`Hackathon output: ${HACKATHON_OUTPUT_FILE}`);
    console.log(`CTF output: ${CTF_OUTPUT_FILE}`);
  } finally {
    await pool.end();
  }
}

void main();
