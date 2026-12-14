import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx-js-style";
import { useNavigate } from "react-router-dom";
import { useToast } from "../../store/toastStore";
import {
    getCustomerAging,
    getOutstandingInvoices,
    type AgingCustomer,
    type OutstandingInvoice,
} from "../../api/reportsApi";
import { exportReportPdf } from "../../utils/reportPdf";
import { lkr } from "../../utils/money";

type Tab = "summary" | "details";

const CUSTOMER_TYPES = [
    "ALL",
    "RETAIL",
    "WHOLESALE",
    "CORPORATE",
    "VIP",
    "GOVERNMENT",
    "EDUCATIONAL",
];

const BUCKETS = ["ALL", "0-30", "31-60", "61-90", "91-120", "121-150", ">=151"];

export default function CustomerReport() {
    const { showToast } = useToast();
    const navigate = useNavigate();

    const [tab, setTab] = useState<Tab>("summary");
    const [loading, setLoading] = useState(true);

    // ---------------- Summary state ----------------
    const [customers, setCustomers] = useState<AgingCustomer[]>([]);
    const [summaryTotals, setSummaryTotals] = useState({
        days0to30: 0,
        days31to60: 0,
        days61to90: 0,
        days91to120: 0,
        days121to150: 0,
        days151plus: 0,
        TotalOutstanding: 0,
    });

    // ---------------- Details state ----------------
    const [invoices, setInvoices] = useState<OutstandingInvoice[]>([]);
    const [invoiceTotals, setInvoiceTotals] = useState({
        TotalAmount: 0,
        PaidAmount: 0,
        BalanceAmount: 0,
    });

    console.log("CustomerReport render", { customers, invoices, summaryTotals, invoiceTotals });
    // ---------------- Filters ----------------
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("ALL");
    const [bucketFilter, setBucketFilter] = useState("ALL");

    useEffect(() => {
        load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const load = async () => {
        try {
            setLoading(true);
            const [aging, outstanding] = await Promise.all([
                getCustomerAging(),
                getOutstandingInvoices(),
            ]);
            setCustomers(aging.customers);
            setSummaryTotals(aging.totals);
            setInvoices(outstanding.rows);
            setInvoiceTotals(outstanding.totals);
        } catch {
            showToast("Failed to load customer report", "error");
        } finally {
            setLoading(false);
        }
    };

    // ---------------- Summary derived ----------------
    const filteredCustomers = useMemo(() => {
        const q = search.toLowerCase().trim();
        return customers.filter((c) => {
            const matchesType =
                typeFilter === "ALL" || c.CustomerType === typeFilter;
            const matchesSearch =
                !q ||
                c.CustomerName.toLowerCase().includes(q) ||
                c.CustomerPhone.includes(q) ||
                (c.CustomerEmail || "").toLowerCase().includes(q) ||
                (c.CustomerAddress || "").toLowerCase().includes(q);
            return matchesType && matchesSearch;
        });
    }, [customers, search, typeFilter]);

    const filteredSummaryTotals = useMemo(() => {
        const t = {
            days0to30: 0,
            days31to60: 0,
            days61to90: 0,
            days91to120: 0,
            days121to150: 0,
            days151plus: 0,
            TotalOutstanding: 0,
        };
        filteredCustomers.forEach((c) => {
            t.days0to30 += c.days0to30;
            t.days31to60 += c.days31to60;
            t.days61to90 += c.days61to90;
            t.days91to120 += c.days91to120;
            t.days121to150 += c.days121to150;
            t.days151plus += c.days151plus;
            t.TotalOutstanding += c.TotalOutstanding;
        });
        return t;
    }, [filteredCustomers]);

    // ---------------- Details derived ----------------
    const filteredInvoices = useMemo(() => {
        const q = search.toLowerCase().trim();
        const filtered = invoices.filter((inv) => {
            const matchesSearch =
                !q ||
                inv.InvoiceNumber.toLowerCase().includes(q) ||
                inv.CustomerName.toLowerCase().includes(q) ||
                inv.CustomerPhone.includes(q) ||
                (inv.CustomerAddress || "").toLowerCase().includes(q);
            const matchesBucket =
                bucketFilter === "ALL" || inv.Bucket === bucketFilter;
            return matchesSearch && matchesBucket;
        });

        // ✅ Group by customer → then invoice date ascending within each customer
        return filtered.sort((a, b) => {
            const nameCompare = a.CustomerName.localeCompare(b.CustomerName);
            if (nameCompare !== 0) return nameCompare;
            // Within the same customer, oldest invoice first
            return (
                new Date(a.InvoiceDate).getTime() -
                new Date(b.InvoiceDate).getTime()
            );
        });
    }, [invoices, search, bucketFilter]);

    const filteredInvoiceTotals = useMemo(() => {
        const t = { TotalAmount: 0, PaidAmount: 0, BalanceAmount: 0 };
        filteredInvoices.forEach((r) => {
            t.TotalAmount += r.TotalAmount;
            t.PaidAmount += r.PaidAmount;
            t.BalanceAmount += r.BalanceAmount;
        });
        return t;
    }, [filteredInvoices]);

    // ---------------- Excel exports ----------------
    const exportSummary = () => {
        try {
            const rows = filteredCustomers.map((c) => ({
                Customer: c.CustomerName,
                Phone: c.CustomerPhone,
                Address: c.CustomerAddress,
                Type: c.CustomerType,
                "0-30": c.days0to30,
                "31-60": c.days31to60,
                "61-90": c.days61to90,
                "91-120": c.days91to120,
                "121-150": c.days121to150,
                ">=151": c.days151plus,
                Total: c.TotalOutstanding,
                Invoices: c.InvoiceCount,
            }));

            rows.push({
                Customer: "TOTAL",
                Phone: "",
                Address: "",
                Type: "",
                "0-30": filteredSummaryTotals.days0to30,
                "31-60": filteredSummaryTotals.days31to60,
                "61-90": filteredSummaryTotals.days61to90,
                "91-120": filteredSummaryTotals.days91to120,
                "121-150": filteredSummaryTotals.days121to150,
                ">=151": filteredSummaryTotals.days151plus,
                Total: filteredSummaryTotals.TotalOutstanding,
                Invoices: 0,
            });

            const ws = XLSX.utils.json_to_sheet(rows);
            ws["!cols"] = [
                { wch: 28 }, { wch: 15 }, { wch: 35 }, { wch: 15 },
                { wch: 12 }, { wch: 12 }, { wch: 12 },
                { wch: 12 }, { wch: 12 }, { wch: 12 },
                { wch: 14 }, { wch: 10 },
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Aging Summary");

            XLSX.writeFile(
                wb,
                `Customer_Aging_Summary_${new Date().toISOString().split("T")[0]}.xlsx`
            );
            showToast("Exported successfully!", "success");
        } catch {
            showToast("Failed to export", "error");
        }
    };

    const exportDetails = () => {
        try {
            // Group invoices by customer
            const groups = new Map<string, typeof filteredInvoices>();
            filteredInvoices.forEach((inv) => {
                const key = inv.CustomerName || "Walk-in";
                if (!groups.has(key)) groups.set(key, []);
                groups.get(key)!.push(inv);
            });

            const rows: any[] = [];
            // Track which rows need special styling
            const styleMap: { [rowIndex: number]: any } = {};

            let grandTotalAmount = 0;
            let grandTotalPending = 0;

            // ── Styles ──────────────────────────────────────────────
            const headingStyle = {
                font: { bold: true, sz: 11, color: { rgb: "FFFFFF" } },
                fill: { fgColor: { rgb: "0B6E4F" } }, // green header
                alignment: { horizontal: "left", vertical: "center" },
                border: {
                    top: { style: "thin", color: { rgb: "000000" } },
                    bottom: { style: "thin", color: { rgb: "000000" } },
                },
            };

            const subtotalLabelStyle = {
                font: { bold: true, color: { rgb: "000000" } },
                fill: { fgColor: { rgb: "FFF8E1" } }, // soft amber
                alignment: { horizontal: "left" },
            };

            const subtotalValueStyle = {
                font: { bold: true, color: { rgb: "C00000" } }, // ✅ RED
                fill: { fgColor: { rgb: "FFF8E1" } },
                alignment: { horizontal: "right" },
                numFmt: "#,##0.00",
            };

            const grandLabelStyle = {
                font: { bold: true, sz: 12, color: { rgb: "FFFFFF" } },
                fill: { fgColor: { rgb: "14181C" } },
                alignment: { horizontal: "left", vertical: "center" },
            };

            const grandValueStyle = {
                font: { bold: true, sz: 12, color: { rgb: "FFD700" } }, // gold on dark
                fill: { fgColor: { rgb: "14181C" } },
                alignment: { horizontal: "right" },
                numFmt: "#,##0.00",
            };

            // ── Build rows ───────────────────────────────────────────
            groups.forEach((invoices, customerName) => {
                let customerAmount = 0;
                let customerPending = 0;

                // Customer heading row
                const headingIndex = rows.length;
                rows.push({
                    Customer: customerName,
                    Phone: invoices[0]?.CustomerPhone || "",
                    Address: invoices[0]?.CustomerAddress || "",
                    Date: "",
                    Type: "",
                    "Invoice No": "",
                    Amount: "",
                    "Pending Amount": "",
                    Days: "",
                    Bucket: "",
                });
                styleMap[headingIndex] = { type: "heading" };

                // Invoices
                invoices.forEach((r) => {
                    customerAmount += r.TotalAmount;
                    customerPending += r.BalanceAmount;

                    rows.push({
                        Customer: "",
                        Phone: "",
                        Address: "",
                        Date: new Date(r.InvoiceDate).toLocaleDateString("en-GB"),
                        Type: r.PaymentMode.toUpperCase(),
                        "Invoice No": r.InvoiceNumber,
                        Amount: r.TotalAmount,
                        "Pending Amount": r.BalanceAmount,
                        Days: r.AgeDays,
                        Bucket: r.Bucket,
                    });
                });

                // ✅ Customer subtotal row
                const subtotalIndex = rows.length;
                rows.push({
                    Customer: `${customerName} TOTAL`,
                    Phone: "",
                    Address: "",
                    Date: "",
                    Type: "",
                    "Invoice No": `${invoices.length} invoice${invoices.length === 1 ? "" : "s"
                        }`,
                    Amount: Number(customerAmount.toFixed(2)),
                    "Pending Amount": Number(customerPending.toFixed(2)),
                    Days: "",
                    Bucket: "",
                });
                styleMap[subtotalIndex] = { type: "subtotal" };

                // ✅ Blank spacer row after each customer total
                rows.push({
                    Customer: "",
                    Phone: "",
                    Address: "",
                    Date: "",
                    Type: "",
                    "Invoice No": "",
                    Amount: "",
                    "Pending Amount": "",
                    Days: "",
                    Bucket: "",
                });

                grandTotalAmount += customerAmount;
                grandTotalPending += customerPending;
            });

            // Remove trailing spacer before grand total
            if (
                rows.length > 0 &&
                rows[rows.length - 1].Customer === "" &&
                rows[rows.length - 1]["Invoice No"] === ""
            ) {
                rows.pop();
            }

            // Grand total row
            const grandIndex = rows.length;
            rows.push({
                Customer: "GRAND TOTAL",
                Phone: "",
                Address: "",
                Date: "",
                Type: "",
                "Invoice No": `${filteredInvoices.length} invoices`,
                Amount: Number(grandTotalAmount.toFixed(2)),
                "Pending Amount": Number(grandTotalPending.toFixed(2)),
                Days: "",
                Bucket: "",
            });
            styleMap[grandIndex] = { type: "grand" };

            // ── Create worksheet ─────────────────────────────────────
            const ws = XLSX.utils.json_to_sheet(rows);

            // Column widths
            ws["!cols"] = [
                { wch: 32 }, // Customer
                { wch: 15 }, // Phone
                { wch: 35 }, // Address
                { wch: 12 }, // Date
                { wch: 12 }, // Type
                { wch: 20 }, // Invoice No
                { wch: 14 }, // Amount
                { wch: 16 }, // Pending
                { wch: 8 },  // Days
                { wch: 10 }, // Bucket
            ];

            // ── Apply styles ─────────────────────────────────────────
            Object.keys(ws).forEach((cellKey) => {
                if (cellKey.startsWith("!")) return;

                const rowNum = Number(cellKey.replace(/[A-Z]+/g, ""));
                const colLetter = cellKey.replace(/[0-9]+/g, "");
                const rowDataIndex = rowNum - 2;
                const styleType = styleMap[rowDataIndex];
                if (!styleType) return;

                // Determine cell's column key
                const header = [
                    "Customer", "Phone", "Address", "Date", "Type",
                    "Invoice No", "Amount", "Pending Amount",
                    "Days", "Bucket",
                ];
                const colIndex = colLetter.charCodeAt(0) - 65;
                const colName = header[colIndex];

                const isNumberCell =
                    colName === "Amount" || colName === "Pending Amount";

                if (styleType.type === "heading") {
                    ws[cellKey].s = headingStyle;
                } else if (styleType.type === "subtotal") {
                    ws[cellKey].s = isNumberCell
                        ? subtotalValueStyle
                        : subtotalLabelStyle;
                } else if (styleType.type === "grand") {
                    ws[cellKey].s = isNumberCell
                        ? grandValueStyle
                        : grandLabelStyle;
                }
            });

            // ── Write file ───────────────────────────────────────────
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Outstanding Invoices");

            XLSX.writeFile(
                wb,
                `Outstanding_Invoices_${new Date().toISOString().split("T")[0]
                }.xlsx`
            );
            showToast("Exported successfully!", "success");
        } catch (err) {
            console.error(err);
            showToast("Failed to export", "error");
        }
    };
    // ---------------- PDF export (follows the active tab) ----------------
    const exportPdf = () => {
        try {
            const fileDate = new Date().toISOString().split("T")[0];

            if (tab === "summary") {
                if (filteredCustomers.length === 0) {
                    showToast("Nothing to export for the current filters", "error");
                    return;
                }
                exportReportPdf({
                    title: "Customer Aging Summary",
                    subtitle: "Outstanding balance per customer, by aging bucket",
                    meta: [
                        `Customer type: ${typeFilter}`,
                        `Search: ${search.trim() || "-"}`,
                    ],
                    summary: [
                        { label: "Customers", value: String(filteredCustomers.length) },
                        { label: "Total Outstanding", value: lkr(filteredSummaryTotals.TotalOutstanding) },
                        {
                            label: "Over 90 Days",
                            value: lkr(
                                filteredSummaryTotals.days91to120 +
                                filteredSummaryTotals.days121to150 +
                                filteredSummaryTotals.days151plus,
                            ),
                        },
                        { label: "Critical (>=151)", value: lkr(filteredSummaryTotals.days151plus) },
                    ],
                    columns: [
                        { header: "Customer", key: "customer", width: 200 },
                        { header: "Phone", key: "phone", width: 90 },
                        { header: "0-30", key: "d0", width: 78, align: "right" },
                        { header: "31-60", key: "d31", width: 78, align: "right" },
                        { header: "61-90", key: "d61", width: 78, align: "right" },
                        { header: "91-120", key: "d91", width: 78, align: "right" },
                        { header: "121-150", key: "d121", width: 78, align: "right" },
                        { header: ">=151", key: "d151", width: 78, align: "right" },
                        { header: "Total", key: "total", width: 95, align: "right" },
                    ],
                    rows: filteredCustomers.map((c) => ({
                        customer: c.CustomerName,
                        phone: c.CustomerPhone || "-",
                        d0: lkr(c.days0to30),
                        d31: lkr(c.days31to60),
                        d61: lkr(c.days61to90),
                        d91: lkr(c.days91to120),
                        d121: lkr(c.days121to150),
                        d151: lkr(c.days151plus),
                        total: lkr(c.TotalOutstanding),
                    })),
                    totals: {
                        label: `Grand Total (${filteredCustomers.length} customers)`,
                        cells: {
                            d0: lkr(filteredSummaryTotals.days0to30),
                            d31: lkr(filteredSummaryTotals.days31to60),
                            d61: lkr(filteredSummaryTotals.days61to90),
                            d91: lkr(filteredSummaryTotals.days91to120),
                            d121: lkr(filteredSummaryTotals.days121to150),
                            d151: lkr(filteredSummaryTotals.days151plus),
                            total: lkr(filteredSummaryTotals.TotalOutstanding),
                        },
                    },
                    filename: `Customer_Aging_Summary_${fileDate}.pdf`,
                });
            } else {
                if (filteredInvoices.length === 0) {
                    showToast("Nothing to export for the current filters", "error");
                    return;
                }
                exportReportPdf({
                    title: "Outstanding Invoices",
                    subtitle: "Unpaid invoices with pending amount and age",
                    meta: [
                        `Aging bucket: ${bucketFilter}`,
                        `Search: ${search.trim() || "-"}`,
                    ],
                    summary: [
                        { label: "Invoices", value: String(filteredInvoices.length) },
                        { label: "Total Amount", value: lkr(filteredInvoiceTotals.TotalAmount) },
                        { label: "Paid", value: lkr(filteredInvoiceTotals.PaidAmount) },
                        { label: "Pending", value: lkr(filteredInvoiceTotals.BalanceAmount) },
                    ],
                    columns: [
                        { header: "Customer", key: "customer", width: 170 },
                        { header: "Phone", key: "phone", width: 85 },
                        { header: "Date", key: "date", width: 75 },
                        { header: "Type", key: "type", width: 60, align: "center" },
                        { header: "Invoice No", key: "invoice", width: 100 },
                        { header: "Amount", key: "amount", width: 95, align: "right" },
                        { header: "Pending", key: "pending", width: 95, align: "right" },
                        { header: "Days", key: "days", width: 50, align: "center" },
                    ],
                    rows: filteredInvoices.map((r) => ({
                        customer: r.CustomerName,
                        phone: r.CustomerPhone || "-",
                        date: new Date(r.InvoiceDate).toLocaleDateString("en-GB"),
                        type: (r.PaymentMode || "").toUpperCase(),
                        invoice: r.InvoiceNumber,
                        amount: lkr(r.TotalAmount),
                        pending: lkr(r.BalanceAmount),
                        days: r.AgeDays,
                    })),
                    totals: {
                        label: `Grand Total (${filteredInvoices.length} invoices)`,
                        cells: {
                            amount: lkr(filteredInvoiceTotals.TotalAmount),
                            pending: lkr(filteredInvoiceTotals.BalanceAmount),
                        },
                    },
                    filename: `Outstanding_Invoices_${fileDate}.pdf`,
                });
            }

            showToast("PDF exported successfully!", "success");
        } catch (err) {
            console.error("PDF export failed:", err);
            showToast("Failed to export PDF", "error");
        }
    };

    const fmt = (n: number) =>
        n === 0
            ? "—"
            : n.toLocaleString(undefined, { maximumFractionDigits: 2 });

    const daysColor = (days: number) => {
        if (days <= 30) return "text-rose-700 font-medium";
        if (days <= 60) return "text-rose-700 font-medium";
        if (days <= 90) return "text-amber-700 font-medium";
        if (days <= 120) return "text-orange-700 font-semibold";
        if (days <= 150) return "text-red-700 font-semibold";
        return "text-red-900 font-bold";
    };

    if (loading) {
        return (
            <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                    <div
                        key={i}
                        className="h-12 rounded-xl bg-black/5 animate-pulse"
                    />
                ))}
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* ============ SUMMARY CARDS ============ */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white border border-black/5 rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        {tab === "summary" ? "Customers" : "Invoices"}
                    </p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono">
                        {tab === "summary"
                            ? filteredCustomers.length
                            : filteredInvoices.length}
                    </p>
                </div>
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        Total Outstanding
                    </p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono text-red-600">
                        Rs{" "}
                        {(tab === "summary"
                            ? filteredSummaryTotals.TotalOutstanding
                            : filteredInvoiceTotals.BalanceAmount
                        ).toLocaleString()}
                    </p>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        Over 90 Days
                    </p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono text-amber-700">
                        Rs{" "}
                        {tab === "summary"
                            ? (
                                filteredSummaryTotals.days91to120 +
                                filteredSummaryTotals.days121to150 +
                                filteredSummaryTotals.days151plus
                            ).toLocaleString()
                            : filteredInvoices
                                .filter((i) => i.AgeDays > 90)
                                .reduce((s, i) => s + i.BalanceAmount, 0)
                                .toLocaleString()}
                    </p>
                </div>
                <div className="bg-[#1A0B11] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-white/40 uppercase">
                        Critical (≥151)
                    </p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono text-[#FF8E8E]">
                        Rs{" "}
                        {tab === "summary"
                            ? filteredSummaryTotals.days151plus.toLocaleString()
                            : filteredInvoices
                                .filter((i) => i.AgeDays > 150)
                                .reduce((s, i) => s + i.BalanceAmount, 0)
                                .toLocaleString()}
                    </p>
                </div>
            </div>

            {/* ============ TABS ============ */}
            <div className="flex bg-white border border-black/5 rounded-xl p-1 w-fit shadow-sm">
                <button
                    onClick={() => setTab("summary")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${tab === "summary"
                        ? "bg-[#2A0D14] text-white"
                        : "text-black/50 hover:text-black/70"
                        }`}
                >
                    Summary (Aging)
                </button>
                <button
                    onClick={() => setTab("details")}
                    className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${tab === "details"
                        ? "bg-[#2A0D14] text-white"
                        : "text-black/50 hover:text-black/70"
                        }`}
                >
                    Details (By Invoice)
                </button>
            </div>

            {/* ============ FILTERS ============ */}
            <div className="bg-white border border-black/5 rounded-2xl p-4 shadow-sm">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className={tab === "summary" ? "md:col-span-2" : ""}>
                        <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                            Search
                        </label>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Customer, phone, invoice #…"
                            className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                        />
                    </div>

                    {tab === "summary" ? (
                        <div>
                            <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                Customer Type
                            </label>
                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                            >
                                {CUSTOMER_TYPES.map((t) => (
                                    <option key={t} value={t}>
                                        {t}
                                    </option>
                                ))}
                            </select>
                        </div>
                    ) : (
                        <>
                            <div>
                                <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                    Aging Bucket
                                </label>
                                <select
                                    value={bucketFilter}
                                    onChange={(e) =>
                                        setBucketFilter(e.target.value)
                                    }
                                    className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                >
                                    {BUCKETS.map((b) => (
                                        <option key={b} value={b}>
                                            {b}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex items-end">
                                <button
                                    onClick={() => {
                                        setSearch("");
                                        setBucketFilter("ALL");
                                    }}
                                    className="w-full px-4 py-2 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[13px] transition"
                                >
                                    Reset
                                </button>
                            </div>
                        </>
                    )}
                </div>

                <div className="flex gap-2 justify-end mt-3">
                    {tab === "summary" && (
                        <button
                            onClick={() => {
                                setSearch("");
                                setTypeFilter("ALL");
                            }}
                            className="px-4 py-2 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[13px] transition"
                        >
                            Reset
                        </button>
                    )}
                    <button
                        onClick={tab === "summary" ? exportSummary : exportDetails}
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-medium text-[13px] transition shadow-sm flex items-center gap-2"
                    >
                        <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                            />
                        </svg>
                        Export Excel
                    </button>
                    <button
                        onClick={exportPdf}
                        className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium text-[13px] transition shadow-sm flex items-center gap-2"
                    >
                        <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                            />
                        </svg>
                        PDF
                    </button>
                </div>
            </div>

            {/* ============ TAB 1: SUMMARY AGING ============ */}
            {tab === "summary" && (
                <div className="bg-white border border-black/5 rounded-2xl shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px] min-w-[900px]">
                            <thead className="bg-gray-50 border-b border-black/5">
                                <tr>
                                    <th className="px-4 py-3 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Customer
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-rose-700">
                                        0–30
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-rose-700">
                                        31–60
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-amber-700">
                                        61–90
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-orange-700">
                                        91–120
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-red-700">
                                        121–150
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-red-900">
                                        ≥151
                                    </th>
                                    <th className="px-4 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-black/60 border-l border-black/5">
                                        Total
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCustomers.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-4 py-10 text-center text-black/30"
                                        >
                                            No customers with outstanding balances
                                        </td>
                                    </tr>
                                ) : (
                                    filteredCustomers.map((c) => (
                                        <tr
                                            key={c.CustomerId}
                                            onClick={() =>
                                                navigate(
                                                    `/credit-customers/${c.CustomerId}`
                                                )
                                            }
                                            className={`border-b border-black/5 cursor-pointer hover:bg-[#FDF7F5] transition ${c.days151plus > 0
                                                ? "bg-red-50/30"
                                                : ""
                                                }`}
                                        >
                                            <td className="px-4 py-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-full bg-[#F7EAEA] flex items-center justify-center text-[#7A1436] font-semibold text-xs shrink-0">
                                                        {c.CustomerName
                                                            .charAt(0)
                                                            .toUpperCase()}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-[13px] truncate">
                                                            {c.CustomerName}
                                                        </p>
                                                        <p className="text-[11px] font-mono text-black/40">
                                                            {c.CustomerPhone}
                                                        </p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days0to30 > 0 ? "text-rose-700 font-semibold" : "text-black/20"}`}>
                                                {fmt(c.days0to30)}
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days31to60 > 0 ? "text-rose-700 font-semibold" : "text-black/20"}`}>
                                                {fmt(c.days31to60)}
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days61to90 > 0 ? "text-amber-700 font-semibold" : "text-black/20"}`}>
                                                {fmt(c.days61to90)}
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days91to120 > 0 ? "text-orange-700 font-semibold" : "text-black/20"}`}>
                                                {fmt(c.days91to120)}
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days121to150 > 0 ? "text-red-700 font-semibold" : "text-black/20"}`}>
                                                {fmt(c.days121to150)}
                                            </td>
                                            <td className={`px-3 py-3 text-right font-mono ${c.days151plus > 0 ? "text-red-900 font-bold" : "text-black/20"}`}>
                                                {fmt(c.days151plus)}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono font-bold text-black border-l border-black/5">
                                                Rs {c.TotalOutstanding.toLocaleString()}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            {filteredCustomers.length > 0 && (
                                <tfoot className="bg-gray-100 border-t-2 border-black/10">
                                    <tr>
                                        <td className="px-4 py-3 font-bold text-[12px] uppercase tracking-wider text-black/60">
                                            Grand Total
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-rose-800">
                                            {filteredSummaryTotals.days0to30.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-rose-800">
                                            {filteredSummaryTotals.days31to60.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-amber-800">
                                            {filteredSummaryTotals.days61to90.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-orange-800">
                                            {filteredSummaryTotals.days91to120.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-red-800">
                                            {filteredSummaryTotals.days121to150.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-red-900">
                                            {filteredSummaryTotals.days151plus.toLocaleString()}
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono font-bold text-black border-l border-black/10">
                                            Rs {filteredSummaryTotals.TotalOutstanding.toLocaleString()}
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </div>
            )}

            {/* ============ TAB 2: DETAILS BY INVOICE ============ */}
            {tab === "details" && (
                <div className="bg-white border border-black/5 rounded-2xl shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px] min-w-[1000px]">
                            <thead className="bg-gray-50 border-b border-black/5">
                                <tr>
                                    <th className="px-4 py-3 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Customer
                                    </th>
                                    <th className="px-3 py-3 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Date
                                    </th>
                                    <th className="px-3 py-3 text-center font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Type
                                    </th>
                                    <th className="px-3 py-3 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Invoice No
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Amount
                                    </th>
                                    <th className="px-3 py-3 text-right font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Pending
                                    </th>
                                    <th className="px-3 py-3 text-center font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                        Days
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredInvoices.length === 0 ? (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="px-4 py-10 text-center text-black/30"
                                        >
                                            No outstanding invoices found
                                        </td>
                                    </tr>
                                ) : (
                                    filteredInvoices.map((r) => (
                                        <tr
                                            key={r.SaleId}
                                            onClick={() =>
                                                navigate(`/sales/${r.SaleId}`)
                                            }
                                            className="border-b border-black/5 cursor-pointer hover:bg-[#FDF7F5] transition"
                                        >
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-[13px] truncate">
                                                    {r.CustomerName}
                                                </p>
                                                {r.CustomerPhone && (
                                                    <p className="text-[11px] font-mono text-black/40">
                                                        {r.CustomerPhone}
                                                    </p>
                                                )}
                                            </td>
                                            <td className="px-3 py-3 text-[12px] text-black/60 whitespace-nowrap">
                                                {new Date(
                                                    r.InvoiceDate
                                                ).toLocaleDateString("en-GB", {
                                                    day: "2-digit",
                                                    month: "short",
                                                    year: "numeric",
                                                })}
                                            </td>
                                            <td className="px-3 py-3 text-center">
                                                <span
                                                    className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${r.PaymentMode === "cash"
                                                        ? "bg-rose-100 text-rose-700"
                                                        : r.PaymentMode === "card"
                                                            ? "bg-purple-100 text-purple-700"
                                                            : "bg-purple-100 text-purple-700"
                                                        }`}
                                                >
                                                    {r.PaymentMode}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 font-mono text-[12px] text-[#7A1436] font-medium whitespace-nowrap">
                                                {r.InvoiceNumber}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono text-black/70">
                                                Rs {r.TotalAmount.toLocaleString()}
                                            </td>
                                            <td className="px-3 py-3 text-right font-mono font-semibold text-red-600">
                                                Rs {r.BalanceAmount.toLocaleString()}
                                            </td>
                                            <td
                                                className={`px-3 py-3 text-center font-mono ${daysColor(
                                                    r.AgeDays
                                                )}`}
                                            >
                                                {r.AgeDays}
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                            {filteredInvoices.length > 0 && (
                                <tfoot className="bg-gray-100 border-t-2 border-black/10">
                                    <tr>
                                        <td
                                            colSpan={4}
                                            className="px-4 py-3 font-bold text-[12px] uppercase tracking-wider text-black/60"
                                        >
                                            Grand Total ({filteredInvoices.length} invoices)
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-black/70">
                                            Rs{" "}
                                            {filteredInvoiceTotals.TotalAmount.toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 text-right font-mono font-bold text-red-800">
                                            Rs{" "}
                                            {filteredInvoiceTotals.BalanceAmount.toLocaleString()}
                                        </td>
                                        <td></td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}