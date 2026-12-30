import { dashboardRepository } from '@/repositories/dashboard.repository';
import { getPeriodRange, getIstDateParts, Period, PeriodRange } from '@/lib/period';
import { getInvoiceBalance, round2 } from '@/lib/balance';

const TOP_PENDING_VENDORS_LIMIT = 5;
const TOP_LINE_LIMIT = 5;
const RECENT_ACTIVITY_LIMIT = 15;

type InvoiceRow = Awaited<ReturnType<typeof dashboardRepository.findInvoicesInRange>>[number];
type VendorPayableRow = Awaited<
  ReturnType<typeof dashboardRepository.findVendorPayables>
>[number];
type ProductRow = Awaited<ReturnType<typeof dashboardRepository.findActiveProducts>>[number];
type CustomerRow = Awaited<ReturnType<typeof dashboardRepository.findAllCustomers>>[number];
type OpenInvoiceRow = Awaited<
  ReturnType<typeof dashboardRepository.findOpenInvoicesForAging>
>[number];

type ActivityType = 'dispatch' | 'invoice' | 'payment' | 'purchase';

interface ActivityItem {
  type: ActivityType;
  id: string;
  label: string;
  amount: number;
  date: string;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export class DashboardService {
  async getDashboard(period: Period) {
    const settings = await dashboardRepository.findSettings();
    const financialYearStartMonth = settings?.financialYearStart ?? 4;
    const now = new Date();
    const range = getPeriodRange(period, now, financialYearStartMonth);
    // Immediately-preceding period of the same length: the period that contains the
    // instant just before this one starts (previous month, or previous FY).
    const previousRange = getPeriodRange(
      period,
      new Date(range.start.getTime() - 1),
      financialYearStartMonth
    );

    const [
      invoices,
      collected,
      previousInvoices,
      previousCollected,
      vendorPayables,
      topLineSales,
      products,
      customers,
      onAccountCredit,
      openInvoices,
      recentActivity,
    ] = await Promise.all([
      dashboardRepository.findInvoicesInRange(range),
      dashboardRepository.sumPaymentsInRange(range),
      dashboardRepository.findInvoicesInRange(previousRange),
      dashboardRepository.sumPaymentsInRange(previousRange),
      dashboardRepository.findVendorPayables(),
      dashboardRepository.findTopProductLineSalesInRange(range),
      dashboardRepository.findActiveProducts(),
      dashboardRepository.findAllCustomers(),
      dashboardRepository.sumOnAccountCredit(),
      dashboardRepository.findOpenInvoicesForAging(),
      this.getRecentActivity(),
    ]);

    return {
      period,
      periodRange: { start: range.start.toISOString(), end: range.end.toISOString() },
      revenue: this.buildRevenue(invoices, collected, previousInvoices, previousCollected),
      vendorPayables: this.buildVendorPayables(vendorPayables),
      onAccountCredit,
      receivablesAging: this.buildAging(openInvoices, now),
      salesChart: this.buildSalesChart(period, invoices, range),
      topLineChart: topLineSales.slice(0, TOP_LINE_LIMIT),
      lowStock: this.buildLowStock(products),
      creditHealth: this.buildCreditHealth(customers),
      recentActivity,
    };
  }

  /** Percent change vs the previous period, or null when the previous figure is 0 (undefined). */
  private percentChange(current: number, previous: number): number | null {
    if (previous === 0) return null;
    return round2(((current - previous) / previous) * 100);
  }

  private buildRevenue(
    invoices: InvoiceRow[],
    collected: number,
    previousInvoices: InvoiceRow[],
    previousCollected: number
  ) {
    const invoiced = invoices.reduce((sum, invoice) => sum + Number(invoice.totalAmount), 0);
    const previousInvoiced = previousInvoices.reduce(
      (sum, invoice) => sum + Number(invoice.totalAmount),
      0
    );
    return {
      invoiced,
      collected,
      invoicedChangePct: this.percentChange(invoiced, previousInvoiced),
      collectedChangePct: this.percentChange(collected, previousCollected),
    };
  }

  // Buckets each open invoice's live balanceDue by age from its effective date (asOfDate
  // for opening balances, else invoice date). Sum of buckets = total open invoice balances;
  // this equals Outstanding (Customers) when there is no unapplied on-account credit, and
  // differs from it by exactly the On-Account Credit figure when there is.
  private buildAging(invoices: OpenInvoiceRow[], now: Date) {
    let bucket0_30 = 0;
    let bucket31_60 = 0;
    let bucket60plus = 0;

    for (const invoice of invoices) {
      const balance = getInvoiceBalance(
        invoice.totalAmount,
        invoice.paymentAllocations.map((a) => ({
          amount: a.amount,
          paymentStatus: a.payment.status,
        }))
      );
      if (balance <= 0.005) continue;

      const basis = invoice.asOfDate ?? invoice.date;
      const ageDays = Math.floor((now.getTime() - basis.getTime()) / 86_400_000);

      if (ageDays <= 30) bucket0_30 += balance;
      else if (ageDays <= 60) bucket31_60 += balance;
      else bucket60plus += balance;
    }

    bucket0_30 = round2(bucket0_30);
    bucket31_60 = round2(bucket31_60);
    bucket60plus = round2(bucket60plus);

    return {
      bucket0_30,
      bucket31_60,
      bucket60plus,
      total: round2(bucket0_30 + bucket31_60 + bucket60plus),
    };
  }

  private buildVendorPayables(vendorPayables: VendorPayableRow[]) {
    let total = 0;
    const withAmountDue = vendorPayables.map((v) => {
      const amountDue = v.totalAmount - v.paidAmount;
      total += amountDue;
      return { vendorId: v.vendorId, vendorName: v.vendorName, amountDue };
    });

    const topPendingVendors = withAmountDue
      .filter((vendor) => vendor.amountDue > 0)
      .sort((a, b) => b.amountDue - a.amountDue)
      .slice(0, TOP_PENDING_VENDORS_LIMIT);

    return { total, topPendingVendors };
  }

  private buildSalesChart(period: Period, invoices: InvoiceRow[], range: PeriodRange) {
    const buckets = new Map<string, number>();

    if (period === 'month') {
      const startParts = getIstDateParts(range.start);
      const endParts = getIstDateParts(range.end);
      let cursor = new Date(Date.UTC(startParts.year, startParts.month, startParts.day));
      const endCursor = new Date(Date.UTC(endParts.year, endParts.month, endParts.day));
      while (cursor < endCursor) {
        const y = cursor.getUTCFullYear();
        const m = cursor.getUTCMonth();
        const d = cursor.getUTCDate();
        buckets.set(`${y}-${pad(m + 1)}-${pad(d)}`, 0);
        cursor = new Date(Date.UTC(y, m, d + 1));
      }
    } else {
      const startParts = getIstDateParts(range.start);
      for (let i = 0; i < 12; i += 1) {
        const cursor = new Date(Date.UTC(startParts.year, startParts.month + i, 1));
        buckets.set(`${cursor.getUTCFullYear()}-${pad(cursor.getUTCMonth() + 1)}`, 0);
      }
    }

    for (const invoice of invoices) {
      const { year, month, day } = getIstDateParts(invoice.date);
      const label =
        period === 'month' ? `${year}-${pad(month + 1)}-${pad(day)}` : `${year}-${pad(month + 1)}`;
      buckets.set(label, (buckets.get(label) ?? 0) + Number(invoice.totalAmount));
    }

    return [...buckets.entries()]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([label, amount]) => ({ label, amount }));
  }

