// transcriptPdf.js — builds the transcript PDF file and downloads it
// Owner: Member 1 (Req 56)
//
//   import { downloadTranscriptPdf } from '../lib/transcriptPdf';
//   await downloadTranscriptPdf(student, transcript);
//
// student    = history.student from GET /api/academic/history/:studentId
// transcript = GET /api/academic/transcript/:studentId?year=YYYY/YYYY
// The PDF libraries are loaded only when the button is clicked, so pages stay fast.

const RESULT = { passed: 'Passed', failed: 'Failed', unattended: 'Unattended' };

export async function downloadTranscriptPdf(student, transcript) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const left = 40;
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 50;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('German University in Cairo', left, y);
  y += 22;
  doc.setFontSize(13);
  doc.text(`Academic Transcript ${transcript.academicYear}`, left, y);

  y += 24;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const lines = [
    `Student: ${student.fullName}`,
    `Student ID: ${student.studentId}`,
    `Faculty / Major: ${student.faculty || 'MET'} / ${student.major}`,
    `Current semester: ${student.currentSemester}`,
  ];
  lines.forEach((line) => {
    doc.text(line, left, y);
    y += 14;
  });

  transcript.terms.forEach((t) => {
    y += 26;
    if (y > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      y = 50;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(t.term, left, y);

    autoTable(doc, {
      startY: y + 8,
      margin: { left, right: left },
      head: [['Code', 'Course', 'Credit hours', 'Grade', 'Result']],
      body: t.courses.map((c) => [c.code, c.name, String(c.creditHours), c.grade || '-', RESULT[c.status] || c.status]),
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [178, 34, 34], textColor: 255 },
      columnStyles: {
        0: { cellWidth: 75 },
        2: { cellWidth: 75, halign: 'center' },
        3: { cellWidth: 55, halign: 'center' },
        4: { cellWidth: 75 },
      },
    });

    y = doc.lastAutoTable.finalY + 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${t.passedHours} of ${t.attemptedHours} credit hours passed`, left, y);
  });

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Year total: ${transcript.totals.passedHours} of ${transcript.totals.attemptedHours} credit hours passed`,
    left,
    y
  );

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Generated ${new Date().toLocaleDateString('en-GB')}`, left, doc.internal.pageSize.getHeight() - 20);
    doc.text(`Page ${i} of ${pages}`, pageWidth - left, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }

  doc.save(`Transcript_${student.studentId}_${transcript.academicYear.replace('/', '-')}.pdf`);
}
