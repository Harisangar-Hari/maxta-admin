//src/api/cashDashboard.ts
import { api } from "./axios";


export interface CashEntry {

    id: string;

    date: string;

    type: "IN" | "OUT";

    amount: number;

    category: string;

    referenceId: string;

    description: string;

    createdAt: string;

}


export interface DailyCashDashboard {
    date: string;
    totalIn: number;
    totalOut: number;
    balance: number;

    // Add these:
    cashSales: number;
    cardSales: number;
    creditSales: number;
    grandTotal: number;

    entries: CashEntry[];
}


export const getDailyCash = async (
    date: string
): Promise<DailyCashDashboard> => {

    const res = await api.get(`/cash-dashboard/daily?date=${date}`);

    const data = res.data;

    return {
        date: data.date,
        totalIn: Number(data.totalIn ?? 0),
        totalOut: Number(data.totalOut ?? 0),
        balance: Number(data.balance ?? 0),

        // ✅ NEW FIELDS YOU WERE MISSING!
        cashSales: Number(data.cashSales ?? 0),
        cardSales: Number(data.cardSales ?? 0),
        creditSales: Number(data.creditSales ?? 0),
        grandTotal: Number(data.grandTotal ?? 0),

        entries: (data.entries ?? []).map((e: any) => ({
            id: e.Id,
            date: e.Date,
            type: e.Type,
            amount: Number(e.Amount ?? 0),
            category: e.Category,
            referenceId: e.ReferenceId,
            description: e.Description,
            createdAt: e.CreatedAt
        }))
    };
};

export const addManualCash = async (data: any) => {

    const res = await api.post(
        "/cash-dashboard/manual",
        data
    );

    return res.data;

};

// ============================
// MANUAL CASH ENTRIES (new)
// ============================
export interface ManualEntry {
    id: string;
    date: string;
    type: 'IN' | 'OUT';
    amount: number;
    category: string;
    description: string;
    runningBalance: number;
}

export interface ManualCashResponse {
    entries: ManualEntry[];
    totals: {
        filteredIn: number;
        filteredOut: number;
        filteredBalance: number;
        allTimeIn: number;
        allTimeOut: number;
        allTimeBalance: number;
        count: number;
    };
}

export const getManualCashEntries = async (filters?: {
    type?: 'IN' | 'OUT';
    category?: string;
    startDate?: string;
    endDate?: string;
}): Promise<ManualCashResponse> => {
    const res = await api.get('/cash-dashboard/manual-entries', {
        params: filters || {},
    });

    const map = (e: any): ManualEntry => ({
        id: e.id,
        date: e.date,
        type: e.type,
        amount: Number(e.amount || 0),
        category: e.category,
        description: e.description,
        runningBalance: Number(e.runningBalance || 0),
    });

    return {
        entries: (res.data.entries || []).map(map),
        totals: {
            filteredIn: Number(res.data.totals?.filteredIn || 0),
            filteredOut: Number(res.data.totals?.filteredOut || 0),
            filteredBalance: Number(res.data.totals?.filteredBalance || 0),
            allTimeIn: Number(res.data.totals?.allTimeIn || 0),
            allTimeOut: Number(res.data.totals?.allTimeOut || 0),
            allTimeBalance: Number(res.data.totals?.allTimeBalance || 0),
            count: Number(res.data.totals?.count || 0),
        },
    };
};

export const createManualCashEntry = async (data: {
    type: 'IN' | 'OUT';
    amount: number;
    category: string;
    description: string;
}) => {
    const res = await api.post('/cash-dashboard/manual-entries', data);
    return res.data;
};

export const deleteManualCashEntry = async (id: string) => {
    const res = await api.delete(`/cash-dashboard/manual-entries/${id}`);
    return res.data;
};