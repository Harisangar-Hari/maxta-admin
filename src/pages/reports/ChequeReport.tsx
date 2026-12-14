// src/pages/reports/ChequeReport.tsx
import { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { useToast } from "../../store/toastStore";
import {
    getCreditChequeReport,
    getSupplierChequeReport,
    removeCreditCheque,
    removeSupplierCheque,
    type ChequeReportFilters,
    type ChequeReportRow,
    type ChequeReportTotals,
} from "../../api/reportsApi";
import { exportReportPdf } from "../../utils/reportPdf";
import { lkr } from "../../utils/money";

type ChequeReportKind = "credit" | "supplier";

const CONFIG: Record<
    ChequeReportKind,
    {
        title: string;
        subtitle: string;
        partyLabel: string;
        fileName: string;
        fetch: (filters?: ChequeReportFilters) => Promise<{ rows: ChequeReportRow[]; totals: ChequeReportTotals }>;
        remove: (key: string, reason: string) => Promise<unknown>;
    }
> = {
    credit: {
        title: "Credit Customer Cheques",
        subtitle: "Cheques received from credit customers",
        partyLabel: "Payee / Party",
        fileName: "Credit_Customer_Cheques",
        fetch: getCreditChequeReport,
        remove: removeCreditCheque,
    },
    supplier: {
        title: "Supplier Cheques",
        subtitle: "Cheques issued to suppliers",
        partyLabel: "Payee / Supplier",
        fileName: "Supplier_Cheques",
        fetch: getSupplierChequeReport,
        remove: removeSupplierCheque,
    },
};

const STATUS_STYLES: Record<string, string> = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    cleared: "bg-rose-50 text-rose-700 border-rose-200",
    bounced: "bg-red-50 text-red-700 border-red-200",
};

const emptyTotals: ChequeReportTotals = {
    TotalCheques: 0,
    TotalAmount: 0,
    PendingAmount: 0,
    ClearedAmount: 0,
    BouncedAmount: 0,
    CountByStatus: {},
};

