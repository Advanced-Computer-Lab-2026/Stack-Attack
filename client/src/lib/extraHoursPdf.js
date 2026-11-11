// extraHoursPdf.js — builds an extra-hours payment receipt or deferred-payment confirmation PDF
// Owner: Member 3 (Req 94)
//
//   import { downloadPaymentDocument } from '../lib/extraHoursPdf';
//   await downloadPaymentDocument(doc);      // doc = GET /api/extra-hours/me/payments/:id/document
//
// A paid receipt shows the payment method and transaction reference. A deferred-payment
// confirmation shows the installment, amount due and confirmation date, and is never
// titled or worded as a paid receipt. The PDF libraries load only when the button is clicked.

const egp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;
const formatDate = (value) => (value ? new Date(value).toLocaleString() : '-');
// The built-in PDF font has no long dash; keep the text plain
const plain = (text) => String(text ?? '-').replace(/[–—]/g, '-');

export const METHOD_LABEL = { wallet: 'Wallet', gateway: 'Card (payment gateway)' };

export async function downloadPaymentDocument(data) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const left = 40;
  let y = 50;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('German University in Cairo', left, y);
  y += 22;
  doc.setFontSize(13);
  doc.text(data.title, left, y);
  if (data.kind === 'deferral') {
    y += 16;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.text('This is NOT a payment receipt. The amount below has not been paid yet.', left, y);
  }

  y += 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = [
    `Student: ${data.student.fullName}`,
    `Student ID: ${data.student.studentId}`,
    `Term: ${plain(data.term)}`,
  ];
  if (data.kind === 'receipt') {
    lines.push(
      `Amount paid: ${egp(data.amount)}`,
      `Payment method: ${METHOD_LABEL[data.method] ?? data.method}`,
      `Transaction reference: ${data.transactionReference}`,
      `Paid on: ${formatDate(data.paidAt)}`
    );
    if (data.refundedAt) lines.push(`Refunded on: ${formatDate(data.refundedAt)}`);
  } else {
    lines.push(
      `Amount due: ${egp(data.amountDue)}`,
      `Added to installment: ${plain(data.installment)}`,
      `Deferred-charge reference: ${data.deferredChargeReference}`,
      `Confirmed on: ${formatDate(data.confirmedAt)}`
    );
  }
  lines.forEach((line) => {
    doc.text(line, left, y);
    y += 14;
  });

  autoTable(doc, {
    startY: y + 12,
    margin: { left, right: left },
    head: [['Code', 'Course', 'Type', 'Extra hours', 'Price / hour', 'Subtotal']],
    body: data.courses.map((c) => [
      c.code,
      c.name,
      c.isRepeat ? 'Repeated' : 'New',
      String(c.hours),
      egp(c.pricePerHour),
      egp(c.subtotal),
    ]),
    foot: [['', 'Total', '', String(data.requestedHours), '', egp(data.amount)]],
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 4 },
    headStyles: { fillColor: [178, 34, 34], textColor: 255 },
    footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold' },
  });

  const ref = data.kind === 'receipt' ? data.transactionReference : data.deferredChargeReference;
  doc.save(`${data.kind === 'receipt' ? 'receipt' : 'deferred-payment-confirmation'}-${ref}.pdf`);
}
