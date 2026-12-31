import { describe, it, expect } from 'vitest';
import { renderInvoicePdf, type InvoiceSnapshot } from './invoice-pdf';

const legacySnapshot: InvoiceSnapshot = {
  company: {
    name: 'DigiERP Ink Distributors',
    address: 'Ahmedabad, Gujarat',
    state: 'Gujarat',
    gstin: '24AAAAA0000A1Z5',
    pan: 'AAAAA0000A',
  },
  customer: {
    firmName: 'Legacy Customer Pvt Ltd',
    address: '123 Main Rd',
    city: 'Ahmedabad',
    state: 'Gujarat',
    gstin: '24BBBBB0000B1Z5',
  },
  invoice: {
    invoiceNo: 'INV-2627-001',
    date: '2026-07-07T00:00:00.000Z',
    place: 'Ahmedabad',
    transport: 'By Road',
  },
  dispatchReference: {
    challanNo: 'CH-001',
    dispatchDate: '2026-07-01T00:00:00.000Z',
  },
  items: [
    {
      productName: 'Ink Red',
      lineName: 'Premium UV Ink',
      printedName: 'Premium UV Ink – Red – 1 LTR',
      hsnCode: '3215',
      quantity: 2,
      unit: 'LTR',
      price: 500,
      cgst: 90,
      sgst: 90,
      igst: 0,
      lineTotal: 1180,
    },
  ],
  totals: {
    totalAmount: 1180,
    totalCgst: 90,
    totalSgst: 90,
    totalIgst: 0,
  },
};

describe('renderInvoicePdf snapshot compatibility', () => {
  it('renders a legacy snapshot that omits billingProfileId and account', async () => {
    const buffer = await renderInvoicePdf(legacySnapshot);
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
  });

  it('renders a snapshot that includes billingProfileId and account metadata', async () => {
    const buffer = await renderInvoicePdf({
      ...legacySnapshot,
      customer: {
        ...legacySnapshot.customer,
        firmName: 'Sister Billing Entity LLP',
        state: 'Maharashtra',
        gstin: '27CCCCC0000C1Z5',
      },
      billingProfileId: 'bp-2',
      account: {
        customerId: 'cust-1',
        firmName: 'Account Customer Pvt Ltd',
      },
    });
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.subarray(0, 4).toString('ascii')).toBe('%PDF');
  });
});
