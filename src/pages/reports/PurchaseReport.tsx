// src/pages/reports/PurchaseReport.tsx
import { useEffect, useState } from "react";
import { useToast } from "../../store/toastStore";
import { getPurchaseReport } from "../../api/reportsApi";
import * as XLSX from "xlsx";
import { exportReportPdf } from "../../utils/reportPdf";
import { lkr } from "../../utils/money";

interface PurchaseItem {
    Id: string;
    InvoiceNumber: string;
    PurchaseDate: string;
    GrandTotal: number;
    PaidAmount: number;
    BalanceAmount: number;
    SupplierName: string;
    SupplierPhone: string;
    TotalItems: number;
    PurchaseNumber: string;
}

export default function PurchaseReport() {
    const [data, setData] = useState<PurchaseItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({ startDate: "", endDate: "" });
    const [filteredData, setFilteredData] = useState<PurchaseItem[]>([]);
    const { showToast } = useToast();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const res = await getPurchaseReport();
            setData(res);
            setFilteredData(res);
        } catch (error) {
            showToast("Failed to load purchase data", "error");
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = async () => {
        try {
            setLoading(true);
            const res = await getPurchaseReport({
                startDate: filters.startDate || undefined,
                endDate: filters.endDate || undefined,
            });
            setFilteredData(res);
        } catch (error) {
            showToast("Failed to apply filters", "error");
        } finally {
            setLoading(false);
        }
    };

    const resetFilters = () => {
        setFilters({ startDate: "", endDate: "" });
        setFilteredData(data);
    };

    // ✅ Export to Excel
    const exportToExcel = () => {
        try {
            // Prepare data for Excel
            const excelData = filteredData.map((item) => ({
                'Invoice Number': item.PurchaseNumber,
                'Supplier': item.SupplierName,
                'Phone': item.SupplierPhone || '-',
                'Date': new Date(item.PurchaseDate).toLocaleDateString(),
                'Total (LKR)': Number(item.GrandTotal),
                'Paid (LKR)': Number(item.PaidAmount),
                'Balance (LKR)': Number(item.BalanceAmount),
                'Items': item.TotalItems,
            }));

            // Create worksheet
            const ws = XLSX.utils.json_to_sheet(excelData);

            // Auto-size columns
            const colWidths = [
                { wch: 20 }, // Invoice Number
                { wch: 25 }, // Supplier
                { wch: 15 }, // Phone
                { wch: 15 }, // Date
                { wch: 18 }, // Total
                { wch: 18 }, // Paid
                { wch: 18 }, // Balance
                { wch: 10 }, // Items
            ];
            ws['!cols'] = colWidths;

            // Create workbook
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'Purchase Report');

            // Add summary sheet
            const summaryData = [
                { 'Metric': 'Total Purchases', 'Value': filteredData.length },
                { 'Metric': 'Total Amount', 'Value': filteredData.reduce((sum, item) => sum + Number(item.GrandTotal), 0).toFixed(2) },
                { 'Metric': 'Total Paid', 'Value': filteredData.reduce((sum, item) => sum + Number(item.PaidAmount), 0).toFixed(2) },
                { 'Metric': 'Total Balance', 'Value': filteredData.reduce((sum, item) => sum + Number(item.BalanceAmount), 0).toFixed(2) },
                { 'Metric': 'Filter Date Range', 'Value': `${filters.startDate || 'All'} to ${filters.endDate || 'All'}` },
                { 'Metric': 'Generated On', 'Value': new Date().toLocaleString() },
            ];

            const summaryWs = XLSX.utils.json_to_sheet(summaryData);
            const summaryColWidths = [
                { wch: 20 },
                { wch: 25 },
            ];
            summaryWs['!cols'] = summaryColWidths;
            XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

            // Generate filename
            const filename = `Purchase_Report_${new Date().toISOString().split('T')[0]}.xlsx`;

            // Save file
            XLSX.writeFile(wb, filename);
            showToast("Purchase report exported successfully!", "success");
        } catch (error) {
            console.error("Export failed:", error);
            showToast("Failed to export purchase report", "error");
        }
    };

    const exportToPDF = () => {
        try {
            exportReportPdf({
                title: "Purchase Report",
                subtitle: "Supplier purchases with paid and balance amounts",
                meta: [
                    `Date range: ${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                ],
                summary: [
                    { label: "Total Purchases", value: String(filteredData.length) },
                    { label: "Total Amount", value: lkr(totalAmount) },
                    { label: "Total Paid", value: lkr(totalPaid) },
                    { label: "Total Balance", value: lkr(totalBalance) },
                ],
                columns: [
                    { header: "Purchase No", key: "purchase", width: 95 },
                    { header: "Invoice No", key: "invoice", width: 95 },
                    { header: "Supplier", key: "supplier", width: 135 },
                    { header: "Phone", key: "phone", width: 80 },
                    { header: "Date", key: "date", width: 70 },
                    { header: "Total", key: "total", width: 90, align: "right" },
                    { header: "Paid", key: "paid", width: 90, align: "right" },
                    { header: "Balance", key: "balance", width: 90, align: "right" },
                    { header: "Items", key: "items", width: 45, align: "center" },
                ],
                rows: filteredData.map((item) => ({
                    purchase: item.PurchaseNumber,
                    invoice: item.InvoiceNumber,
                    supplier: item.SupplierName,
                    phone: item.SupplierPhone || "-",
                    date: new Date(item.PurchaseDate).toLocaleDateString("en-GB"),
                    total: lkr(item.GrandTotal),
                    paid: lkr(item.PaidAmount),
                    balance: lkr(item.BalanceAmount),
                    items: item.TotalItems,
                })),
                totals: {
                    label: `Total (${filteredData.length} purchases)`,
                    cells: {
                        total: lkr(totalAmount),
                        paid: lkr(totalPaid),
                        balance: lkr(totalBalance),
                    },
                },
                filename: `Purchase_Report_${new Date().toISOString().split("T")[0]}.pdf`,
            });
            showToast("PDF exported successfully!", "success");
        } catch (error) {
            console.error("PDF export failed:", error);
            showToast("Failed to export PDF", "error");
        }
    };

    const totalPurchases = filteredData.length;
    const totalAmount = filteredData.reduce((sum, item) => sum + Number(item.GrandTotal), 0);
    const totalPaid = filteredData.reduce((sum, item) => sum + Number(item.PaidAmount), 0);
    const totalBalance = filteredData.reduce((sum, item) => sum + Number(item.BalanceAmount), 0);

    if (loading) {
        return <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-12 rounded-xl bg-black/5 animate-pulse" />)}</div>;
    }

    return (
        <div className="space-y-4">
            {/* Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Purchases</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">{totalPurchases}</p>
                </div>
                <div className="bg-[#A80E33] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Total Amount</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-white">LKR {totalAmount.toFixed(2)}</p>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Paid</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-rose-600">LKR {totalPaid.toFixed(2)}</p>
                </div>
                <div className="bg-red-50 rounded-2xl p-4 shadow-sm border border-red-200">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Balance</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-red-600">LKR {totalBalance.toFixed(2)}</p>
                </div>
            </div>

            {/* Filters & Export */}
            <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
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
                    <div className="flex items-end gap-2 col-span-1 md:col-span-2">
                        <button
                            onClick={applyFilters}
                            className="flex-1 bg-[#A80E33] hover:bg-[#8A0B2A] text-white px-4 py-2 rounded-xl font-medium text-sm transition"
                        >
                            Apply Filters
                        </button>
                        <button
                            onClick={resetFilters}
                            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl font-medium text-sm transition"
                        >
                            Reset
                        </button>
                        <button
                            onClick={exportToExcel}
                            className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 rounded-xl font-medium text-sm transition shadow-sm flex items-center gap-2"
                        >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            Export Excel
                        </button>
                        <button
                            onClick={exportToPDF}
                            className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl font-medium text-sm transition shadow-sm flex items-center gap-2"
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
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Purchase Number</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Invoice Number</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Supplier</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Phone</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Date</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Total</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Paid</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Balance</th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-600">Items</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-10 text-center text-gray-400">No purchases found</td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr key={item.Id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{item.PurchaseNumber}</td>
                                        <td className="px-4 py-3 text-gray-800">{item.InvoiceNumber}</td>
                                        <td className="px-4 py-3 text-gray-800">{item.SupplierName}</td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.SupplierPhone || "-"}</td>
                                        <td className="px-4 py-3 text-gray-500">{new Date(item.PurchaseDate).toLocaleDateString()}</td>
                                        <td className="px-4 py-3 text-right font-mono">LKR {Number(item.GrandTotal).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-right font-mono text-rose-600">LKR {Number(item.PaidAmount).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-right font-mono text-red-600">LKR {Number(item.BalanceAmount).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-center font-mono">{item.TotalItems}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}