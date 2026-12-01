import type { Registration } from "./registration-review";

const columns = ["Team code", "Team", "College", "City", "Track", "Registration status", "Payment status", "Payment reference", "Submitted (UTC)", "Verified (UTC)", "Email status", "Rejection reason", "Member", "Role", "Email", "Phone", "Branch / year"];

function teamFields(r: Registration) {
  return [r.teamCode, r.teamName, r.institution, r.city, r.trackId, r.registrationStatus, r.paymentStatus, r.paymentReference, r.submittedAt, r.verifiedAt ?? "", r.confirmationEmailStatus, r.rejectionReason].map(v => v ?? "");
}

export async function registrationBlob(event: string, teams: Registration[], format: "csv" | "xlsx" | "pdf"): Promise<Blob> {
  if (format === "csv") {
    const rows = [columns, ...teams.flatMap(r => {
      const members = r.members.length ? r.members : [null];
      return members.map(m => [...teamFields(r), m?.name ?? "", m ? (m.isLead ? "Leader" : "Member") : "", m?.email ?? "", m?.phone ?? "", m?.branchYear ?? ""]);
    })];
    const quote = (value: string) => '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"';
    return new Blob(["\uFEFF", rows.map(row => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  }

  const memberColumns = Array.from({ length: teams.reduce((max, r) => Math.max(max, r.members.length), 0) }, (_, i) => "Member " + (i + 1));
  const headers = ["Team code", "Team", "College / city", "Track", "Registration", "Payment", ...memberColumns];
  const rows = teams.map(r => [
    r.teamCode || r.id, r.teamName, [r.institution, r.city].filter(Boolean).join("\n"), r.trackId,
    [r.registrationStatus, "Submitted (UTC): " + r.submittedAt, "Email: " + r.confirmationEmailStatus, r.rejectionReason && "Rejection: " + r.rejectionReason].filter(Boolean).join("\n"),
    [r.paymentStatus, r.paymentReference && "Ref: " + r.paymentReference, r.verifiedAt && "Verified (UTC): " + r.verifiedAt].filter(Boolean).join("\n"),
    ...memberColumns.map((_, i) => {
      const m = r.members[i];
      return m ? [m.name, m.isLead ? "Leader" : "Member", m.email, m.phone, m.branchYear].filter(Boolean).join("\n") : "";
    }),
  ]);
  if (format === "pdf") {
    const [{ default: pdf }, { default: fonts }] = await Promise.all([import("pdfmake/build/pdfmake"), import("pdfmake/build/vfs_fonts")]);
    const title = event + " registrations";
    return new Promise(resolve => pdf.createPdf({
      info: { title }, pageSize: "A3", pageOrientation: "landscape", pageMargins: 24, defaultStyle: { fontSize: 9 },
      content: [
        { text: title, fontSize: 16, bold: true, margin: [0, 0, 0, 10] },
        { table: { headerRows: 1, dontBreakRows: true, widths: [58, "*", "*", 64, "*", "*", ...memberColumns.map(() => "*")],
          body: [headers.map(text => ({ text, bold: true, fillColor: "#e5e7eb" })), ...rows] }, layout: "lightHorizontalLines" },
      ],
    }, undefined, undefined, fonts).getBlob(resolve));
  }

  const { default: ExcelJS } = await import("exceljs");
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Registrations");
  sheet.addRows([headers, ...rows]);
  sheet.eachRow(row => { row.alignment = { vertical: "top", wrapText: true }; });
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.columns.forEach(col => { col.width = 26; });
  return new Blob([new Uint8Array(await book.xlsx.writeBuffer())], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function exportRegistrations(event: string, teams: Registration[], format: "csv" | "xlsx" | "pdf") {
  const url = URL.createObjectURL(await registrationBlob(event, teams, format));
  const link = document.createElement("a");
  link.href = url;
  link.download = event + "-registrations." + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
