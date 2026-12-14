//src/pages/CreditCustomers.tsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    getCreditCustomers,
    createCustomer,
    updateCustomer,
    deleteCustomer,
    getCustomerById
} from "../api/customerApi";

interface CustomerCredit {
    id: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    country?: string;
    companyName?: string;
    customerType: string;
    creditLimit: number;
    creditBalance: number;
    availableCredit: number;
    postalCode: string;
    isActive: boolean;
    isBlocked: boolean;
    totalPurchases: number;
    totalPaid: number;
    totalBalance: number;
    activeCreditSales: number;
    loyaltyPoints: number;
    loyaltyTier: string;
    totalInvoices: number;
}

export default function CreditCustomers() {
    const [customers, setCustomers] = useState<CustomerCredit[]>([]);
    const [loading, setLoading] = useState(true);

    const [search, setSearch] = useState("");
    const [showModal, setShowModal] = useState(false);
    const [showFilterModal, setShowFilterModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState<CustomerCredit | null>(null);

    // Form state for creating/editing customer
    const [formData, setFormData] = useState({
        name: "",
        phone: "",
        email: "",
        address: "",
        deliveryAddress: "",
        billingAddress: "",
        city: "",
        state: "jaffna",
        postalCode: "40000",
        country: "Srilanka",
        alternativePhone: "",
        companyName: "",
        taxNumber: "",
        customerType: "RETAIL",
        creditLimit: 0,
        paymentTerms: "Due on receipt",
        notes: "",
    });

    // Filter states
    const [view, setView] = useState<"all" | "credit" | "blocked">("all");
    const [customerTypeFilter, setCustomerTypeFilter] = useState<string>("ALL");
    const [minCreditLimit, setMinCreditLimit] = useState<number>(0);



    const [deleteTarget, setDeleteTarget] = useState<CustomerCredit | null>(null);
    const [deleteConfirmText, setDeleteConfirmText] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [deleteDetails, setDeleteDetails] = useState<{
        sales: number;
        ledgerEntries: number;
        payments: number;
    } | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);

    const navigate = useNavigate();

    useEffect(() => {
        load();
    }, []);

    const load = async () => {
        try {
            setLoading(true);
            const data = await getCreditCustomers();
            setCustomers(data || []);
        } catch {
            alert("Failed to load customers");
        } finally {
            setLoading(false);
        }
    };


    const openDeleteModal = async (customer: CustomerCredit) => {
        setDeleteTarget(customer);
        setDeleteConfirmText("");
        setDeleteDetails(null);
        setLoadingDetails(true);

        try {
            const full = await getCustomerById(customer.id);

            // Full customer detail returns Sales array; ledger entries via the API wrapper
            const salesCount = full.sales?.length || 0;
            const ledgerCount = full.recentLedgerEntries?.length || 0;

            // Quotations not available from getCustomerById — we'll show as unknown
            setDeleteDetails({
                sales: salesCount,
                ledgerEntries: ledgerCount,
                payments: 0,
            });
        } catch (err) {
            console.error("Failed to fetch customer details", err);
            setDeleteDetails({ sales: 0, ledgerEntries: 0, payments: 0 });
        } finally {
            setLoadingDetails(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;

        if (deleteConfirmText.trim() !== deleteTarget.name) {
            alert("Customer name does not match. Please type it exactly.");
            return;
        }

        try {
            setDeleting(true);
            const result = await deleteCustomer(deleteTarget.id);

            alert(
                `Customer "${deleteTarget.name}" deleted.\n\n` +
                `Records removed:\n` +
                `• ${result?.deleted?.sales ?? 0} sales\n` +
                `• ${result?.deleted?.payments ?? 0} payments\n` +
                `• ${result?.deleted?.ledgerEntries ?? 0} ledger entries\n`
            );

            setDeleteTarget(null);
            setDeleteConfirmText("");
            setDeleteDetails(null);
            await load();
        } catch (error: any) {
            alert(
                error?.response?.data?.message ||
                error?.message ||
                "Failed to delete customer"
            );
        } finally {
            setDeleting(false);
        }
    };



    // Filter customers
    const filteredCustomers = customers.filter((c) => {
        const q = search.toLowerCase();

        // Search filter
        const matchesSearch =
            c.name.toLowerCase().includes(q) ||
            c.phone.includes(search) ||
            (c.email && c.email.toLowerCase().includes(q)) ||
            (c.companyName && c.companyName.toLowerCase().includes(q));

        // View filter
        const matchesView =
            view === "all"
                ? true
                : view === "credit"
                    ? c.totalBalance > 0
                    : c.isBlocked;

        // Customer type filter
        const matchesType =
            customerTypeFilter === "ALL" || c.customerType === customerTypeFilter;

        // Credit limit filter
        const matchesCreditLimit = c.creditLimit >= minCreditLimit;

        return matchesSearch && matchesView && matchesType && matchesCreditLimit;
    });

    // Statistics
    const totalCustomers = customers.length;
    const activeCustomers = customers.filter(c => c.isActive).length;
    const blockedCustomers = customers.filter(c => c.isBlocked).length;
    const customersWithOutstanding = customers.filter(c => c.totalBalance > 0).length;
    const totalOutstanding = customers.reduce(
        (sum, c) => sum + (c.totalBalance || 0),
        0
    );
    const totalCreditLimit = customers.reduce(
        (sum, c) => sum + (c.creditLimit || 0),
        0
    );

    // ✅ Open create modal
    const openCreateModal = () => {
        setEditingCustomer(null);
        setFormData({
            name: "",
            phone: "",
            email: "",
            address: "",
            deliveryAddress: "",
            billingAddress: "",
            city: "",
            state: "jaffna",
            postalCode: "40000",
            country: "Srilanka",
            alternativePhone: "",
            companyName: "",
            taxNumber: "",
            customerType: "RETAIL",
            creditLimit: 0,
            paymentTerms: "Due on receipt",
            notes: "",
        });
        setShowModal(true);
    };

    // ✅ Open edit modal
    const openEditModal = (customer: CustomerCredit) => {
        setEditingCustomer(customer);
        setFormData({
            name: customer.name || "",
            phone: customer.phone || "",
            email: customer.email || "",
            address: customer.address || "",
            deliveryAddress: customer.address || "",
            billingAddress: customer.address || "",
            city: customer.city || "",
            state: customer.state || "jaffna",
            postalCode: customer.postalCode || "40000",
            country: customer.country || "Srilanka",
            alternativePhone: "",
            companyName: customer.companyName || "",
            taxNumber: "",
            customerType: customer.customerType || "RETAIL",
            creditLimit: customer.creditLimit || 0,
            paymentTerms: "Due on receipt",
            notes: "",
        });
        setShowModal(true);
    };

    // ✅ Handle create/update customer
    const handleSaveCustomer = async () => {
        if (!formData.name.trim()) return alert("Customer name is required");
        if (!formData.phone.trim()) return alert("Phone number is required");

        try {
            if (editingCustomer) {
                // Update existing customer
                await updateCustomer(editingCustomer.id, {
                    name: formData.name,
                    phone: formData.phone,
                    email: formData.email || undefined,
                    address: formData.address || undefined,
                    deliveryAddress: formData.deliveryAddress || undefined,
                    billingAddress: formData.billingAddress || undefined,
                    city: formData.city || undefined,
                    state: formData.state || undefined,
                    postalCode: formData.postalCode || undefined,
                    country: formData.country || "Srilanka",
                    alternativePhone: formData.alternativePhone || undefined,
                    creditLimit: formData.creditLimit,
                    companyName: formData.companyName || undefined,
                    taxNumber: formData.taxNumber || undefined,
                    customerType: formData.customerType || "RETAIL",
                    paymentTerms: formData.paymentTerms || "Due on receipt",
                    notes: formData.notes || undefined,
                });
                alert("Customer updated successfully");
            } else {
                // Create new customer
                await createCustomer({
                    name: formData.name,
                    phone: formData.phone,
                    email: formData.email || undefined,
                    address: formData.address || undefined,
                    deliveryAddress: formData.deliveryAddress || undefined,
                    billingAddress: formData.billingAddress || undefined,
                    city: formData.city || undefined,
                    state: formData.state || undefined,
                    postalCode: formData.postalCode || undefined,
                    country: formData.country || "Srilanka",
                    alternativePhone: formData.alternativePhone || undefined,
                    creditLimit: formData.creditLimit,
                    companyName: formData.companyName || undefined,
                    taxNumber: formData.taxNumber || undefined,
                    customerType: formData.customerType || "RETAIL",
                    paymentTerms: formData.paymentTerms || "Due on receipt",
                    notes: formData.notes || undefined,
                });
                alert("Customer created successfully");
            }

            // Reset form
            setFormData({
                name: "",
                phone: "",
                email: "",
                address: "",
                deliveryAddress: "",
                billingAddress: "",
                city: "",
                state: "jaffna",
                postalCode: "40000",
                country: "Srilanka",
                alternativePhone: "",
                companyName: "",
                taxNumber: "",
                customerType: "RETAIL",
                creditLimit: 0,
                paymentTerms: "Due on receipt",
                notes: "",
            });

            setEditingCustomer(null);
            setShowModal(false);
            await load();
        } catch (error: any) {
            alert(
                error?.response?.data?.message ||
                error?.response?.data ||
                error?.message ||
                (editingCustomer ? "Failed to update customer" : "Failed to create customer")
            );
        }
    };



    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
        const { name, value, type } = e.target;

        if (name === 'creditLimit') {
            const numValue = parseFloat(value);
            setFormData(prev => ({
                ...prev,
                [name]: isNaN(numValue) ? 0 : numValue
            }));
        } else {
            setFormData(prev => ({
                ...prev,
                [name]: type === 'number' ? parseFloat(value) || 0 : value
            }));
        }
    };

    const getCustomerTypeBadgeColor = (type: string) => {
        const colors: Record<string, string> = {
            RETAIL: "bg-purple-100 text-purple-800",
            WHOLESALE: "bg-purple-100 text-purple-800",
            CORPORATE: "bg-purple-100 text-purple-800",
            VIP: "bg-amber-100 text-amber-800",
            GOVERNMENT: "bg-red-100 text-red-800",
            EDUCATIONAL: "bg-rose-100 text-rose-800",
        };
        return colors[type] || "bg-gray-100 text-gray-800";
    };

    if (loading) {
        return (
            <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-16 rounded-2xl bg-black/5 animate-pulse" />
                ))}
            </div>
        );
    }

    return (
        <div className="space-y-5 px-2 sm:px-0">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-[#2A0D14]">
                        Credit customers
                    </h1>
                    <p className="text-[12px] sm:text-[13px] text-black/40 mt-0.5">
                        Manage customer credit balances and profiles
                    </p>
                </div>

                <div className="flex gap-2 flex-wrap">
                    <button
                        onClick={() => setShowFilterModal(true)}
                        className="bg-white border border-black/10 hover:bg-black/5 text-black/70 px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-medium text-[13px] sm:text-[14px] cursor-pointer transition shadow-sm inline-flex items-center gap-1.5 justify-center flex-1 sm:flex-none"
                    >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                            <path d="M3 6h18M5 12h14M8 18h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        <span className="hidden sm:inline">Filter</span>
                    </button>

                    <button
                        onClick={openCreateModal}
                        className="bg-[#A80E33] hover:bg-[#8A0B2A] text-white px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl font-medium text-[13px] sm:text-[14px] cursor-pointer transition shadow-sm inline-flex items-center gap-1.5 justify-center flex-1 sm:flex-none"
                    >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                        <span className="hidden sm:inline">Add customer</span>
                    </button>
                </div>
            </div>

            {/* TOGGLE VIEW */}
            <div className="flex bg-white border border-black/5 rounded-xl p-1 w-full shadow-sm overflow-x-auto">
                <button
                    onClick={() => setView("all")}
                    className={`flex-1 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[12px] sm:text-[14px] font-medium cursor-pointer transition whitespace-nowrap ${view === "all"
                        ? "bg-[#2A0D14] text-white shadow-sm"
                        : "text-black/50 hover:text-black/70"
                        }`}
                >
                    All ({totalCustomers})
                </button>

                <button
                    onClick={() => setView("credit")}
                    className={`flex-1 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[12px] sm:text-[14px] font-medium cursor-pointer transition whitespace-nowrap ${view === "credit"
                        ? "bg-red-600 text-white shadow-sm"
                        : "text-black/50 hover:text-black/70"
                        }`}
                >
                    On credit ({customersWithOutstanding})
                </button>

                <button
                    onClick={() => setView("blocked")}
                    className={`flex-1 px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[12px] sm:text-[14px] font-medium cursor-pointer transition whitespace-nowrap ${view === "blocked"
                        ? "bg-gray-800 text-white shadow-sm"
                        : "text-black/50 hover:text-black/70"
                        }`}
                >
                    Blocked ({blockedCustomers})
                </button>
            </div>

            {/* SUMMARY CARDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-3 sm:p-4">
                    <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        {view === "credit" ? "Outstanding" : "Total customers"}
                    </p>
                    <p className="text-xl sm:text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono tabular-nums">
                        {view === "credit" ? customersWithOutstanding : totalCustomers}
                    </p>
                    <p className="text-[10px] sm:text-[11px] text-black/30 mt-1">
                        {activeCustomers} active
                    </p>
                </div>

                <div className="bg-[#1A0B11] rounded-2xl p-3 sm:p-4 shadow-sm">
                    <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest text-white/40 uppercase">
                        Outstanding balance
                    </p>
                    <p className="text-xl sm:text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono tabular-nums text-[#FF8E8E] [text-shadow:0_0_18px_rgba(248,113,113,0.35)]">
                        Rs {totalOutstanding.toLocaleString()}
                    </p>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-3 sm:p-4">
                    <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        Total credit limit
                    </p>
                    <p className="text-xl sm:text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono tabular-nums text-[#A80E33]">
                        Rs {totalCreditLimit.toLocaleString()}
                    </p>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-3 sm:p-4">
                    <p className="text-[10px] sm:text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                        Avg. credit usage
                    </p>
                    <p className="text-xl sm:text-lg sm:text-2xl font-bold mt-1 leading-tight break-words font-mono tabular-nums">
                        {totalCustomers > 0 && totalCreditLimit > 0
                            ? Math.round((totalOutstanding / totalCreditLimit) * 100)
                            : 0}%
                    </p>
                </div>
            </div>

            {/* SEARCH */}
            <div className="relative">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-black/30">
                    <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search by name, phone, email, or company…"
                    className="w-full border border-black/10 bg-white rounded-xl p-2.5 sm:p-3 pl-9 sm:pl-11 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition shadow-sm"
                />
                {search && (
                    <button
                        onClick={() => setSearch("")}
                        className="absolute right-3 sm:right-4 top-1/2 -translate-y-1/2 text-black/30 hover:text-black/60"
                    >
                        ✕
                    </button>
                )}
            </div>

            {/* LIST */}
            <div className="grid gap-3">
                {filteredCustomers.length === 0 && (
                    <div className="bg-white rounded-2xl shadow-sm border border-black/5 p-8 sm:p-10 text-center text-black/30 text-sm">
                        {search ? "No customers match your search" : "No customers found"}
                    </div>
                )}

                {filteredCustomers.map((c) => (
                    <div
                        key={c.id}
                        className={`bg-white p-3 sm:p-4 rounded-2xl shadow-sm border ${c.isBlocked ? "border-red-200 bg-red-50/30" : "border-black/5"
                            }`}
                    >
                        <div className="flex flex-col lg:flex-row lg:items-center gap-3">

                            {/* NAME & INFO */}
                            <div
                                className="flex-1 flex items-center gap-3 min-w-0 cursor-pointer"
                                onClick={() => navigate(`/credit-customers/${c.id}`)}
                            >
                                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#F7EAEA] flex items-center justify-center text-[#7A1436] font-semibold text-xs sm:text-sm shrink-0">
                                    {(c.name || "?").charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                                        <p className="font-semibold text-[14px] sm:text-[15px] text-[#2A0D14] truncate max-w-[120px] sm:max-w-[160px] md:max-w-[200px]">
                                            {c.name}
                                        </p>
                                        <span className={`text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full font-medium ${getCustomerTypeBadgeColor(c.customerType)}`}>
                                            {c.customerType}
                                        </span>
                                        {c.isBlocked && (
                                            <span className="text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
                                                BLOCKED
                                            </span>
                                        )}
                                        {!c.isActive && (
                                            <span className="text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium">
                                                INACTIVE
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-1 sm:gap-2 text-[11px] sm:text-[12px] text-black/40 mt-0.5">
                                        <span className="font-mono">{c.phone}</span>
                                        {c.email && <span className="hidden xs:inline">• {c.email}</span>}
                                        {c.companyName && <span className="hidden sm:inline">• {c.companyName}</span>}
                                        {c.city && <span className="hidden md:inline">• {c.city}</span>}
                                    </div>
                                </div>
                            </div>

                            {/* CREDIT INFO */}
                            <div className="flex items-center justify-between lg:justify-end gap-3 sm:gap-4 md:gap-6 flex-wrap w-full lg:w-auto border-t lg:border-t-0 pt-2 lg:pt-0">
                                <div className="text-right flex-1 lg:flex-none">
                                    <p className="text-[9px] sm:text-[10px] text-black/30 uppercase tracking-wider font-semibold">
                                        Balance
                                    </p>
                                    <p className={`text-sm sm:text-base font-bold font-mono tabular-nums ${c.totalBalance > 0 ? "text-red-600" : "text-[#A80E33]"
                                        }`}>
                                        Rs {c.totalBalance.toLocaleString()}
                                    </p>
                                </div>

                                <div className="text-right flex-1 lg:flex-none">
                                    <p className="text-[9px] sm:text-[10px] text-black/30 uppercase tracking-wider font-semibold">
                                        Credit Limit
                                    </p>
                                    <p className="text-xs sm:text-sm font-mono tabular-nums text-black/70">
                                        Rs {c.creditLimit.toLocaleString()}
                                    </p>
                                </div>

                                <div className="text-right flex-1 lg:flex-none">
                                    <p className="text-[9px] sm:text-[10px] text-black/30 uppercase tracking-wider font-semibold">
                                        Invoices
                                    </p>
                                    <p className="text-xs sm:text-sm font-mono tabular-nums text-black/70">
                                        {c.activeCreditSales} active
                                    </p>
                                </div>

                                <div className="text-right flex-1 lg:flex-none">
                                    <p className="text-[9px] sm:text-[10px] text-black/30 uppercase tracking-wider font-semibold">
                                        Loyalty
                                    </p>
                                    <p className="text-xs sm:text-sm font-mono tabular-nums text-black/70">
                                        {c.loyaltyPoints} pts
                                    </p>
                                </div>
                            </div>

                            {/* ✅ ACTION BUTTONS */}
                            <div className="flex gap-2 lg:flex-none w-full lg:w-auto pt-2 lg:pt-0 border-t lg:border-t-0">
                                <button
                                    onClick={() => openEditModal(c)}
                                    className="flex-1 lg:flex-none px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-600 rounded-lg font-medium text-[12px] cursor-pointer transition"
                                >
                                    Edit
                                </button>
                                <button
                                    onClick={() => openDeleteModal(c)}
                                    className="flex-1 lg:flex-none px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg font-medium text-[12px] cursor-pointer transition"
                                >
                                    Delete
                                </button>
                            </div>

                        </div>
                    </div>
                ))}
            </div>

            {/* CREATE/EDIT CUSTOMER MODAL */}
            {showModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
                    <div className="bg-white rounded-2xl p-4 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">

                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-semibold text-[#2A0D14]">
                                {editingCustomer ? "Edit customer" : "Create customer"}
                            </h2>
                            <button
                                onClick={() => setShowModal(false)}
                                className="text-black/30 hover:text-black/60"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                            {/* Personal Info */}
                            <div className="space-y-3 sm:col-span-2">
                                <h3 className="text-sm font-semibold text-black/60">Personal Information</h3>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Customer name *
                                </label>
                                <input
                                    name="name"
                                    value={formData.name}
                                    onChange={handleInputChange}
                                    placeholder="e.g. John Doe"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Phone number *
                                </label>
                                <input
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleInputChange}
                                    placeholder="+8801712345678"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] font-mono outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Email
                                </label>
                                <input
                                    name="email"
                                    value={formData.email}
                                    onChange={handleInputChange}
                                    placeholder="john@example.com"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Alternative phone
                                </label>
                                <input
                                    name="alternativePhone"
                                    value={formData.alternativePhone}
                                    onChange={handleInputChange}
                                    placeholder="+8801812345678"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] font-mono outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Company name
                                </label>
                                <input
                                    name="companyName"
                                    value={formData.companyName}
                                    onChange={handleInputChange}
                                    placeholder="ABC Corporation"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            {/* Address */}
                            <div className="space-y-3 sm:col-span-2">
                                <h3 className="text-sm font-semibold text-black/60">Address Information</h3>
                            </div>

                            <div className="flex flex-col gap-1.5 sm:col-span-2">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Address
                                </label>
                                <input
                                    name="address"
                                    value={formData.address}
                                    onChange={handleInputChange}
                                    placeholder="123 Main Street"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    City
                                </label>
                                <input
                                    name="city"
                                    value={formData.city}
                                    onChange={handleInputChange}
                                    placeholder="jaffna"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    State
                                </label>
                                <input
                                    name="state"
                                    value={formData.state}
                                    onChange={handleInputChange}
                                    placeholder="jaffna"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Postal code
                                </label>
                                <input
                                    name="postalCode"
                                    value={formData.postalCode}
                                    onChange={handleInputChange}
                                    placeholder="1212"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Country
                                </label>
                                <input
                                    name="country"
                                    value={formData.country}
                                    onChange={handleInputChange}
                                    placeholder="Srilanka"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            {/* Business Info */}
                            <div className="space-y-3 sm:col-span-2">
                                <h3 className="text-sm font-semibold text-black/60">Business Information</h3>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Customer type
                                </label>
                                <select
                                    name="customerType"
                                    value={formData.customerType}
                                    onChange={handleInputChange}
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                >
                                    <option value="RETAIL">Retail</option>
                                    <option value="WHOLESALE">Wholesale</option>
                                    <option value="CORPORATE">Corporate</option>
                                    <option value="VIP">VIP</option>
                                    <option value="GOVERNMENT">Government</option>
                                    <option value="EDUCATIONAL">Educational</option>
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Tax number (VAT/GST/TIN)
                                </label>
                                <input
                                    name="taxNumber"
                                    value={formData.taxNumber}
                                    onChange={handleInputChange}
                                    placeholder="123456789012"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Credit limit
                                </label>
                                <input
                                    name="creditLimit"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={formData.creditLimit || ''}
                                    onChange={(e) => {
                                        const value = e.target.value;
                                        const numValue = parseFloat(value);
                                        setFormData(prev => ({
                                            ...prev,
                                            creditLimit: value === '' ? 0 : (isNaN(numValue) ? 0 : numValue)
                                        }));
                                    }}
                                    placeholder="0.00"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] font-mono outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Payment terms
                                </label>
                                <input
                                    name="paymentTerms"
                                    value={formData.paymentTerms}
                                    onChange={handleInputChange}
                                    placeholder="Net 30 days"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>

                            <div className="flex flex-col gap-1.5 sm:col-span-2">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Notes
                                </label>
                                <textarea
                                    name="notes"
                                    value={formData.notes}
                                    onChange={handleInputChange}
                                    placeholder="Additional notes about the customer..."
                                    rows={2}
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition resize-none"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row justify-end gap-2 pt-1 border-t border-black/5">
                            <button
                                onClick={() => setShowModal(false)}
                                className="px-4 py-2.5 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[14px] cursor-pointer transition order-2 sm:order-1"
                            >
                                Cancel
                            </button>

                            <button
                                onClick={handleSaveCustomer}
                                className="px-4 py-2.5 bg-[#A80E33] hover:bg-[#8A0B2A] text-white rounded-xl font-medium text-[14px] cursor-pointer transition shadow-sm order-1 sm:order-2"
                            >
                                {editingCustomer ? "Update customer" : "Create customer"}
                            </button>
                        </div>

                    </div>
                </div>
            )}

            {/* FILTER MODAL */}
            {showFilterModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 z-50">
                    <div className="bg-white rounded-2xl p-5 sm:p-6 w-full max-w-md space-y-4 shadow-xl">
                        <h2 className="text-lg font-semibold text-[#2A0D14]">
                            Filter customers
                        </h2>

                        <div className="space-y-3">
                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Customer type
                                </label>
                                <select
                                    value={customerTypeFilter}
                                    onChange={(e) => setCustomerTypeFilter(e.target.value)}
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                >
                                    <option value="ALL">All types</option>
                                    <option value="RETAIL">Retail</option>
                                    <option value="WHOLESALE">Wholesale</option>
                                    <option value="CORPORATE">Corporate</option>
                                    <option value="VIP">VIP</option>
                                    <option value="GOVERNMENT">Government</option>
                                    <option value="EDUCATIONAL">Educational</option>
                                </select>
                            </div>

                            <div className="flex flex-col gap-1.5">
                                <label className="text-[13px] text-black/60 font-medium">
                                    Minimum credit limit
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={minCreditLimit}
                                    onChange={(e) => setMinCreditLimit(parseFloat(e.target.value) || 0)}
                                    placeholder="0"
                                    className="w-full border border-black/10 bg-[#FDF7F5] rounded-xl p-2.5 sm:p-3 text-[13px] sm:text-[14px] font-mono outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                />
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row justify-end gap-2 pt-1">
                            <button
                                onClick={() => {
                                    setCustomerTypeFilter("ALL");
                                    setMinCreditLimit(0);
                                }}
                                className="px-4 py-2.5 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[14px] cursor-pointer transition"
                            >
                                Reset
                            </button>

                            <button
                                onClick={() => setShowFilterModal(false)}
                                className="px-4 py-2.5 bg-[#A80E33] hover:bg-[#8A0B2A] text-white rounded-xl font-medium text-[14px] cursor-pointer transition shadow-sm"
                            >
                                Apply filters
                            </button>
                        </div>

                    </div>
                </div>
            )}


            {deleteTarget && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 z-50 overflow-y-auto">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-xl space-y-4 my-8">
                        {/* Header */}
                        <div className="p-5 border-b border-black/5 flex items-start gap-3">
                            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-red-600 text-lg shrink-0">
                                ⚠️
                            </div>
                            <div className="flex-1">
                                <h2 className="text-lg font-semibold text-[#2A0D14]">
                                    Delete Customer
                                </h2>
                                <p className="text-[12px] text-black/50 mt-0.5">
                                    This action cannot be undone
                                </p>
                            </div>
                            <button
                                onClick={() => {
                                    setDeleteTarget(null);
                                    setDeleteConfirmText("");
                                }}
                                disabled={deleting}
                                className="text-black/30 hover:text-black/60 disabled:opacity-40"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Body */}
                        <div className="px-5 space-y-4">
                            {/* Customer card */}
                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
                                <p className="text-[11px] font-semibold text-black/40 uppercase tracking-widest">
                                    Customer
                                </p>
                                <p className="font-medium text-[14px] mt-0.5">
                                    {deleteTarget.name}
                                </p>
                                <p className="text-[12px] font-mono text-black/50">
                                    {deleteTarget.phone}
                                </p>
                            </div>

                            {/* Warning */}
                            <div className="bg-red-50 border border-red-200 rounded-xl p-3">
                                <p className="text-[13px] text-red-800 font-medium">
                                    All records related to this customer will be permanently deleted:
                                </p>

                                {loadingDetails ? (
                                    <p className="text-[12px] text-red-700/70 mt-2">
                                        Loading related records…
                                    </p>
                                ) : deleteDetails ? (
                                    <ul className="mt-2 space-y-1 text-[12px] text-red-700">
                                        <li>
                                            • <strong>{deleteDetails.sales}</strong> sales invoice
                                            {deleteDetails.sales === 1 ? "" : "s"}
                                        </li>
                                        <li>
                                            • All sale items, payments and returns for those invoices
                                        </li>
                                        <li>
                                            • <strong>{deleteDetails.ledgerEntries}</strong> customer
                                            ledger entr
                                            {deleteDetails.ledgerEntries === 1 ? "y" : "ies"}
                                        </li>

                                    </ul>
                                ) : (
                                    <p className="text-[12px] text-red-700/70 mt-2">
                                        Related records could not be counted, but all of them will be removed.
                                    </p>
                                )}
                            </div>

                            {/* Type-to-confirm */}
                            <div>
                                <label className="text-[12px] font-medium text-black/70 block mb-1.5">
                                    Type the customer name{" "}
                                    <span className="font-mono font-bold text-red-600">
                                        {deleteTarget.name}
                                    </span>{" "}
                                    to confirm:
                                </label>
                                <input
                                    type="text"
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                    placeholder="Type exact name here…"
                                    autoFocus
                                    disabled={deleting}
                                    className="w-full border border-black/10 bg-white rounded-xl p-3 text-[14px] outline-none focus:ring-2 focus:ring-red-500/30 focus:border-red-400 transition disabled:opacity-60"
                                />
                            </div>
                        </div>

                        {/* Footer */}
                        <div className="p-5 border-t border-black/5 flex gap-2 justify-end">
                            <button
                                onClick={() => {
                                    setDeleteTarget(null);
                                    setDeleteConfirmText("");
                                }}
                                disabled={deleting}
                                className="px-4 py-2.5 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[14px] transition disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={confirmDelete}
                                disabled={
                                    deleting ||
                                    deleteConfirmText.trim() !== deleteTarget.name
                                }
                                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium text-[14px] transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                                {deleting ? "Deleting…" : "Delete permanently"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}