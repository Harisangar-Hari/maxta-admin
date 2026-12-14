// src/pages/reports/SalesReport.tsx
import { useEffect, useState } from "react";
import { useToast } from "../../store/toastStore";
import { getSalesReport, exportSalesToExcel } from "../../api/reportsApi";
import { getCreditCustomers } from "../../api/customerApi";
import { exportReportPdf } from "../../utils/reportPdf";
import { lkr } from "../../utils/money";

interface SaleItem {
    Id: string;
    InvoiceNumber: string;
    TotalAmount: number;
    PaidAmount: number;
    BalanceAmount: number;
    PaymentMode: string;
    IsCreditSale: boolean;
    CreatedAt: string;
    CustomerName: string;
    CustomerPhone: string;
    CustomerId?: string;
    TotalItems: number;
}

interface Customer {
    id: string;
    name: string;
    phone: string;
}

export default function SalesReport() {
    const [data, setData] = useState<SaleItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [filters, setFilters] = useState({
        startDate: "",
        endDate: "",
        paymentMode: "",
        customerId: "",
        includeCancelled: true,
    });
    const [filteredData, setFilteredData] = useState<SaleItem[]>([]);
    const { showToast } = useToast();

    useEffect(() => {
        loadData();
        loadCustomers();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const res = await getSalesReport();
            setData(res);
            setFilteredData(res);
        } catch (error) {
            showToast("Failed to load sales data", "error");
        } finally {
            setLoading(false);
        }
    };

    const loadCustomers = async () => {
        try {
            const res = await getCreditCustomers();
            // Test customers never appear in a report filter.
            setCustomers((res || []).filter((c: any) => !c.isTestCustomer));
        } catch (error) {
            console.error("Failed to load customers:", error);
        }
    };

    const applyFilters = async () => {
        try {
            setLoading(true);
            const res = await getSalesReport({
                startDate: filters.startDate || undefined,
                endDate: filters.endDate || undefined,
                paymentMode: filters.paymentMode || undefined,
            });

            // ✅ Filter by customer locally
            let filtered = res;
            if (filters.customerId) {
                filtered = res.filter((item: SaleItem) => item.CustomerId === filters.customerId);
            }

            setFilteredData(filtered);
        } catch (error) {
            showToast("Failed to apply filters", "error");
        } finally {
            setLoading(false);
        }
    };

    const resetFilters = () => {
        setFilters({ startDate: "", endDate: "", paymentMode: "", customerId: "", includeCancelled: false });
        setFilteredData(data);
    };

    const handleExportExcel = async () => {
        try {
            await exportSalesToExcel({
                startDate: filters.startDate || undefined,
                endDate: filters.endDate || undefined,
                paymentMode: filters.paymentMode || undefined,
            });
            showToast("Excel exported successfully!", "success");
        } catch (error) {
            showToast("Failed to export Excel", "error");
        }
    };

    const handleExportPDF = () => {
        try {
            exportReportPdf({
                title: "Sales Report",
                subtitle: "Sales invoices with paid and balance amounts",
                meta: [
                    `Date range: ${filters.startDate || "All"} to ${filters.endDate || "All"}`,
                    `Payment mode: ${filters.paymentMode ? filters.paymentMode.toUpperCase() : "All"}`,
                ],
                summary: [
                    { label: "Total Sales", value: String(filteredData.length) },
                    { label: "Total Amount", value: lkr(totalAmount) },
                    { label: "Total Paid", value: lkr(totalPaid) },
                    { label: "Total Balance", value: lkr(totalBalance) },
                ],
                columns: [
                    { header: "Invoice", key: "invoice", width: 110 },
                    { header: "Customer", key: "customer", width: 150 },
                    { header: "Phone", key: "phone", width: 85 },
                    { header: "Date", key: "date", width: 70 },
                    { header: "Total", key: "total", width: 95, align: "right" },
                    { header: "Paid", key: "paid", width: 95, align: "right" },
                    { header: "Balance", key: "balance", width: 95, align: "right" },
                    { header: "Payment", key: "payment", width: 70, align: "center" },
                ],
                rows: filteredData.map((item) => ({
                    invoice: item.InvoiceNumber,
                    customer: item.CustomerName,
                    phone: item.CustomerPhone || "-",
                    date: new Date(item.CreatedAt).toLocaleDateString("en-GB"),
                    total: lkr(item.TotalAmount),
                    paid: lkr(item.PaidAmount),
                    balance: lkr(item.BalanceAmount),
                    payment: (item.PaymentMode || "").toUpperCase(),
                })),
                totals: {
                    label: `Total (${filteredData.length} sales)`,
                    cells: {
                        total: lkr(totalAmount),
                        paid: lkr(totalPaid),
                        balance: lkr(totalBalance),
                    },
                },
                filename: `Sales_Report_${new Date().toISOString().split("T")[0]}.pdf`,
            });
            showToast("PDF exported successfully!", "success");
        } catch (error) {
            console.error("PDF export failed:", error);
            showToast("Failed to export PDF", "error");
        }
    };

    // ✅ Get selected customer name for display
    const selectedCustomer = customers.find(c => c.id === filters.customerId);

    const totalSales = filteredData.length;
    const totalAmount = filteredData.reduce((sum, item) => sum + Number(item.TotalAmount), 0);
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
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Sales</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">{totalSales}</p>
                </div>
                <div className="bg-[#A80E33] rounded-2xl p-4 shadow-sm">
                    <p className="text-[11px] font-semibold tracking-widest text-white/60 uppercase">Total Amount</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-white">LKR {totalAmount.toFixed(2)}</p>
                </div>
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-4">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Paid</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words">LKR {totalPaid.toFixed(2)}</p>
                </div>
                <div className="bg-red-50 rounded-2xl p-4 shadow-sm border border-red-200">
                    <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">Total Balance</p>
                    <p className="text-lg sm:text-2xl font-bold mt-1 leading-tight break-words text-red-600">LKR {totalBalance.toFixed(2)}</p>
                </div>
            </div>

            {/* ✅ Customer Filter Badge */}
            {selectedCustomer && (
                <div className="flex items-center gap-2 bg-purple-50 border border-purple-200 rounded-xl px-4 py-2">
                    <span className="text-sm text-purple-700">
                        Filtering by customer: <strong>{selectedCustomer.name}</strong> ({selectedCustomer.phone})
                    </span>
                    <button
                        onClick={() => {
                            setFilters({ ...filters, customerId: "" });
                            applyFilters();
                        }}
                        className="ml-auto text-purple-600 hover:text-purple-800 text-sm font-medium"
                    >
                        ✕ Clear
                    </button>
                </div>
            )}

            {/* Filters */}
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
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Payment Mode</label>
                        <select
                            value={filters.paymentMode}
                            onChange={(e) => setFilters({ ...filters, paymentMode: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition bg-white"
                        >
                            <option value="">All</option>
                            <option value="cash">Cash</option>
                            <option value="card">Card</option>
                            <option value="credit">Credit</option>
                        </select>
                    </div>
                    <div>
                        <label className="text-xs font-semibold text-gray-600 block mb-1">Customer</label>
                        <select
                            value={filters.customerId}
                            onChange={(e) => setFilters({ ...filters, customerId: e.target.value })}
                            className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition bg-white"
                        >
                            <option value="">All Customers</option>
                            {customers.map((customer) => (
                                <option key={customer.id} value={customer.id}>
                                    {customer.name} ({customer.phone})
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex items-end gap-2">
                        <button
                            onClick={applyFilters}
                            className="flex-1 bg-[#A80E33] hover:bg-[#8A0B2A] text-white px-4 py-2 rounded-xl font-medium text-sm transition"
                        >
                            Apply
                        </button>
                        <button
                            onClick={resetFilters}
                            className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl font-medium text-sm transition"
                        >
                            Reset
                        </button>
                    </div>
                </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap justify-end gap-2">
                <button
                    onClick={handleExportExcel}
                    className="bg-rose-600 hover:bg-rose-700 text-white px-4 py-2.5 rounded-xl font-medium text-[14px] cursor-pointer transition shadow-sm flex items-center gap-2"
                >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                    Export Excel
                </button>
                <button
                    onClick={handleExportPDF}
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
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Invoice</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Customer</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Phone</th>
                                <th className="px-4 py-3 text-left font-semibold text-gray-600">Date</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Total</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Paid</th>
                                <th className="px-4 py-3 text-right font-semibold text-gray-600">Balance</th>
                                <th className="px-4 py-3 text-center font-semibold text-gray-600">Payment</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredData.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-10 text-center text-gray-400">No sales found</td>
                                </tr>
                            ) : (
                                filteredData.map((item) => (
                                    <tr key={item.Id} className="border-b border-gray-100 hover:bg-gray-50 transition">
                                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{item.InvoiceNumber}</td>
                                        <td className="px-4 py-3 text-gray-800">{item.CustomerName}</td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.CustomerPhone || "-"}</td>
                                        <td className="px-4 py-3 text-gray-500">{new Date(item.CreatedAt).toLocaleDateString()}</td>
                                        <td className="px-4 py-3 text-right font-mono">LKR {Number(item.TotalAmount).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-right font-mono text-rose-600">LKR {Number(item.PaidAmount).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-right font-mono text-red-600">LKR {Number(item.BalanceAmount).toFixed(2)}</td>
                                        <td className="px-4 py-3 text-center">
                                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${item.PaymentMode === "credit"
                                                    ? "bg-purple-100 text-purple-800"
                                                    : item.PaymentMode === "cash"
                                                        ? "bg-rose-100 text-rose-800"
                                                        : "bg-purple-100 text-purple-800"
                                                }`}>
                                                {item.PaymentMode.toUpperCase()}
                                            </span>
                                        </td>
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