// src/pages/reports/CashFlowReport.tsx
import { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useToast } from "../../store/toastStore";
import { getManualCashEntries } from "../../api/cashDashboard";
import { exportReportPdf } from "../../utils/reportPdf";
import { lkr } from "../../utils/money";

const IN_CATEGORIES = [
    "OPENING_CASH",
    "OWNER_INVESTMENT",
    "BANK_WITHDRAWAL",
    "LOAN",
    "OTHER_INCOME",
    "CASH_ADJUSTMENT",
    "OTHER",
];

const pad = (n: number) => String(n).padStart(2, "0");

const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const monthOf = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const toDateInput = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return fmtDate(d);
};

const toDateTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

interface Row {
    id: string;
    date: string;
    dateLabel: string;
    month: string;
    category: string;
    description: string;
    amount: number;
}

const PRESETS: { label: string; range: () => { startDate: string; endDate: string } }[] = [
    {
        label: "Today",
        range: () => {
            const t = fmtDate(new Date());
            return { startDate: t, endDate: t };
        },
    },
    {
        label: "This Month",
        range: () => {
            const now = new Date();
            return {
                startDate: fmtDate(new Date(now.getFullYear(), now.getMonth(), 1)),
                endDate: fmtDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
            };
        },
    },
    {
        label: "Last Month",
        range: () => {
            const now = new Date();
            return {
                startDate: fmtDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
                endDate: fmtDate(new Date(now.getFullYear(), now.getMonth(), 0)),
            };
        },
    },
    {
        label: "This Year",
        range: () => {
            const now = new Date();
            return {
                startDate: fmtDate(new Date(now.getFullYear(), 0, 1)),
                endDate: fmtDate(new Date(now.getFullYear(), 11, 31)),
            };
        },
    },
    {
        label: "All Time",
        range: () => ({ startDate: "", endDate: "" }),
    },
];

