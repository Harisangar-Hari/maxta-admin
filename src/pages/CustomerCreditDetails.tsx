//src/pages/CustomerCreditDetails.tsx
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useToast } from "../store/toastStore";
import { getCustomerById, getCustomerInvoices, getCustomerLedger, payCustomerCredit, type CustomerLedger } from "../api/customerApi";
import {  recordChequeWithAmount } from "../api/creditChequeApi";
import { useNavigate } from "react-router-dom";

interface Customer {
    id: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    deliveryAddress?: string;
    billingAddress?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    alternativePhone?: string;
    companyName?: string;
    taxNumber?: string;
    customerType: string;
    creditLimit: number;
    creditBalance: number;
    availableCredit: number;
    isActive: boolean;
    isBlocked: boolean;
    blockReason?: string;
    paymentTerms?: string;
    notes?: string;
    loyaltyPoints: number;
    loyaltyTier: string;
    totalSpent: number;
    createdAt: string;
    updatedAt: string;
    lastPurchaseDate?: string;
    advanceBalance?: any;
    pendingAdvance?: any;

    lastPaymentDate?: string;
}

interface Invoice {
    Id: string;
    InvoiceNumber: string;
    TotalAmount: number;
    PaidAmount: number;
    BalanceAmount: number;
    CreatedAt: string;
    Status: number;
    IsCreditSale: boolean;
}