  private buildLowStock(products: ProductRow[]) {
    return products
      .filter((product) => Number(product.currentStock) <= Number(product.lowerStockLimit))
      .map((product) => ({
        productId: product.id,
        productName: product.name,
        currentStock: Number(product.currentStock),
        lowerStockLimit: Number(product.lowerStockLimit),
        lineId: product.line.id,
        lineName: product.line.name,
      }));
  }

  private buildCreditHealth(customers: CustomerRow[]) {
    let totalOutstanding = 0;
    const breachedCustomers: {
      customerId: string;
      customerName: string;
      outstandingBalance: number;
      creditLimit: number;
    }[] = [];

    for (const customer of customers) {
      const outstandingBalance = Number(customer.outstandingBalance);
      const creditLimit = Number(customer.creditLimit);
      totalOutstanding += outstandingBalance;

      // creditLimit === 0 means "not yet configured", never a breach.
      if (creditLimit > 0 && outstandingBalance > creditLimit) {
        breachedCustomers.push({
          customerId: customer.id,
          customerName: customer.firmName,
          outstandingBalance,
          creditLimit,
        });
      }
    }

    breachedCustomers.sort(
      (a, b) => b.outstandingBalance - b.creditLimit - (a.outstandingBalance - a.creditLimit)
    );

    return { totalOutstanding, breachedCustomers };
  }

  private async getRecentActivity(): Promise<ActivityItem[]> {
    const [dispatchEntries, invoices, payments, purchases] = await Promise.all([
      dashboardRepository.findRecentDispatchEntries(RECENT_ACTIVITY_LIMIT),
      dashboardRepository.findRecentInvoices(RECENT_ACTIVITY_LIMIT),
      dashboardRepository.findRecentPayments(RECENT_ACTIVITY_LIMIT),
      dashboardRepository.findRecentPurchases(RECENT_ACTIVITY_LIMIT),
    ]);

    const items: ActivityItem[] = [
      ...dispatchEntries.map((entry) => ({
        type: 'dispatch' as const,
        id: entry.id,
        label: `Dispatch ${entry.challanNo} to ${entry.customer.firmName}`,
        amount: Number(entry.totalAmount),
        date: entry.date.toISOString(),
      })),
      ...invoices.map((invoice) => ({
        type: 'invoice' as const,
        id: invoice.id,
        label: `Invoice ${invoice.invoiceNo} to ${invoice.customer.firmName}`,
        amount: Number(invoice.totalAmount),
        date: invoice.date.toISOString(),
      })),
      ...payments.map((payment) => ({
        type: 'payment' as const,
        id: payment.id,
        label: `Payment received from ${payment.customer.firmName}`,
        amount: Number(payment.amount),
        date: payment.date.toISOString(),
      })),
      ...purchases.map((purchase) => ({
        type: 'purchase' as const,
        id: purchase.id,
        label: `Purchase ${purchase.purchaseNo} from ${purchase.vendor.name}`,
        amount: Number(purchase.totalAmount),
        date: purchase.date.toISOString(),
      })),
    ];

    return items.sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, RECENT_ACTIVITY_LIMIT);
  }
}

export const dashboardService = new DashboardService();