export default function CashFlowReport() {
    const { showToast } = useToast();

    const [rows, setRows] = useState<Row[]>([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({
        startDate: "",
        endDate: "",
        category: "",
        search: "",
    });

    useEffect(() => {
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                setLoading(true);
                const res = await getManualCashEntries({
                    type: "IN",
                    category: filters.category || undefined,
                    startDate: filters.startDate || undefined,
                    endDate: filters.endDate || undefined,
                });
                if (cancelled) return;

                setRows(
                    res.entries.map((e) => ({
                        id: e.id,
                        date: e.date,
                        dateLabel: toDateTime(e.date),
                        month: monthOf(e.date),
                        category: e.category || "-",
                        description: e.description || "-",
                        amount: Number(e.amount || 0),
                    })),
                );
            } catch (error) {
                if (cancelled) return;
                console.error("Cash flow report load failed:", error);
                showToast("Failed to load cash flow report", "error");
                setRows([]);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.startDate, filters.endDate, filters.category]);

    const filtered = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter(
            (r) =>
                r.category.toLowerCase().includes(q) ||
                r.description.toLowerCase().includes(q),
        );
    }, [rows, filters.search]);

    const totalIn = filtered.reduce((sum, r) => sum + r.amount, 0);
    const count = filtered.length;
    const average = count ? totalIn / count : 0;
    const largest = filtered.reduce((max, r) => Math.max(max, r.amount), 0);

    const applyPreset = (preset: (typeof PRESETS)[number]) => {
        const range = preset.range();
        setFilters((f) => ({ ...f, startDate: range.startDate, endDate: range.endDate }));
    };

    const resetFilters = () => {
        setFilters({ startDate: "", endDate: "", category: "", search: "" });
    };

    const exportToExcel = () => {
        try {
            if (filtered.length === 0) {
                showToast("Nothing to export for the current filters", "error");
                return;
            }

            const excelData = filtered.map((row) => ({
                Date: toDateInput(row.date),
                Month: row.month,
                Category: row.category,
                Description: row.description,
                "Cash In (LKR)": row.amount,
            }));

            const ws = XLSX.utils.json_to_sheet(excelData);
            ws["!cols"] = [{ wch: 14 }, { wch: 12 }, { wch: 22 }, { wch: 40 }, { wch: 16 }];

            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Cash In");

            const summaryData = [
                { Metric: "Report", Value: "Cash Flow (Cash In)" },
                { Metric: "Entries", Value: count },
                { Metric: "Total Cash In (LKR)", Value: totalIn.toFixed(2) },
                { Metric: "Average Entry (LKR)", Value: average.toFixed(2) },
                { Metric: "Largest Entry (LKR)", Value: largest.toFixed(2) },
                { Metric: "Category", Value: filters.category || "All" },
                {
                    Metric: "Date Range",
                    Value: `${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                },
                { Metric: "Search", Value: filters.search || "-" },
                { Metric: "Generated On", Value: new Date().toLocaleString() },
            ];

            const summaryWs = XLSX.utils.json_to_sheet(summaryData);
            summaryWs["!cols"] = [{ wch: 28 }, { wch: 32 }];
            XLSX.utils.book_append_sheet(wb, summaryWs, "Summary");

            const filename = `Cash_Flow_Report_${new Date().toISOString().split("T")[0]}.xlsx`;
            XLSX.writeFile(wb, filename);
            showToast("Cash flow report exported successfully!", "success");
        } catch (error) {
            console.error("Export failed:", error);
            showToast("Failed to export cash flow report", "error");
        }
    };

    const exportToPDF = () => {
        try {
            if (filtered.length === 0) {
                showToast("Nothing to export for the current filters", "error");
                return;
            }

            exportReportPdf({
                title: "Cash Flow Report",
                subtitle: "Cash received (cash in) from the manual cash entries",
                meta: [
                    `Date range: ${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                    `Category: ${filters.category || "All"}`,
                ],
                summary: [
                    { label: "Total Cash In", value: lkr(totalIn) },
                    { label: "Entries", value: String(count) },
                    { label: "Average Entry", value: lkr(average) },
                    { label: "Largest Entry", value: lkr(largest) },
                ],
                columns: [
                    { header: "Date", key: "date", width: 120 },
                    { header: "Month", key: "month", width: 70 },
                    { header: "Category", key: "category", width: 130 },
                    { header: "Description", key: "description", width: 230 },
                    { header: "Cash In", key: "amount", width: 110, align: "right" },
                ],
                rows: filtered.map((row) => ({
                    date: toDateInput(row.date),
                    month: row.month,
                    category: row.category,
                    description: row.description,
                    amount: lkr(row.amount),
                })),
                totals: {
                    label: `Total (${filtered.length} entries)`,
                    cells: { amount: lkr(totalIn) },
                },
                filename: `Cash_Flow_Report_${new Date().toISOString().split("T")[0]}.pdf`,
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
                <h2 className="text-lg font-bold text-[#2A0D14]">Cash Flow Report</h2>
                <p className="text-xs text-black/40 mt-0.5">
                    Cash received (cash in) recorded in the manual cash entries
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-[#A80E33] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Total Cash In</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-white">LKR {totalIn.toFixed(2)}</p>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Entries</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">{count}</p>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Average Entry</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">LKR {average.toFixed(2)}</p>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Largest Entry</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">LKR {largest.toFixed(2)}</p>
                </div>
            </div>

            {/* Filters & Export */}
            <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4 space-y-3">
                <div className="flex flex-wrap gap-2">
                    {PRESETS.map((preset) => (
                        <button
                            key={preset.label}
                            onClick={() => applyPreset(preset)}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 transition"
                        >
                            {preset.label}
                        </button>
                    ))}
                </div>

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
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Category</label>
                        <select
                            value={filters.category}
                            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition bg-white"
                        >
                            <option value="">All Categories</option>
                            {IN_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Search</label>
                        <input
                            type="text"
                            placeholder="Category or description"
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
                    </div>
                </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap justify-end gap-2">
                <button
                    onClick={exportToPDF}
                    className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl font-medium text-[14px] cursor-pointer transition shadow-sm flex items-center gap-2"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                    PDF
                </button>
            </div>

            {/* Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-black/5 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Date</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Month</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Category</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Description</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Cash In</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                [...Array(5)].map((_, i) => (
                                    <tr key={i} className="border-b border-gray-100">
                                        <td colSpan={5} className="px-4 py-3">
                                            <div className="h-5 rounded bg-black/5 animate-pulse" />
                                        </td>
                                    </tr>
                                ))
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-4 py-10 text-center text-gray-400">
                                        No cash in entries found for the selected filters
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((row) => (
                                    <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{row.dateLabel}</td>
                                        <td className="px-4 py-3 text-gray-500 font-mono text-xs">{row.month}</td>
                                        <td className="px-4 py-3">
                                            <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#A80E33]/10 text-[#A80E33]">
                                                {row.category}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-gray-800">{row.description}</td>
                                        <td className="px-4 py-3 text-right font-mono text-[#A80E33] font-semibold">
                                            LKR {row.amount.toFixed(2)}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        {filtered.length > 0 && (
                            <tfoot className="bg-gray-50 border-t border-gray-200">
                                <tr>
                                    <td colSpan={4} className="px-4 py-3 text-right font-semibold text-gray-600">
                                        Total ({filtered.length} entries)
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono font-bold">
                                        LKR {totalIn.toFixed(2)}
                                    </td>
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </div>
        </div>
    );
}