export default function CustomerCreditDetails() {
    const { id } = useParams();
    const { showToast } = useToast();

    const [customer, setCustomer] = useState<Customer | null>(null);
    const [invoices, setInvoices] = useState<Invoice[]>([]);
    const [loading, setLoading] = useState(false);
    const [amount, setAmount] = useState<number | string>("");
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showCustomerDetails, setShowCustomerDetails] = useState(false);
    const [chequeMode, setChequeMode] = useState<"auto" | "select">("auto");
    const [chequeAmountInput, setChequeAmountInput] = useState(0);



    const [paymentMethod, setPaymentMethod] = useState<"cash" | "cheque">("cash");

    // Cheque state
    const [selectedInvoiceIds, setSelectedInvoiceIds] = useState<string[]>([]);
    const [chequeNumber, setChequeNumber] = useState("");
    const [chequeDate, setChequeDate] = useState(
        new Date().toISOString().split("T")[0]
    );
    const [chequeNote, setChequeNote] = useState("");
    const [chequeSubmitting, setChequeSubmitting] = useState(false);



    const [showLedgerModal, setShowLedgerModal] = useState(false);
    const [ledger, setLedger] = useState<CustomerLedger | null>(null);
    const [ledgerLoading, setLedgerLoading] = useState(false);


    const navigate = useNavigate();

    const openLedger = async () => {
        setShowLedgerModal(true);

        if (ledger) return; // already loaded this session

        try {
            setLedgerLoading(true);
            const data = await getCustomerLedger(id!);
            setLedger(data);
        } catch (error: any) {
            showToast(
                error?.response?.data?.message || "Failed to load ledger",
                "error"
            );
        } finally {
            setLedgerLoading(false);
        }
    };

    const getLedgerTypeBadge = (type: string) => {
        const map: Record<string, { label: string; color: string }> = {
            SALE: { label: "Sale", color: "bg-orange-100 text-orange-700" },
            PAYMENT: { label: "Payment", color: "bg-rose-100 text-rose-700" },
            RETURN: { label: "Return", color: "bg-purple-100 text-purple-700" },
            CANCELLATION: { label: "Cancellation", color: "bg-gray-100 text-gray-700" },
            CANCELLATION_REVERSAL: { label: "Reversal", color: "bg-gray-100 text-gray-500" },
            CHEQUE_PENDING: { label: "Cheque (Pending)", color: "bg-amber-100 text-amber-700" },
            CHEQUE_BOUNCED: { label: "Cheque (Bounced)", color: "bg-red-100 text-red-700" },
            CHEQUE_CLEARED: { label: "Cheque Cleared", color: "bg-rose-100 text-rose-800" },
        };
        return map[type] || { label: type, color: "bg-gray-100 text-gray-600" };
    };

    const formatNumber = (value: any): string => {
        if (value === null || value === undefined) return "0";
        const num = typeof value === 'string' ? parseFloat(value) : Number(value);
        if (isNaN(num)) return "0";
        return num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    // Helper function to safely get number value
    const getNumber = (value: any): number => {
        if (value === null || value === undefined) return 0;
        const num = typeof value === 'string' ? parseFloat(value) : Number(value);
        return isNaN(num) ? 0 : num;
    };

    // Compute cheque total from selected invoices
    const chequeTotal = invoices
        .filter((i) => selectedInvoiceIds.includes(i.Id))
        .reduce((sum, i) => sum + getNumber(i.BalanceAmount), 0);

    // Reset modal state
    const resetPaymentModal = () => {
        setAmount("");
        setPaymentMethod("cash");
        setSelectedInvoiceIds([]);
        setChequeNumber("");
        setChequeMode("auto");         // ✅
        setChequeAmountInput(0);       // ✅
        setChequeDate(new Date().toISOString().split("T")[0]);
        setChequeNote("");
    };

    // Handle cheque submission
    const handleRecordCheque = async () => {
        if (!chequeNumber.trim()) {
            showToast("Cheque number is required", "error");
            return;
        }
        if (!chequeDate) {
            showToast("Cheque date is required", "error");
            return;
        }
        if (chequeAmountInput <= 0) {
            showToast("Enter a valid cheque amount", "error");
            return;
        }
        if (chequeMode === "select" && selectedInvoiceIds.length === 0) {
            showToast("Select at least one invoice", "error");
            return;
        }

        try {
            setChequeSubmitting(true);

            await recordChequeWithAmount({
                customerId: id!,
                amount: chequeAmountInput,
                chequeNumber: chequeNumber.trim(),
                chequeDate,
                notes: chequeNote.trim() || undefined,
                saleIds:
                    chequeMode === "select" ? selectedInvoiceIds : undefined,
            });

            showToast(
                `Cheque recorded — Rs ${formatNumber(chequeAmountInput)}`,
                "success"
            );

            setShowPaymentModal(false);
            resetPaymentModal();
            await load();
        } catch (error: any) {
            showToast(
                error?.response?.data?.message || "Failed to record cheque",
                "error"
            );
        } finally {
            setChequeSubmitting(false);
        }
    };

    useEffect(() => {
        load();
    }, [id]);

    const load = async () => {
        try {
            setLoading(true);
            if (!id) return;

            // Load customer details
            const customerData = await getCustomerById(id);
            setCustomer(customerData);

            // Load customer invoices
            const invoiceData = await getCustomerInvoices(id);
            setInvoices(invoiceData.invoices || []);

        } catch (error: any) {
            showToast(
                error?.response?.data?.message || "Failed to load customer data",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    // Helper function to safely format numbers


    const totalBalance = invoices.reduce(
        (sum, i) => sum + getNumber(i.BalanceAmount),
        0
    );

    const handlePayCredit = async () => {
        const paymentAmount =
            typeof amount === "string" ? parseFloat(amount) : amount;

        if (!paymentAmount || paymentAmount <= 0) {
            showToast("Enter a valid amount", "error");
            return;
        }
        if (paymentAmount > totalBalance) {
            showToast("Amount exceeds outstanding balance", "error");
            return;
        }

        try {
            await payCustomerCredit({
                customerId: id!,
                amount: paymentAmount,
                paymentMethod: "cash", // Assuming cash for this function
            });

            showToast("Payment successful!", "success");
            setShowPaymentModal(false);
            resetPaymentModal();
            await load();
        } catch (error: any) {
            showToast(error?.response?.data?.message || "Payment failed", "error");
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

    const getStatusBadge = (status: number, balanceAmount: number) => {

        if (status === 4) {
            return { label: "Cancelled", color: "bg-gray-100 text-gray-800" };
        }
        if (status === 2) {
            return { label: "Cancelled", color: "bg-gray-100 text-gray-800" };
        }
        // If balance is 0, it's fully paid regardless of status
        if (balanceAmount === 0) {
            return { label: "Paid", color: "bg-rose-100 text-rose-800" };
        }

        const statusMap: Record<number, { label: string; color: string }> = {
            0: { label: "Pending", color: "bg-yellow-100 text-yellow-800" },
            1: { label: "Partially Returned", color: "bg-rose-100 text-rose-800" },
            2: { label: "Fully Returned", color: "bg-red-100 text-red-800" },
            3: { label: "Completed", color: "bg-gray-100 text-gray-800" },
            4: { label: "Cancelled", color: "bg-gray-100 text-gray-800" },
        };

        return statusMap[status] || { label: "Unknown", color: "bg-gray-100 text-gray-800" };
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-[#F9EFEE] p-4 md:p-6">
                <div className="max-w-2xl mx-auto space-y-3">
                    {[...Array(4)].map((_, i) => (
                        <div key={i} className="h-16 rounded-2xl bg-black/5 animate-pulse" />
                    ))}
                </div>
            </div>
        );
    }

    if (!customer) {
        return (
            <div className="min-h-screen bg-[#F9EFEE] p-4 md:p-6 flex items-center justify-center">
                <div className="bg-white p-10 rounded-2xl shadow-sm text-center">
                    <p className="text-black/40">Customer not found</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F9EFEE] p-4 md:p-6 font-sans text-[#2A0D14]">
            <div className="max-w-2xl mx-auto space-y-5">

                {/* CUSTOMER HEADER */}
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-black/5">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-[#F7EAEA] flex items-center justify-center text-[#7A1436] font-semibold text-base shrink-0">
                            {(customer.name || "?").charAt(0).toUpperCase()}
                        </div>
                        <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-lg font-bold text-[#2A0D14]">
                                    {customer.name}
                                </h2>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${getCustomerTypeBadgeColor(customer.customerType)}`}>
                                    {customer.customerType}
                                </span>
                                {customer.isBlocked && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">
                                        BLOCKED
                                    </span>
                                )}
                                {!customer.isActive && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-medium">
                                        INACTIVE
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2 text-[13px] text-black/40">
                                <span className="font-mono">{customer.phone}</span>
                                {customer.email && <span className="break-all">• {customer.email}</span>}
                                {customer.companyName && <span>• {customer.companyName}</span>}
                            </div>
                        </div>
                        <button
                            onClick={() => setShowCustomerDetails(!showCustomerDetails)}
                            className="text-black/30 hover:text-black/60 transition"
                        >
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                <path d="M19 9l-7 7-7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                            </svg>
                        </button>
                        <button
                            onClick={openLedger}
                            className="bg-white border border-black/10 hover:bg-[#F7EAEA] text-[#2A0D14] p-3 rounded-2xl shadow-sm font-medium text-[14px] transition flex items-center justify-center gap-2 w-full sm:w-auto"
                        >
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                <path d="M9 12h6M9 16h6" />
                            </svg>
                            View Ledger
                        </button>
                    </div>

                    {/* Customer Details Expandable Section */}
                    {showCustomerDetails && (
                        <div className="mt-4 pt-4 border-t border-black/5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                            {customer.email && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Email</p>
                                    <p className="font-medium">{customer.email}</p>
                                </div>
                            )}
                            {customer.phone && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Phone</p>
                                    <p className="font-medium">{customer.phone}</p>
                                </div>
                            )}
                            {customer.alternativePhone && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Alternative Phone</p>
                                    <p className="font-medium">{customer.alternativePhone}</p>
                                </div>
                            )}
                            {customer.companyName && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Company</p>
                                    <p className="font-medium">{customer.companyName}</p>
                                </div>
                            )}
                            {customer.taxNumber && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Tax Number</p>
                                    <p className="font-medium">{customer.taxNumber}</p>
                                </div>
                            )}
                            {customer.address && (
                                <div className="col-span-2">
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Address</p>
                                    <p className="font-medium">
                                        {customer.address}
                                        {customer.city && `, ${customer.city}`}
                                        {customer.state && `, ${customer.state}`}
                                        {customer.postalCode && `, ${customer.postalCode}`}
                                        {customer.country && `, ${customer.country}`}
                                    </p>
                                </div>
                            )}
                            {customer.paymentTerms && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Payment Terms</p>
                                    <p className="font-medium">{customer.paymentTerms}</p>
                                </div>
                            )}
                            {customer.loyaltyTier && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Loyalty Tier</p>
                                    <p className="font-medium">{customer.loyaltyTier} ({customer.loyaltyPoints} pts)</p>
                                </div>
                            )}
                            {customer.totalSpent > 0 && (
                                <div>
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Total Spent</p>
                                    <p className="font-medium">Rs {formatNumber(customer.totalSpent)}</p>
                                </div>
                            )}
                            {customer.notes && (
                                <div className="col-span-2">
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Notes</p>
                                    <p className="font-medium text-black/60">{customer.notes}</p>
                                </div>
                            )}
                            {customer.isBlocked && customer.blockReason && (
                                <div className="col-span-2">
                                    <p className="text-black/30 text-[10px] uppercase tracking-wider font-semibold">Block Reason</p>
                                    <p className="font-medium text-red-600">{customer.blockReason}</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* CREDIT SUMMARY CARDS */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-[#1A0B11] rounded-2xl p-4 shadow-sm">
                        <p className="text-[10px] tracking-widest uppercase text-white/40 font-semibold">
                            Outstanding
                        </p>
                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#FF8E8E]">
                            Rs {formatNumber(totalBalance)}
                        </p>
                    </div>

                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-black/5">
                        <p className="text-[10px] tracking-widest uppercase text-black/40 font-semibold">
                            Credit Limit
                        </p>
                        <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#A80E33]">
                            Rs {formatNumber(customer.creditLimit)}
                        </p>
                        {customer.availableCredit !== undefined && customer.availableCredit !== null && (
                            <p className="text-[11px] text-black/30 mt-0.5">
                                Available: Rs {formatNumber(customer.availableCredit)}
                            </p>
                        )}
                    </div>
                </div>

                {(customer.advanceBalance > 0 || customer.pendingAdvance > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {customer.advanceBalance > 0 && (
                            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 shadow-sm">
                                <p className="text-[10px] tracking-widest uppercase text-black/50 font-semibold">
                                    Available Advance
                                </p>
                                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-700">
                                    Rs {formatNumber(customer.advanceBalance)}
                                </p>
                                <p className="text-[10px] text-rose-600 mt-0.5">
                                    Ready to apply
                                </p>
                            </div>
                        )}

                        {customer.pendingAdvance > 0 && (
                            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
                                <p className="text-[10px] tracking-widest uppercase text-black/50 font-semibold">
                                    Pending Advance
                                </p>
                                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-700">
                                    Rs {formatNumber(customer.pendingAdvance)}
                                </p>
                                <p className="text-[10px] text-amber-600 mt-0.5">
                                    Awaiting cheque clearance
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* Additional Stats */}
                <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    <div className="bg-white rounded-xl p-3 shadow-sm border border-black/5 text-center">
                        <p className="text-[9px] text-black/30 uppercase tracking-wider font-semibold">Invoices</p>
                        <p className="text-lg font-bold">{invoices.length}</p>
                    </div>
                    <div className="bg-white rounded-xl p-3 shadow-sm border border-black/5 text-center">
                        <p className="text-[9px] text-black/30 uppercase tracking-wider font-semibold">Active Credit</p>
                        <p className="text-lg font-bold">
                            {invoices.filter(i => getNumber(i.BalanceAmount) > 0).length}
                        </p>
                    </div>
                    <div className="bg-white rounded-xl p-3 shadow-sm border border-black/5 text-center">
                        <p className="text-[9px] text-black/30 uppercase tracking-wider font-semibold">Loyalty</p>
                        <p className="text-lg font-bold">{customer.loyaltyPoints}</p>
                    </div>
                </div>

                {/* PAYMENT SECTION */}
                <div className="bg-white p-4 rounded-2xl shadow-sm border border-black/5 space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                            Record a payment
                        </p>
                        {totalBalance > 0 && (
                            <button
                                onClick={() => setShowPaymentModal(true)}
                                className="bg-[#A80E33] hover:bg-[#8A0B2A] text-white px-4 py-2 rounded-xl font-medium text-[13px] cursor-pointer transition shadow-sm"
                            >
                                Pay Now
                            </button>
                        )}
                    </div>

                    {totalBalance === 0 && (
                        <div className="text-center py-4 text-black/40 text-sm">
                            No outstanding balance
                        </div>
                    )}
                </div>

                {/* INVOICE LIST */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-[11px] font-semibold tracking-widest text-black/40 uppercase">
                            Invoices ({invoices.length})
                        </p>
                        <span className="text-[11px] text-black/30">
                            {invoices.filter(i => getNumber(i.BalanceAmount) > 0).length} with balance
                        </span>
                    </div>

                    {invoices.length === 0 && (
                        <div className="bg-white p-10 rounded-2xl shadow-sm border border-black/5 text-center text-black/30 text-sm">
                            No invoices found
                        </div>
                    )}

                    {invoices.map((inv) => {

                        const totalAmount = getNumber(inv.TotalAmount);
                        const paidAmount = getNumber(inv.PaidAmount);
                        const balanceAmount = getNumber(inv.BalanceAmount);
                        const status = getStatusBadge(inv.Status, balanceAmount);

                        return (
                            <div
                                key={inv.Id}
                                onClick={() => navigate(`/sales/${inv.Id}`)}
                                className="bg-white p-4 rounded-2xl shadow-sm border border-black/5 hover:shadow-md hover:border-[#A80E33]/30 cursor-pointer transition"
                            >
                                <div className="flex justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <p className="font-semibold font-mono text-[14px]">
                                                {inv.InvoiceNumber}
                                            </p>
                                            <span className={`text-[9px] px-2 py-0.5 rounded-full font-medium ${status.color}`}>
                                                {status.label}
                                            </span>
                                            {inv.IsCreditSale && (
                                                <span className="text-[9px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 font-medium">
                                                    Credit
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[12px] text-black/40 mt-0.5">
                                            {new Date(inv.CreatedAt).toLocaleDateString('en-US', {
                                                year: 'numeric',
                                                month: 'short',
                                                day: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit'
                                            })}
                                        </p>
                                    </div>

                                    <div className="text-right space-y-0.5 shrink-0">
                                        <p className="text-[12px] text-black/50">
                                            Total <span className="font-mono text-[#2A0D14] ml-1">Rs {formatNumber(totalAmount)}</span>
                                        </p>
                                        <p className="text-[12px] text-black/50">
                                            Paid <span className="font-mono text-[#A80E33] ml-1">Rs {formatNumber(paidAmount)}</span>
                                        </p>
                                        <p className={`text-[15px] font-bold font-mono ${balanceAmount > 0 ? "text-red-600" : "text-[#A80E33]"}`}>
                                            Rs {formatNumber(balanceAmount)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

            </div>

            {/* PAYMENT MODAL */}
            {/* PAYMENT MODAL */}
            {showPaymentModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 z-50 overflow-y-auto">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-4 shadow-xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-semibold text-[#2A0D14]">
                                Record Payment
                            </h2>
                            <button
                                onClick={() => {
                                    setShowPaymentModal(false);
                                    resetPaymentModal();
                                }}
                                className="text-black/30 hover:text-black/60"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Customer info */}
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm space-y-1">
                            <div className="flex justify-between">
                                <span className="text-black/60">Customer</span>
                                <span className="font-medium">{customer.name}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-black/60">Outstanding</span>
                                <span className="font-bold text-red-600">
                                    Rs {formatNumber(totalBalance)}
                                </span>
                            </div>
                        </div>

                        {/* Method tabs */}
                        <div className="flex border border-gray-300 rounded-xl overflow-hidden">
                            <button
                                onClick={() => setPaymentMethod("cash")}
                                className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${paymentMethod === "cash"
                                    ? "bg-[#A80E33] text-white"
                                    : "text-gray-600 hover:bg-gray-100"
                                    }`}
                            >
                                Cash
                            </button>
                            <div className="w-px bg-gray-300" />
                            <button
                                onClick={() => setPaymentMethod("cheque")}
                                className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition-colors ${paymentMethod === "cheque"
                                    ? "bg-[#7A1436] text-white"
                                    : "text-gray-600 hover:bg-gray-100"
                                    }`}
                            >
                                Cheque
                            </button>
                        </div>

                        {/* ================= CASH TAB ================= */}
                        {paymentMethod === "cash" && (
                            <div className="space-y-3">
                                <div>
                                    <label className="text-[13px] text-black/60 font-medium block mb-1">
                                        Payment Amount
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={amount}
                                        onChange={(e) => setAmount(e.target.value)}
                                        placeholder="Enter amount"
                                        className="w-full border border-black/10 bg-[#FDF7F5] p-3 rounded-xl font-mono text-[16px] outline-none focus:ring-2 focus:ring-[#A80E33]/30 focus:border-[#A80E33] transition"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setAmount(totalBalance)}
                                        className="mt-1 text-xs text-[#A80E33] font-medium hover:underline"
                                    >
                                        Pay full balance (Rs {formatNumber(totalBalance)})
                                    </button>
                                </div>

                                <button
                                    onClick={handlePayCredit}
                                    className="w-full bg-[#A80E33] hover:bg-[#8A0B2A] text-white p-3 rounded-xl font-semibold transition"
                                >
                                    Record Cash Payment
                                </button>
                            </div>
                        )}

                        {/* ================= CHEQUE TAB ================= */}
                        {paymentMethod === "cheque" && (
                            <div className="space-y-3">
                                {/* Mode toggle */}
                                <div className="flex border border-gray-300 rounded-xl overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setChequeMode("auto")}
                                        className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition ${chequeMode === "auto"
                                            ? "bg-[#7A1436] text-white"
                                            : "text-gray-600 hover:bg-gray-100"
                                            }`}
                                    >
                                        Auto-allocate
                                    </button>
                                    <div className="w-px bg-gray-300" />
                                    <button
                                        type="button"
                                        onClick={() => setChequeMode("select")}
                                        className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider transition ${chequeMode === "select"
                                            ? "bg-[#7A1436] text-white"
                                            : "text-gray-600 hover:bg-gray-100"
                                            }`}
                                    >
                                        Select Invoices
                                    </button>
                                </div>

                                {/* Invoice picker (only in select mode) */}
                                {chequeMode === "select" && (
                                    <div>
                                        <div className="flex justify-between items-center mb-1">
                                            <label className="text-[13px] text-black/60 font-medium">
                                                Select Invoices
                                            </label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const unpaid = invoices.filter(
                                                        (i) => getNumber(i.BalanceAmount) > 0
                                                    );
                                                    const allSelected =
                                                        selectedInvoiceIds.length === unpaid.length;
                                                    setSelectedInvoiceIds(
                                                        allSelected ? [] : unpaid.map((i) => i.Id)
                                                    );
                                                }}
                                                className="text-xs text-[#7A1436] font-medium hover:underline"
                                            >
                                                {selectedInvoiceIds.length ===
                                                    invoices.filter((i) => getNumber(i.BalanceAmount) > 0)
                                                        .length
                                                    ? "Clear All"
                                                    : "Select All"}
                                            </button>
                                        </div>

                                        <div className="border border-black/10 rounded-xl max-h-56 overflow-y-auto bg-[#FDF7F5]">
                                            {invoices.filter((i) => getNumber(i.BalanceAmount) > 0)
                                                .length === 0 ? (
                                                <p className="p-4 text-center text-sm text-black/40">
                                                    No unpaid invoices
                                                </p>
                                            ) : (
                                                invoices
                                                    .filter((i) => getNumber(i.BalanceAmount) > 0)
                                                    .map((inv) => {
                                                        const balance = getNumber(inv.BalanceAmount);
                                                        const checked = selectedInvoiceIds.includes(
                                                            inv.Id
                                                        );
                                                        return (
                                                            <label
                                                                key={inv.Id}
                                                                className={`flex items-center gap-3 p-3 border-b border-black/5 last:border-0 cursor-pointer hover:bg-white transition ${checked ? "bg-purple-50/40" : ""
                                                                    }`}
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    onChange={(e) => {
                                                                        if (e.target.checked) {
                                                                            setSelectedInvoiceIds(
                                                                                (prev) => [
                                                                                    ...prev,
                                                                                    inv.Id,
                                                                                ]
                                                                            );
                                                                        } else {
                                                                            setSelectedInvoiceIds(
                                                                                (prev) =>
                                                                                    prev.filter(
                                                                                        (x) =>
                                                                                            x !== inv.Id
                                                                                    )
                                                                            );
                                                                        }
                                                                    }}
                                                                    className="w-4 h-4 accent-[#7A1436]"
                                                                />
                                                                <div className="flex-1">
                                                                    <p className="font-mono text-sm font-medium">
                                                                        {inv.InvoiceNumber}
                                                                    </p>
                                                                    <p className="text-xs text-black/40">
                                                                        {new Date(
                                                                            inv.CreatedAt
                                                                        ).toLocaleDateString()}
                                                                    </p>
                                                                </div>
                                                                <span className="font-mono font-semibold text-red-600 text-sm">
                                                                    Rs {formatNumber(balance)}
                                                                </span>
                                                            </label>
                                                        );
                                                    })
                                            )}
                                        </div>
                                    </div>
                                )}

                                {/* Amount */}
                                <div>
                                    <label className="text-[13px] text-black/60 font-medium block mb-1">
                                        Cheque Amount *
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={chequeAmountInput || ""}
                                        onChange={(e) =>
                                            setChequeAmountInput(Number(e.target.value))
                                        }
                                        placeholder="Enter cheque amount"
                                        className="w-full border border-black/10 bg-[#FDF7F5] p-3 rounded-xl font-mono text-[16px] outline-none focus:ring-2 focus:ring-[#7A1436]/30 focus:border-[#7A1436] transition"
                                    />
                                    {chequeMode === "select" && selectedInvoiceIds.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setChequeAmountInput(chequeTotal)}
                                            className="mt-1 text-xs text-[#7A1436] font-medium hover:underline"
                                        >
                                            Set to selected total (Rs {formatNumber(chequeTotal)})
                                        </button>
                                    )}
                                    {chequeMode === "auto" && (
                                        <button
                                            type="button"
                                            onClick={() => setChequeAmountInput(totalBalance)}
                                            className="mt-1 text-xs text-[#7A1436] font-medium hover:underline"
                                        >
                                            Set to full outstanding (Rs{" "}
                                            {formatNumber(totalBalance)})
                                        </button>
                                    )}
                                </div>

                                {/* Allocation preview */}
                                {(chequeMode === "select" ? selectedInvoiceIds.length > 0 : true) &&
                                    chequeAmountInput > 0 && (
                                        <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 space-y-1">
                                            <p className="text-[11px] font-semibold text-purple-900 uppercase tracking-wider">
                                                Allocation Preview
                                            </p>
                                            {(() => {
                                                const pool =
                                                    chequeMode === "select"
                                                        ? invoices.filter((i) =>
                                                            selectedInvoiceIds.includes(i.Id)
                                                        )
                                                        : invoices.filter(
                                                            (i) => getNumber(i.BalanceAmount) > 0
                                                        );
                                                const sorted = [...pool].sort(
                                                    (a, b) =>
                                                        new Date(a.CreatedAt).getTime() -
                                                        new Date(b.CreatedAt).getTime()
                                                );

                                                let rem = chequeAmountInput;
                                                const rows: Array<{
                                                    invoice: string;
                                                    alloc: number;
                                                }> = [];

                                                for (const inv of sorted) {
                                                    if (rem <= 0) break;
                                                    const bal = getNumber(inv.BalanceAmount);
                                                    const alloc = Math.min(bal, rem);
                                                    rows.push({
                                                        invoice: inv.InvoiceNumber,
                                                        alloc,
                                                    });
                                                    rem -= alloc;
                                                }

                                                const advance = rem;

                                                return (
                                                    <>
                                                        {rows.map((r) => (
                                                            <div
                                                                key={r.invoice}
                                                                className="flex justify-between text-[12px] text-purple-900"
                                                            >
                                                                <span className="font-mono">
                                                                    {r.invoice}
                                                                </span>
                                                                <span className="font-mono">
                                                                    Rs {formatNumber(r.alloc)}
                                                                </span>
                                                            </div>
                                                        ))}
                                                        {advance > 0 && (
                                                            <div className="flex justify-between text-[12px] text-amber-700 font-semibold border-t border-purple-200 pt-1 mt-1">
                                                                <span>→ Advance (pending)</span>
                                                                <span className="font-mono">
                                                                    Rs {formatNumber(advance)}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </>
                                                );
                                            })()}
                                        </div>
                                    )}

                                {/* Cheque fields */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-[13px] text-black/60 font-medium block mb-1">
                                            Cheque Number *
                                        </label>
                                        <input
                                            type="text"
                                            value={chequeNumber}
                                            onChange={(e) => setChequeNumber(e.target.value)}
                                            placeholder="e.g. 123456"
                                            className="w-full border border-black/10 bg-[#FDF7F5] p-3 rounded-xl font-mono text-sm outline-none focus:ring-2 focus:ring-[#7A1436]/30 focus:border-[#7A1436] transition"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[13px] text-black/60 font-medium block mb-1">
                                            Cheque Date *
                                        </label>
                                        <input
                                            type="date"
                                            value={chequeDate}
                                            onChange={(e) => setChequeDate(e.target.value)}
                                            className="w-full border border-black/10 bg-[#FDF7F5] p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#7A1436]/30 focus:border-[#7A1436] transition"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-[13px] text-black/60 font-medium block mb-1">
                                        Note (optional)
                                    </label>
                                    <input
                                        type="text"
                                        value={chequeNote}
                                        onChange={(e) => setChequeNote(e.target.value)}
                                        placeholder="Any remarks…"
                                        className="w-full border border-black/10 bg-[#FDF7F5] p-3 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#7A1436]/30 focus:border-[#7A1436] transition"
                                    />
                                </div>

                                <button
                                    onClick={handleRecordCheque}
                                    disabled={
                                        chequeSubmitting ||
                                        chequeAmountInput <= 0 ||
                                        !chequeNumber.trim() ||
                                        !chequeDate
                                    }
                                    className="w-full bg-[#7A1436] hover:bg-[#5F0F29] text-white p-3 rounded-xl font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {chequeSubmitting
                                        ? "Recording..."
                                        : `Record Cheque — Rs ${formatNumber(
                                            chequeAmountInput
                                        )}`}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {showLedgerModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 z-50">
                    <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] shadow-xl flex flex-col">
                        {/* Header */}
                        <div className="p-4 sm:p-5 border-b border-black/5 flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-semibold text-[#2A0D14]">
                                    Customer Ledger
                                </h2>
                                <p className="text-[12px] text-black/40 mt-0.5">
                                    {customer.name} • {customer.phone}
                                </p>
                            </div>
                            <button
                                onClick={() => setShowLedgerModal(false)}
                                className="text-black/30 hover:text-black/60 transition text-lg leading-none"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Body */}
                        <div className="overflow-y-auto flex-1 p-4 sm:p-5 space-y-4">
                            {ledgerLoading && (
                                <div className="space-y-2">
                                    {[...Array(5)].map((_, i) => (
                                        <div key={i} className="h-10 rounded-lg bg-black/5 animate-pulse" />
                                    ))}
                                </div>
                            )}

                            {!ledgerLoading && ledger && (
                                <>
                                    {/* Summary cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                        <div className="bg-orange-50 border border-orange-200 rounded-xl p-3">
                                            <p className="text-[10px] font-semibold tracking-widest text-black/40 uppercase">
                                                Total Invoiced
                                            </p>
                                            <p className="font-mono font-bold text-[15px] text-orange-700 mt-1">
                                                Rs {ledger.summary.totalCredit.toLocaleString()}
                                            </p>
                                        </div>
                                        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
                                            <p className="text-[10px] font-semibold tracking-widest text-black/40 uppercase">
                                                Total Paid
                                            </p>
                                            <p className="font-mono font-bold text-[15px] text-rose-700 mt-1">
                                                Rs {ledger.summary.totalDebit.toLocaleString()}
                                            </p>
                                        </div>
                                        <div
                                            className={`rounded-xl p-3 border ${ledger.summary.balance > 0
                                                ? "bg-red-50 border-red-200"
                                                : "bg-rose-50 border-rose-200"
                                                }`}
                                        >
                                            <p className="text-[10px] font-semibold tracking-widest text-black/40 uppercase">
                                                Balance
                                            </p>
                                            <p
                                                className={`font-mono font-bold text-[15px] mt-1 ${ledger.summary.balance > 0
                                                    ? "text-red-700"
                                                    : "text-rose-700"
                                                    }`}
                                            >
                                                Rs {ledger.summary.balance.toLocaleString()}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Ledger table */}
                                    {ledger.entries.length === 0 ? (
                                        <div className="py-10 text-center text-black/30 text-sm">
                                            No ledger entries yet
                                        </div>
                                    ) : (
                                        <div className="border border-black/5 rounded-xl overflow-hidden">
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-[13px]">
                                                    <thead className="bg-gray-50 border-b border-black/5">
                                                        <tr>
                                                            <th className="px-3 py-2.5 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                                                Date
                                                            </th>
                                                            <th className="px-3 py-2.5 text-left font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                                                Type
                                                            </th>
                                                            <th className="px-3 py-2.5 text-right font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                                                Debit
                                                            </th>
                                                            <th className="px-3 py-2.5 text-right font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                                                Credit
                                                            </th>
                                                            <th className="px-3 py-2.5 text-right font-semibold text-[11px] uppercase tracking-widest text-black/40">
                                                                Balance
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {(() => {
                                                            let running = 0;
                                                            return ledger.entries.map((e) => {
                                                                running += e.credit - e.debit;
                                                                const badge = getLedgerTypeBadge(e.type);
                                                                return (
                                                                    <tr
                                                                        key={e.id}
                                                                        className="border-b border-black/5 last:border-0 hover:bg-[#FDF7F5] transition"
                                                                    >
                                                                        <td className="px-3 py-2.5 text-black/60 whitespace-nowrap">
                                                                            {new Date(e.date).toLocaleDateString("en-GB", {
                                                                                day: "2-digit",
                                                                                month: "short",
                                                                                year: "numeric",
                                                                            })}
                                                                        </td>
                                                                        <td className="px-3 py-2.5">
                                                                            <span
                                                                                className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full ${badge.color}`}
                                                                            >
                                                                                {badge.label}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-3 py-2.5 text-right font-mono text-rose-600">
                                                                            {e.debit > 0
                                                                                ? `Rs ${e.debit.toLocaleString()}`
                                                                                : "—"}
                                                                        </td>
                                                                        <td className="px-3 py-2.5 text-right font-mono text-orange-600">
                                                                            {e.credit > 0
                                                                                ? `Rs ${e.credit.toLocaleString()}`
                                                                                : "—"}
                                                                        </td>
                                                                        <td
                                                                            className={`px-3 py-2.5 text-right font-mono font-semibold ${running > 0
                                                                                ? "text-red-600"
                                                                                : "text-black/60"
                                                                                }`}
                                                                        >
                                                                            Rs {running.toLocaleString()}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            });
                                                        })()}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    <p className="text-[11px] text-black/40 text-center italic">
                                        Credit increases what the customer owes • Debit reduces it
                                    </p>
                                </>
                            )}
                        </div>

                        {/* Footer */}
                        <div className="p-4 border-t border-black/5 flex justify-end">
                            <button
                                onClick={() => setShowLedgerModal(false)}
                                className="px-4 py-2.5 bg-[#F7EAEA] hover:bg-[#EFD9DC] text-black/70 rounded-xl font-medium text-[14px] transition"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}