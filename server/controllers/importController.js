import Course from '../models/Course.js';
import { AppError } from '../middleware/errorHandler.js';

export async function bulkImportCourses(req, res) {
  const { csvString } = req.body;
  if (!csvString) throw new AppError('CSV string is required', 400);

  const lines = csvString.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length < 2) throw new AppError('CSV must contain a header and at least one data row', 400);

  const headers = lines[0].split(',').map(h => h.trim());
  const errors = [];
  const rowsToUpsert = [];
  const seenCodes = new Set();

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].split(',');
    if (line.length !== headers.length) {
      errors.push(`Row ${i + 1}: Column count mismatch`);
      continue;
    }

    const row = {};
    headers.forEach((header, index) => {
      let value = line[index]?.trim();

      // Handle array fields separated by |
      if (header === 'majors' || header === 'prerequisites') {
        value = value ? value.split('|').map(v => v.trim()) : [];
      }
      row[header] = value;
    });

    // Clean up Course Code (e.g., "csen 101" -> "CSEN 101")
    if (row.code) {
      row.code = row.code.toUpperCase().replace(/([a-z]+)\s*(\d+)/i, '$1 $2');
    }

    // Check for duplicate codes within the same file
    if (seenCodes.has(row.code)) {
      errors.push(`Row ${i + 1}: Duplicate course code ${row.code}`);
    }
    seenCodes.add(row.code);

    // Validate using the Mongoose schema without saving
    const doc = new Course(row);
    const validationErr = doc.validateSync();
    if (validationErr) {
      const msg = Object.values(validationErr.errors).map(e => e.message).join(', ');
      errors.push(`Row ${i + 1}: ${msg}`);
    } else {
      rowsToUpsert.push(row);
    }
  }

  if (errors.length > 0) {
    throw new AppError(`Import failed:\n${errors.join('\n')}`, 400);
  }

  // Perform bulkWrite (Upsert: Update if exists, otherwise Insert)
  const ops = rowsToUpsert.map(r => ({
    updateOne: {
      filter: { code: r.code },
      update: { $set: r },
      upsert: true,
    },
  }));

  const result = await Course.bulkWrite(ops);

  res.status(201).json({
    message: `Successfully imported ${rowsToUpsert.length} courses`,
    upsertedCount: result.upsertedCount,
    modifiedCount: result.modifiedCount,
  });
}
