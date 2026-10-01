import Course from '../models/Course.js';

/**
 * ImportController
 * Handles bulk CSV importing of courses.
 */
export const bulkImportCourses = async (req, res) => {
  try {
    const csvData = req.body.csvString;
    if (!csvData) {
      return res.status(400).json({ success: false, error: 'No CSV data provided' });
    }

    const lines = csvData.split('\\n').filter(line => line.trim() !== '');
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const rows = lines.slice(1);

    const coursesToImport = [];
    const errors = [];

    rows.forEach((line, index) => {
      const values = line.split(',');
      if (values.length !== headers.length) {
        errors.push(`Row ${index + 2}: Column count mismatch`);
        return;
      }

      const rowData = {};
      headers.forEach((header, i) => {
        rowData[header] = values[i]?.trim();
      });

      if (!rowData.code || !rowData.name || !rowData.creditHours || !rowData.type || !rowData.major) {
        errors.push(`Row ${index + 2}: Missing required fields`);
        return;
      }

      if (isNaN(rowData.creditHours)) {
        errors.push(`Row ${index + 2}: Credit hours must be a number`);
        return;
      }

      const validTypes = ['Core', 'Elective', 'General'];
      if (!validTypes.includes(rowData.type)) {
        errors.push(`Row ${index + 2}: Invalid type '${rowData.type}'. Must be Core, Elective, or General`);
        return;
      }

      coursesToImport.push(rowData);
    });

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'CSV import failed. Please fix the following errors:',
        errors: errors
      });
    }

    await Course.insertMany(coursesToImport);

    res.status(201).json({
      success: true,
      message: `Successfully imported ${coursesToImport.length} courses!`
    });

  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
};