export default function ChequeReport({ kind }: { kind: ChequeReportKind }) {
    const config = CONFIG[kind];
    const { showToast } = useToast();

    const [rows, setRows] = useState<ChequeReportRow[]>([]);
    const [totals, setTotals] = useState<ChequeReportTotals>(emptyTotals);
    const [loading, setLoading] = useState(true);
    const [reloadKey, setReloadKey] = useState(0);
    const [removeTarget, setRemoveTarget] = useState<ChequeReportRow | null>(null);
    const [removeReason, setRemoveReason] = useState("");
    const [removing, setRemoving] = useState(false);
    const [filters, setFilters] = useState({
        startDate: "",
        endDate: "",
        status: "",
        search: "",
    });

    useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                const res = await config.fetch({
                    startDate: filters.startDate || undefined,
                    endDate: filters.endDate || undefined,
                    status: filters.status || undefined,
                    search: filters.search.trim() || undefined,
                });
                if (cancelled) return;
                setRows(res.rows || []);
                setTotals(res.totals || emptyTotals);
            } catch (error) {
                if (cancelled) return;
                console.error("Cheque report load failed:", error);
                showToast("Failed to load cheque report", "error");
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind, filters.startDate, filters.endDate, filters.status, filters.search, reloadKey]);

    const openRemove = (row: ChequeReportRow) => {
        setRemoveTarget(row);
        setRemoveReason("");
    };

    const closeRemove = () => {
        if (removing) return;
        setRemoveTarget(null);
        setRemoveReason("");
    };

    const confirmRemove = async () => {
        if (!removeTarget) return;
        if (removeReason.trim().length < 3) {
            showToast("Please enter a reason for removing this cheque", "error");
            return;
        }

        try {
            setRemoving(true);
            await config.remove(removeTarget.Id, removeReason.trim());
            showToast("Cheque removed from the report", "success");
            setRemoveTarget(null);
            setRemoveReason("");
            setReloadKey((value) => value + 1);
        } catch (error: any) {
            console.error("Cheque remove failed:", error);
            showToast(
                error?.response?.data?.message || "Failed to remove cheque from the report",
                "error",
            );
        } finally {
            setRemoving(false);
        }
    };

    const resetFilters = () => {
        setFilters({ startDate: "", endDate: "", status: "", search: "" });
    };

    const exportToExcel = () => {
        try {
            if (rows.length === 0) {
                showToast("Nothing to export for the current filters", "error");
                return;
            }

            const excelData = rows.map((row) => ({
                Date: row.ChequeDate,
                Month: row.Month,
                [config.partyLabel]: row.PartyName,
                "Cheque No": row.ChequeNumber,
                "Amount (LKR)": Number(row.Amount),
                Status: row.Status.toUpperCase(),
            }));

            const ws = XLSX.utils.json_to_sheet(excelData);
            ws["!cols"] = [
                { wch: 14 },
                { wch: 12 },
                { wch: 30 },
                { wch: 18 },
                { wch: 16 },
                { wch: 12 },
            ];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Cheques");

            const summaryData = [
                { Metric: "Report", Value: config.title },
                { Metric: "Total Cheques", Value: totals.TotalCheques },
                { Metric: "Total Amount (LKR)", Value: totals.TotalAmount.toFixed(2) },
                { Metric: "Pending Amount (LKR)", Value: totals.PendingAmount.toFixed(2) },
                { Metric: "Cleared Amount (LKR)", Value: totals.ClearedAmount.toFixed(2) },
                { Metric: "Bounced Amount (LKR)", Value: totals.BouncedAmount.toFixed(2) },
                {
                    Metric: "Date Range",
                    Value: `${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                },
                { Metric: "Status", Value: filters.status ? filters.status.toUpperCase() : "All" },
                { Metric: "Search", Value: filters.search || "-" },
                { Metric: "Generated On", Value: new Date().toLocaleString() },
            ];

            const summaryWs = XLSX.utils.json_to_sheet(summaryData);
            summaryWs["!cols"] = [{ wch: 28 }, { wch: 32 }];
            XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

            const filename = `${config.fileName}_${new Date().toISOString().split("T")[0]}.xlsx`;
            XLSX.writeFile(wb, filename);
            showToast("Cheque report exported successfully!", "success");
        } catch (error) {
            console.error("Export failed:", error);
            showToast("Failed to export cheque report", "error");
        }
    };

    const exportToPDF = () => {
        try {
            if (rows.length === 0) {
                showToast("Nothing to export for the current filters", "error");
                return;
            }

            exportReportPdf({
                title: config.title,
                subtitle: config.subtitle,
                meta: [
                    `Date range: ${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                    `Status: ${filters.status ? filters.status.toUpperCase() : "All"}`,
                ],
                summary: [
                    { label: "Total Cheques", value: String(totals.TotalCheques) },
                    { label: "Total Amount", value: lkr(totals.TotalAmount) },
                    { label: "Pending", value: lkr(totals.PendingAmount) },
                    { label: "Cleared", value: lkr(totals.ClearedAmount) },
                ],
                columns: [
                    { header: "Date", key: "date", width: 90 },
                    { header: "Month", key: "month", width: 70 },
                    { header: config.partyLabel, key: "party", width: 180 },
                    { header: "Cheque No", key: "cheque", width: 110 },
                    { header: "Amount", key: "amount", width: 110, align: "right" },
                    { header: "Status", key: "status", width: 80, align: "center" },
                ],
                rows: rows.map((row) => ({
                    date: new Date(row.ChequeDate).toLocaleDateString("en-GB"),
                    month: row.Month,
                    party: row.PartyName,
                    cheque: row.ChequeNumber,
                    amount: lkr(row.Amount),
                    status: (row.Status || "").toUpperCase(),
                })),
                totals: {
                    label: `Total (${rows.length} cheques)`,
                    cells: { amount: lkr(totals.TotalAmount) },
                },
                filename: `${config.fileName}_${new Date().toISOString().split("T")[0]}.pdf`,
            });
            showToast("PDF exported successfully!", "success");
        } catch (error) {
            console.error("PDF export failed:", error);
            showToast("Failed to export PDF", "error");
        }
    };

    return (
        <div className="space-y-4">
            <div>
                <h2 className="text-lg font-bold text-[#2A0D14]">{config.title}</h2>
                <p className="text-xs text-black/40 mt-0.5">{config.subtitle}</p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Cheques</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">{totals.TotalCheques}</p>
                </div>
                <div className="bg-[#A80E33] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Total Amount</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-white">LKR {totals.TotalAmount.toFixed(2)}</p>
                </div>
                <div className="bg-amber-50 rounded-2xl p-4 shadow-sm border border-amber-200">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Pending</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-amber-700">LKR {totals.PendingAmount.toFixed(2)}</p>
                </div>
                <div className="bg-red-50 rounded-2xl p-4 shadow-sm border border-red-200">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Bounced</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-red-600">LKR {totals.BouncedAmount.toFixed(2)}</p>
                </div>
            </div>

            {/* Filters & Export */}
            <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Start Date</label>
                        <input
                            type="date"
                            value={filters.startDate}
                            onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">End Date</label>
                        <input
                            type="date"
                            value={filters.endDate}
                            onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                        />
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Status</label>
                        <select
                            value={filters.status}
                            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition bg-white"
                        >
                            <option value="">All Statuses</option>
                            <option value="pending">Pending</option>
                            <option value="cleared">Cleared</option>
                            <option value="bounced">Bounced</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Search</label>
                        <input
                            type="text"
                            placeholder="Cheque no or name"
                            value={filters.search}
                            onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                        />
                    </div>
                    <div className="flex items-end gap-2">
                        <button
                            onClick={resetFilters}
                            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-2 rounded-xl font-medium text-sm transition"
                        >
                            Reset
                        </button>
                        <button
                            onClick={exportToExcel}
                            className="flex-1 bg-rose-600 hover:bg-rose-700 text-white px-3 py-2 rounded-xl font-medium text-sm transition shadow-sm flex items-center justify-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            Export
                        </button>
                        <button
                            onClick={exportToPDF}
                            className="flex-1 bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-xl font-medium text-sm transition shadow-sm flex items-center justify-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                            PDF
                        </button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-black/5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Date</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Month</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">{config.partyLabel}</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Cheque No</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Amount</th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-600">Status</th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-600">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                [...Array(5)].map((_, i) => (
                                    <tr key={i} className="border-b border-gray-100">
                                        <td colSpan={7} className="px-4 py-3">
                                            <div className="h-5 rounded bg-black/5 animate-pulse" />
                                        </td>
                                    </tr>
                                ))
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-4 py-10 text-center text-gray-400">
                                        No cheques found for the selected filters
                                    </td>
                                </tr>
                            ) : (
                                rows.map((row) => (
                                    <tr key={row.Id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{row.ChequeDate}</td>
                                        <td className="px-4 py-3 text-gray-500 font-mono text-xs">{row.Month}</td>
                                        <td className="px-4 py-3 text-gray-800">
                                            <div className="font-medium">{row.PartyName}</div>
                                            {row.PartyPhone && (
                                                <div className="text-xs text-gray-400 font-mono">{row.PartyPhone}</div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-700">{row.ChequeNumber}</td>
                                        <td className="px-4 py-3 text-right font-mono">LKR {row.Amount.toFixed(2)}</td>
                                        <td className="px-4 py-3 text-center">
                                            <span
                                                className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold border ${STATUS_STYLES[row.Status] || "bg-gray-50 text-gray-600 border-gray-200"}`}
                                            >
                                                {row.Status.toUpperCase()}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-center">
                                            {(row.Status === "cleared" || row.Status === "bounced") && (
                                                <button
                                                    onClick={() => openRemove(row)}
                                                    title="Remove this cheque from the report"
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 text-[11px] font-semibold transition"
                                                >
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3M4 7h16" />
                                                    </svg>
                                                    Remove
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        {rows.length > 0 && (
                            <tfoot className="bg-gray-50 border-t border-gray-200">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-right font-semibold text-gray-600">
                                        Total ({rows.length} cheques)
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono font-bold">
                                        LKR {totals.TotalAmount.toFixed(2)}
                                    </td>
                                    <td />
                                    <td />
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>

            {removeTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-md rounded-2xl bg-white shadow-xl border border-black/5">
                        <div className="p-5 space-y-3">
                            <h3 className="text-base font-bold text-[#2A0D14]">Remove cheque from report</h3>

                            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 leading-relaxed">
                                This only hides the cheque from this report. The payment record, the customer/supplier
                                balance, sales and purchases are <span className="font-semibold">not deleted or changed</span>,
                                so no other transaction is affected.
                            </div>

                            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-sm text-gray-700 space-y-1">
                                <div className="flex justify-between gap-3">
                                    <span className="text-gray-500">Cheque No</span>
                                    <span className="font-mono font-semibold">{removeTarget.ChequeNumber}</span>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <span className="text-gray-500">Party</span>
                                    <span className="font-medium truncate">{removeTarget.PartyName}</span>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <span className="text-gray-500">Date / Amount</span>
                                    <span className="font-medium">
                                        {removeTarget.ChequeDate} • LKR {removeTarget.Amount.toFixed(2)}
                                    </span>
                                </div>
                                <div className="flex justify-between gap-3">
                                    <span className="text-gray-500">Status</span>
                                    <span className="font-semibold uppercase">{removeTarget.Status}</span>
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-gray-600 block mb-1">
                                    Reason (required)
                                </label>
                                <textarea
                                    value={removeReason}
                                    onChange={(e) => setRemoveReason(e.target.value)}
                                    rows={3}
                                    placeholder="e.g. Test cheque / entered by mistake"
                                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-red-200 focus:border-red-400 transition resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    onClick={closeRemove}
                                    disabled={removing}
                                    className="px-4 py-2 rounded-xl font-medium text-sm bg-gray-100 hover:bg-gray-200 text-gray-700 transition disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={confirmRemove}
                                    disabled={removing || removeReason.trim().length < 3}
                                    className="px-4 py-2 rounded-xl font-semibold text-sm bg-red-600 hover:bg-red-700 text-white transition shadow-sm disabled:opacity-50"
                                >
                                    {removing ? "Removing..." : "Remove cheque"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
