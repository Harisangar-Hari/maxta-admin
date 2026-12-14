// src/utils/reportPdf.ts
// One shared PDF maker for the admin reports.
// It draws the same layout as the server-side stock PDF: ruby header,
// summary boxes on one baseline, fixed columns, 2-decimal amounts, page footer.
import { jsPDF } from "jspdf";

export interface PdfColumn {
    header: string;
    key: string;
    /** Relative width weight. Columns share the page width in this ratio. */
    width: number;
    align?: "left" | "right" | "center";
}

export interface PdfSummaryBox {
    label: string;
    value: string;
}

export interface ReportPdfOptions {
    title: string;
    subtitle?: string;
    /** Small text lines under the header, e.g. "Date range: ...". */
    meta?: string[];
    summary?: PdfSummaryBox[];
    columns: PdfColumn[];
    rows: Array<Record<string, string | number | null | undefined>>;
    totals?: { label: string; cells: Record<string, string | number> };
    filename: string;
    orientation?: "portrait" | "landscape";
}

const M = 36; // page margin in points
const HEADER_H = 58;
const ROW_H = 17;
const HEAD_ROW_H = 20;
const FOOTER_GAP = 44;

export function exportReportPdf(options: ReportPdfOptions): void {
    const {
        title,
        subtitle,
        meta = [],
        summary = [],
        columns,
        rows,
        totals,
        filename,
        orientation = "landscape",
    } = options;

    const doc = new jsPDF({ unit: "pt", format: "a4", orientation, compress: true });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const contentW = pageW - M * 2;

    const totalWeight = columns.reduce((s, c) => s + c.width, 0) || 1;
    const widths = columns.map((c) => (c.width / totalWeight) * contentW);
    const xs: number[] = [];
    let acc = M;
    widths.forEach((w) => {
        xs.push(acc);
        acc += w;
    });

    /** Shorten text so it fits in maxWidth. Measure with the current font set. */
    const fit = (text: string, maxWidth: number): string => {
        if (doc.getTextWidth(text) <= maxWidth) return text;
        let out = text;
        while (out.length > 1 && doc.getTextWidth(out + "…") > maxWidth) {
            out = out.slice(0, -1);
        }
        return out + "…";
    };

    const cellX = (i: number, pad: number): number => {
        const align = columns[i].align || "left";
        if (align === "right") return xs[i] + widths[i] - pad;
        if (align === "center") return xs[i] + widths[i] / 2;
        return xs[i] + pad;
    };

    const cellAlign = (i: number): "left" | "right" | "center" =>
        columns[i].align || "left";

    const drawHeader = () => {
        doc.setFillColor(168, 14, 51);
        doc.rect(0, 0, pageW, HEADER_H, "F");
        doc.setFillColor(233, 196, 106);
        doc.rect(0, HEADER_H, pageW, 2, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(15);
        doc.text(fit(title, contentW * 0.55), M, 26);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(255, 226, 231);
        doc.text(fit(subtitle || "Maxta POS", contentW * 0.6), M, 42);

        doc.setFontSize(8);
        doc.setTextColor(255, 235, 240);
        doc.text(
            "Generated " + new Date().toLocaleString("en-GB"),
            pageW - M,
            26,
            { align: "right" },
        );
    };

    const drawTableHead = (top: number): number => {
        doc.setFillColor(247, 234, 234);
        doc.rect(M, top, contentW, HEAD_ROW_H, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.5);
        doc.setTextColor(122, 20, 54);
        columns.forEach((col, i) => {
            const text = fit(col.header.toUpperCase(), widths[i] - 10);
            doc.text(text, cellX(i, 5), top + 13, { align: cellAlign(i) });
        });
        doc.setDrawColor(239, 217, 220);
        doc.setLineWidth(0.5);
        doc.rect(M, top, contentW, HEAD_ROW_H, "S");
        return top + HEAD_ROW_H;
    };

    const drawRow = (
        values: Record<string, string | number | null | undefined>,
        top: number,
        shaded: boolean,
    ): number => {
        if (shaded) {
            doc.setFillColor(253, 247, 245);
            doc.rect(M, top, contentW, ROW_H, "F");
        }
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(42, 13, 20);
        columns.forEach((col, i) => {
            const raw = values[col.key];
            const text = raw === null || raw === undefined ? "" : String(raw);
            doc.text(fit(text, widths[i] - 10), cellX(i, 5), top + 12, {
                align: cellAlign(i),
            });
        });
        doc.setDrawColor(240, 233, 233);
        doc.setLineWidth(0.5);
        doc.line(M, top + ROW_H, M + contentW, top + ROW_H);
        return top + ROW_H;
    };

    const newTablePage = (): number => {
        doc.addPage();
        drawHeader();
        return drawTableHead(HEADER_H + 2 + 22);
    };

    // ---------- page 1 ----------
    drawHeader();
    let y = HEADER_H + 2 + 20;

    if (meta.length > 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(120, 108, 112);
        doc.text(fit(meta.join("   ·   "), contentW), M, y + 10);
        y += 22;
    }

    if (summary.length > 0) {
        const perRow = Math.min(4, summary.length);
        const gap = 10;
        const boxW = (contentW - gap * (perRow - 1)) / perRow;
        const boxH = 40;
        for (let i = 0; i < summary.length; i += perRow) {
            const chunk = summary.slice(i, i + perRow);
            chunk.forEach((box, j) => {
                const bx = M + j * (boxW + gap);
                doc.setFillColor(253, 247, 245);
                doc.setDrawColor(239, 217, 220);
                doc.setLineWidth(0.5);
                doc.rect(bx, y, boxW, boxH, "FD");
                doc.setFillColor(168, 14, 51);
                doc.rect(bx, y, 3, boxH, "F");

                doc.setFont("helvetica", "bold");
                doc.setFontSize(6.5);
                doc.setTextColor(120, 108, 112);
                doc.text(fit(box.label.toUpperCase(), boxW - 20), bx + 10, y + 15);

                doc.setFontSize(11);
                doc.setTextColor(42, 13, 20);
                doc.text(fit(box.value, boxW - 20), bx + 10, y + 31);
            });
            y += boxH + gap;
        }
    }

    y = drawTableHead(y);

    if (rows.length === 0) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(150, 140, 144);
        doc.text("No records found for the current filters.", M + 5, y + 12);
        y += ROW_H;
    } else {
        rows.forEach((row, idx) => {
            if (y + ROW_H > pageH - FOOTER_GAP) {
                y = newTablePage();
            }
            y = drawRow(row, y, idx % 2 === 1);
        });
    }

    if (totals) {
        if (y + ROW_H > pageH - FOOTER_GAP) {
            y = newTablePage();
        }
        doc.setFillColor(247, 234, 234);
        doc.rect(M, y, contentW, ROW_H, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(122, 20, 54);
        doc.text(fit(totals.label, widths[0] - 10), M + 5, y + 12);
        columns.forEach((col, i) => {
            if (i === 0) return;
            const raw = totals.cells[col.key];
            if (raw === undefined || raw === null) return;
            doc.text(fit(String(raw), widths[i] - 10), cellX(i, 5), y + 12, {
                align: cellAlign(i),
            });
        });
        doc.setDrawColor(239, 217, 220);
        doc.setLineWidth(0.5);
        doc.rect(M, y, contentW, ROW_H, "S");
        y += ROW_H;
    }

    // ---------- footers ----------
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
        doc.setPage(p);
        doc.setDrawColor(239, 217, 220);
        doc.setLineWidth(0.5);
        doc.line(M, pageH - 30, pageW - M, pageH - 30);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7.5);
        doc.setTextColor(120, 108, 112);
        doc.text(`Maxta POS · ${title}`, M, pageH - 18);
        doc.text(`Page ${p} of ${pages}`, pageW - M, pageH - 18, { align: "right" });
    }

    doc.save(filename);
}
