// src/pages/CashDashboard.tsx
import { useEffect, useState } from "react";
import {
    getDailyCash,
    addManualCash,
    getManualCashEntries,
    createManualCashEntry,
    deleteManualCashEntry,
    type ManualEntry,
} from "../api/cashDashboard";

type Tab = "daily" | "manual";

const inCategories = [
    "OPENING_CASH",
    "OWNER_INVESTMENT",
    "BANK_WITHDRAWAL",
    "LOAN",
    "OTHER_INCOME",
    "CASH_ADJUSTMENT",
    "OTHER",
];

const outCategories = [
    "PETTY_CASH",
    "OFFICE_EXPENSE",
    "TRANSPORT",
    "FUEL",
    "SALARY",
    "BANK_DEPOSIT",
    "CASH_ADJUSTMENT",
    "OTHER_EXPENSE",
];

export default function CashDashboard() {
    // ================= TABS =================
    const [tab, setTab] = useState<Tab>("daily");

    // ================= DAILY STATE =================
    const [date, setDate] = useState(
        new Date().toISOString().split("T")[0]
    );
    const [data, setData] = useState<any>(null);
    const [entries, setEntries] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);

    // ================= MANUAL STATE =================
    const [manualEntries, setManualEntries] = useState<ManualEntry[]>([]);
    const [manualTotals, setManualTotals] = useState<any>(null);
    const [manualLoading, setManualLoading] = useState(false);

    // Manual filters
    const [mType, setMType] = useState<"ALL" | "IN" | "OUT">("ALL");
    const [mCategory, setMCategory] = useState("ALL");
    const [mStart, setMStart] = useState("");
    const [mEnd, setMEnd] = useState("");
    const [mSearch, setMSearch] = useState("");

    // ================= MODAL STATE =================
    const [showModal, setShowModal] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        type: "IN" as "IN" | "OUT",
        amount: 0,
        category: "OPENING_CASH",
        description: "",
    });

    // ================= EFFECTS =================
    useEffect(() => {
        if (tab === "daily") loadData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [date, tab]);

    useEffect(() => {
        if (tab === "manual") loadManual();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, mType, mCategory, mStart, mEnd]);

    // ================= LOADERS =================
    const loadData = async () => {
        try {
            setLoading(true);
            const res = await getDailyCash(date);
            console.log("API RESPONSE:", res);
            setData(res);
            setEntries(res?.entries ?? []);
        } catch (err) {
            console.error(err);
            setData(null);
            setEntries([]);
        } finally {
            setLoading(false);
        }
    };

    const loadManual = async () => {
        try {
            setManualLoading(true);
            const res = await getManualCashEntries({
                type: mType === "ALL" ? undefined : mType,
                category: mCategory === "ALL" ? undefined : mCategory,
                startDate: mStart || undefined,
                endDate: mEnd || undefined,
            });
            setManualEntries(res.entries);
            setManualTotals(res.totals);
        } catch (err) {
            console.error(err);
            setManualEntries([]);
            setManualTotals(null);
        } finally {
            setManualLoading(false);
        }
    };

    // ================= SAVE =================
    const handleSave = async () => {
        if (form.amount <= 0) {
            alert("Enter a valid amount.");
            return;
        }

        if (tab === "manual" && !form.description.trim()) {
            alert("Description is required for manual entries.");
            return;
        }

        try {
            setSaving(true);

            if (tab === "manual") {
                // New dedicated table
                await createManualCashEntry({
                    type: form.type,
                    amount: form.amount,
                    category: form.category,
                    description: form.description.trim(),
                });
            } else {
                // Existing CashLedgerEntries flow
                await addManualCash(form);
            }

            setShowModal(false);
            setForm({
                type: "IN",
                amount: 0,
                category: "OPENING_CASH",
                description: "",
            });

            if (tab === "daily") await loadData();
            else await loadManual();
        } catch (err) {
            console.error(err);
            alert("Failed to save cash entry.");
        } finally {
            setSaving(false);
        }
    };

    // ================= DELETE MANUAL =================
    const handleDeleteManual = async (id: string) => {
        if (!confirm("Delete this manual entry?")) return;

        try {
            await deleteManualCashEntry(id);
            await loadManual();
        } catch (err: any) {
            alert(
                err?.response?.data?.message || "Failed to delete entry"
            );
        }
    };

    // ================= DAILY METRICS =================
    const totalIn = data?.totalIn ?? 0;
    const totalOut = data?.totalOut ?? 0;
    const cashSales = data?.cashSales ?? 0;
    const cardSales = data?.cardSales ?? 0;
    const creditSales = data?.creditSales ?? 0;
    const grandTotal = data?.grandTotal ?? 0;

    // ================= MANUAL SEARCH FILTER =================
    const filteredManual = manualEntries.filter((e) => {
        if (!mSearch.trim()) return true;
        const q = mSearch.toLowerCase();
        return (
            e.description.toLowerCase().includes(q) ||
            e.category.toLowerCase().includes(q)
        );
    });

    return (
        <div className="min-h-screen bg-[#F9EFEE] p-4 md:p-6 font-sans text-[#2A0D14]">
            <div className="max-w-6xl mx-auto space-y-5">
                {/* HEADER */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h1 className="text-2xl font-bold">Cash Dashboard</h1>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setShowModal(true)}
                            className="bg-[#A80E33] text-white px-4 py-2.5 rounded-xl text-sm font-medium shadow-sm hover:opacity-90 transition"
                        >
                            + Manual Entry
                        </button>
                        {tab === "daily" && (
                            <input
                                type="date"
                                value={date}
                                onChange={(e) => setDate(e.target.value)}
                                className="border border-black/10 bg-white shadow-sm px-3 py-2.5 rounded-xl cursor-pointer text-[14px] outline-none"
                            />
                        )}
                    </div>
                </div>

                {/* TABS */}
                <div className="flex bg-white border border-black/5 rounded-xl p-1 w-fit shadow-sm">
                    <button
                        onClick={() => setTab("daily")}
                        className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${tab === "daily"
                                ? "bg-[#2A0D14] text-white"
                                : "text-black/50 hover:text-black/70"
                            }`}
                    >
                        Daily View
                    </button>
                    <button
                        onClick={() => setTab("manual")}
                        className={`px-4 py-2 rounded-lg text-sm font-medium cursor-pointer transition ${tab === "manual"
                                ? "bg-[#2A0D14] text-white"
                                : "text-black/50 hover:text-black/70"
                            }`}
                    >
                        Manual Entries
                    </button>
                </div>

                {/* ================= DAILY TAB ================= */}
                {tab === "daily" && (
                    <>
                        {/* Summary cards */}
                        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-[#A80E33]" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Cash Ledger In
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-[#A80E33]">
                                    Rs {totalIn}
                                </p>
                            </div>

                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-red-500" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Cash Ledger Out
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-red-600">
                                    Rs {totalOut}
                                </p>
                            </div>

                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-rose-500" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    POS Cash Sales
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-rose-600">
                                    Rs {cashSales}
                                </p>
                            </div>

                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-purple-500" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Card Sales
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-purple-600">
                                    Rs {cardSales}
                                </p>
                            </div>

                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-amber-500" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Credit Sales
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-amber-600">
                                    Rs {creditSales}
                                </p>
                            </div>

                            <div className="p-4 bg-[#1A0B11] rounded-2xl shadow-sm">
                                <p className="text-[11px] font-semibold tracking-widest text-white/40 uppercase">
                                    Grand Total
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-[#E9C46A]">
                                    Rs {grandTotal}
                                </p>
                            </div>
                        </div>

                        {/* Daily entries table */}
                        <div className="overflow-x-auto bg-white rounded-2xl shadow-sm border border-black/5">
                            <table className="min-w-full border-collapse text-[13px]">
                                <thead>
                                    <tr className="text-left text-black/40 border-b border-black/5">
                                        <th className="p-4 font-semibold text-[11px] uppercase tracking-widest">
                                            Type
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Amount
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Category
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Description
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest pr-4">
                                            Date
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="text-center p-8 text-black/30"
                                            >
                                                Loading...
                                            </td>
                                        </tr>
                                    ) : entries.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
                                                className="text-center p-10 text-black/30"
                                            >
                                                No cash entries found
                                            </td>
                                        </tr>
                                    ) : (
                                        entries.map((item, index) => (
                                            <tr
                                                key={item.id ?? index}
                                                className="border-b border-black/5 last:border-0 hover:bg-[#FDF7F5] transition"
                                            >
                                                <td className="p-4">
                                                    <span
                                                        className={`text-[10px] font-semibold tracking-wide uppercase px-2 py-1 rounded-full ${item.type === "IN"
                                                                ? "bg-[#A80E33]/10 text-[#A80E33]"
                                                                : "bg-red-50 text-red-600"
                                                            }`}
                                                    >
                                                        {item.type}
                                                    </span>
                                                </td>
                                                <td
                                                    className={`font-mono font-semibold ${item.type === "IN"
                                                            ? "text-[#A80E33]"
                                                            : "text-red-600"
                                                        }`}
                                                >
                                                    {item.type === "IN"
                                                        ? "+"
                                                        : "-"}{" "}
                                                    Rs {item.amount}
                                                </td>
                                                <td className="text-black/60">
                                                    {(item as any).category ??
                                                        "-"}
                                                </td>
                                                <td className="text-black/60">
                                                    {item.description ?? "-"}
                                                </td>
                                                <td className="text-[12px] text-black/40 pr-4">
                                                    {new Date(
                                                        item.date
                                                    ).toLocaleString()}
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </>
                )}

                {/* ================= MANUAL ENTRIES TAB ================= */}
                {tab === "manual" && (
                    <>
                        {/* Summary cards */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-[#A80E33]" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Total In
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-[#A80E33]">
                                    Rs{" "}
                                    {(
                                        manualTotals?.allTimeIn ?? 0
                                    ).toLocaleString()}
                                </p>
                                <p className="text-[11px] text-black/30 mt-0.5">
                                    All time
                                </p>
                            </div>

                            <div className="p-4 bg-white rounded-2xl shadow-sm border border-black/5 relative overflow-hidden">
                                <div className="absolute left-0 top-0 h-full w-1 bg-red-500" />
                                <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                                    Total Out
                                </p>
                                <p className="text-2xl font-mono font-bold mt-1 text-red-600">
                                    Rs{" "}
                                    {(
                                        manualTotals?.allTimeOut ?? 0
                                    ).toLocaleString()}
                                </p>
                                <p className="text-[11px] text-black/30 mt-0.5">
                                    All time
                                </p>
                            </div>

                            <div className="p-4 bg-[#1A0B11] rounded-2xl shadow-sm">
                                <p className="text-[11px] font-semibold tracking-widest text-white/40 uppercase">
                                    Current Balance
                                </p>
                                <p
                                    className={`text-2xl font-mono font-bold mt-1 ${(manualTotals?.allTimeBalance ?? 0) >= 0
                                            ? "text-[#E9C46A]"
                                            : "text-[#FF8E8E]"
                                        }`}
                                >
                                    Rs{" "}
                                    {(
                                        manualTotals?.allTimeBalance ?? 0
                                    ).toLocaleString()}
                                </p>
                                <p className="text-[11px] text-white/30 mt-0.5">
                                    All time net
                                </p>
                            </div>
                        </div>

                        {/* Filters */}
                        <div className="bg-white border border-black/5 rounded-2xl p-4 shadow-sm space-y-3">
                            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                                <div>
                                    <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                        Search
                                    </label>
                                    <input
                                        type="text"
                                        value={mSearch}
                                        onChange={(e) =>
                                            setMSearch(e.target.value)
                                        }
                                        placeholder="Description or category…"
                                        className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    />
                                </div>

                                <div>
                                    <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                        Type
                                    </label>
                                    <select
                                        value={mType}
                                        onChange={(e) =>
                                            setMType(
                                                e.target.value as
                                                | "ALL"
                                                | "IN"
                                                | "OUT"
                                            )
                                        }
                                        className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    >
                                        <option value="ALL">All</option>
                                        <option value="IN">Cash In</option>
                                        <option value="OUT">Cash Out</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                        Category
                                    </label>
                                    <select
                                        value={mCategory}
                                        onChange={(e) =>
                                            setMCategory(e.target.value)
                                        }
                                        className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    >
                                        <option value="ALL">
                                            All Categories
                                        </option>
                                        {[
                                            ...inCategories,
                                            ...outCategories,
                                        ]
                                            .filter(
                                                (c, i, arr) =>
                                                    arr.indexOf(c) === i
                                            )
                                            .map((c) => (
                                                <option key={c} value={c}>
                                                    {c}
                                                </option>
                                            ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                        From
                                    </label>
                                    <input
                                        type="date"
                                        value={mStart}
                                        onChange={(e) =>
                                            setMStart(e.target.value)
                                        }
                                        className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    />
                                </div>

                                <div>
                                    <label className="text-[11px] font-semibold text-black/50 uppercase tracking-widest block mb-1">
                                        To
                                    </label>
                                    <input
                                        type="date"
                                        value={mEnd}
                                        onChange={(e) =>
                                            setMEnd(e.target.value)
                                        }
                                        className="w-full border border-black/10 rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button
                                    onClick={() => {
                                        setMType("ALL");
                                        setMCategory("ALL");
                                        setMStart("");
                                        setMEnd("");
                                        setMSearch("");
                                    }}
                                    className="px-4 py-2 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[13px] transition"
                                >
                                    Reset Filters
                                </button>
                            </div>
                        </div>

                        {/* Table */}
                        <div className="overflow-x-auto bg-white rounded-2xl shadow-sm border border-black/5">
                            <table className="min-w-full border-collapse text-[13px]">
                                <thead>
                                    <tr className="text-left text-black/40 border-b border-black/5">
                                        <th className="p-4 font-semibold text-[11px] uppercase tracking-widest">
                                            Date
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Type
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Category
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest">
                                            Description
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest text-right">
                                            Amount
                                        </th>
                                        <th className="font-semibold text-[11px] uppercase tracking-widest text-right">
                                            Running Balance
                                        </th>
                                        <th className="w-10"></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {manualLoading ? (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="text-center p-8 text-black/30"
                                            >
                                                Loading...
                                            </td>
                                        </tr>
                                    ) : filteredManual.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="text-center p-10 text-black/30"
                                            >
                                                No manual entries yet
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredManual.map((item) => (
                                            <tr
                                                key={item.id}
                                                className="border-b border-black/5 last:border-0 hover:bg-[#FDF7F5] transition"
                                            >
                                                <td className="p-4 text-[12px] text-black/60">
                                                    {new Date(
                                                        item.date
                                                    ).toLocaleString(
                                                        "en-GB",
                                                        {
                                                            day: "2-digit",
                                                            month: "short",
                                                            year: "numeric",
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        }
                                                    )}
                                                </td>
                                                <td>
                                                    <span
                                                        className={`text-[10px] font-semibold tracking-wide uppercase px-2 py-1 rounded-full ${item.type === "IN"
                                                                ? "bg-[#A80E33]/10 text-[#A80E33]"
                                                                : "bg-red-50 text-red-600"
                                                            }`}
                                                    >
                                                        {item.type}
                                                    </span>
                                                </td>
                                                <td className="text-[12px] text-black/60 font-mono">
                                                    {item.category}
                                                </td>
                                                <td className="text-[12px] text-black/70">
                                                    {item.description}
                                                </td>
                                                <td
                                                    className={`text-right font-mono font-semibold ${item.type === "IN"
                                                            ? "text-[#A80E33]"
                                                            : "text-red-600"
                                                        }`}
                                                >
                                                    {item.type === "IN"
                                                        ? "+"
                                                        : "−"}{" "}
                                                    {item.amount.toLocaleString()}
                                                </td>
                                                <td
                                                    className={`text-right font-mono font-semibold ${item.runningBalance >= 0
                                                            ? "text-black"
                                                            : "text-red-600"
                                                        }`}
                                                >
                                                    Rs{" "}
                                                    {item.runningBalance.toLocaleString()}
                                                </td>
                                                <td className="pr-2">
                                                    <button
                                                        onClick={() =>
                                                            handleDeleteManual(
                                                                item.id
                                                            )
                                                        }
                                                        className="text-red-400 hover:text-red-600 text-sm"
                                                        title="Delete"
                                                    >
                                                        ✕
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                                {filteredManual.length > 0 && manualTotals && (
                                    <tfoot className="bg-gray-100 border-t-2 border-black/10">
                                        <tr>
                                            <td
                                                colSpan={4}
                                                className="p-4 font-bold text-[12px] uppercase tracking-wider text-black/60"
                                            >
                                                Filtered Totals (
                                                {filteredManual.length}{" "}
                                                entries)
                                            </td>
                                            <td className="text-right font-mono font-bold">
                                                <span className="text-rose-700">
                                                    +
                                                    {manualTotals.filteredIn.toLocaleString()}
                                                </span>
                                                <br />
                                                <span className="text-red-700">
                                                    −
                                                    {manualTotals.filteredOut.toLocaleString()}
                                                </span>
                                            </td>
                                            <td className="text-right font-mono font-bold">
                                                Rs{" "}
                                                {manualTotals.filteredBalance.toLocaleString()}
                                            </td>
                                            <td></td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                    </>
                )}

                {/* ================= MODAL ================= */}
                {showModal && (
                    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 p-4">
                        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5 space-y-4">
                            <div className="flex justify-between items-center">
                                <h2 className="text-lg font-bold">
                                    {tab === "manual"
                                        ? "Manual Cash Entry"
                                        : "Manual Cash Entry"}
                                </h2>
                                <button
                                    onClick={() => setShowModal(false)}
                                    className="text-black/40 hover:text-black"
                                >
                                    ✕
                                </button>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-black/40 uppercase">
                                    Type
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                                    <button
                                        onClick={() =>
                                            setForm({
                                                ...form,
                                                type: "IN",
                                                category: "OPENING_CASH",
                                            })
                                        }
                                        className={`py-2 rounded-xl text-sm font-medium border ${form.type === "IN"
                                                ? "bg-[#A80E33] text-white"
                                                : "bg-white"
                                            }`}
                                    >
                                        Cash In
                                    </button>
                                    <button
                                        onClick={() =>
                                            setForm({
                                                ...form,
                                                type: "OUT",
                                                category: "PETTY_CASH",
                                            })
                                        }
                                        className={`py-2 rounded-xl text-sm font-medium border ${form.type === "OUT"
                                                ? "bg-red-600 text-white"
                                                : "bg-white"
                                            }`}
                                    >
                                        Cash Out
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-black/40 uppercase">
                                    Amount
                                </label>
                                <input
                                    type="number"
                                    value={form.amount}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            amount: Number(e.target.value),
                                        })
                                    }
                                    className="mt-2 w-full border border-black/10 rounded-xl px-3 py-2.5 outline-none"
                                    placeholder="Enter amount"
                                />
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-black/40 uppercase">
                                    Category
                                </label>
                                <select
                                    value={form.category}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            category: e.target.value,
                                        })
                                    }
                                    className="mt-2 w-full border border-black/10 rounded-xl px-3 py-2.5"
                                >
                                    {(form.type === "IN"
                                        ? inCategories
                                        : outCategories
                                    ).map((c) => (
                                        <option key={c} value={c}>
                                            {c}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="text-xs font-semibold text-black/40 uppercase">
                                    Description
                                    {tab === "manual" ? " *" : ""}
                                </label>
                                <textarea
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            description: e.target.value,
                                        })
                                    }
                                    rows={3}
                                    className="mt-2 w-full border border-black/10 rounded-xl px-3 py-2.5 resize-none"
                                    placeholder={
                                        tab === "manual"
                                            ? "Required — explain the entry"
                                            : "Example: Opening cash for the day"
                                    }
                                />
                            </div>

                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="w-full bg-[#2A0D14] text-white rounded-xl py-3 text-sm font-medium disabled:opacity-50"
                            >
                                {saving ? "Saving..." : "Save Entry"}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}