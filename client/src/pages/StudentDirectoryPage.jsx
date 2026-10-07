// StudentDirectoryPage.jsx — search and filter students
// Owner: Member 3 — Student & Advisor Admin

import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';

export default function StudentDirectoryPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filters, setFilters] = useState({
    major: '',
    semester: '',
    status: 'all'
  });

  useEffect(() => {
    // Mocking the data fetch based on user role
    // In real app: fetch(`/api/students?role=${user.role}`)
    const mockStudents = [
      { id: '1', fullName: 'Ahmed Ali', email: 'ahmed@student.guc.edu.eg', major: 'CS', semester: '4', status: 'active', advisor: 'Dr. Sarah' },
      { id: '2', fullName: 'Mona Hassan', email: 'mona@student.guc.edu.eg', major: 'EE', semester: '2', status: 'active', advisor: 'Dr. Sarah' },
      { id: '3', fullName: 'Omar Khaled', email: 'omar@student.guc.edu.eg', major: 'CS', semester: '6', status: 'warning', advisor: 'Dr. John' },
      { id: '4', fullName: 'Layla Zaki', email: 'layla@student.guc.edu.eg', major: 'ME', semester: '3', status: 'active', advisor: 'Dr. John' },
    ];

    // Advisor should only see their assigned students
    // For this mock, we simulate that Dr. Sarah is the current advisor
    const filteredByRole = user.role === 'advisor'
      ? mockStudents.filter(s => s.advisor === 'Dr. Sarah') // Mocking current advisor name
      : mockStudents;

    setStudents(filteredByRole);
    setLoading(false);
  }, [user]);

  const filteredStudents = students.filter(s => {
    const matchesSearch = s.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          s.id.includes(searchQuery);
    const matchesMajor = !filters.major || s.major === filters.major;
    const matchesSemester = !filters.semester || s.semester === filters.semester;
    const matchesStatus = filters.status === 'all' || s.status === filters.status;

    return matchesSearch && matchesMajor && matchesSemester && matchesStatus;
  });

  if (loading) return <div className="loading-state">Loading directory...</div>;

  return (
    <div className="directory-container">
      <div className="page-header">
        <h1>Student Directory</h1>
        <p className="muted">
          {user.role === 'advisor' ? 'Your assigned students' : 'All university students'}
        </p>
      </div>

      <div className="controls-card">
        <div className="search-row">
          <FormInput
            label="Search"
            placeholder="Student ID, name or email..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
          />
        </div>
        <div className="filter-row">
          <FormInput
            label="Major"
            as="select"
            options={[{value: 'CS', label: 'Computer Science'}, {value: 'EE', label: 'Electrical Eng'}, {value: 'ME', label: 'Mechanical Eng'}]}
            value={filters.major}
            onChange={(e) => setFilters({...filters, major: e.target.value})}
          />
          <FormInput
            label="Semester"
            as="select"
            options={[...Array(8).keys()].map(i => ({value: (i+1).toString(), label: `Semester ${i+1}`}))}
            value={filters.semester}
            onChange={(e) => setFilters({...filters, semester: e.target.value})}
          />
          <FormInput
            label="Status"
            as="select"
            options={[{value: 'all', label: 'All'}, {value: 'active', label: 'Active'}, {value: 'warning', label: 'Warning'}]}
            value={filters.status}
            onChange={(e) => setFilters({...filters, status: e.target.value})}
          />
        </div>
      </div>

      <div className="table-card">
        <table className="directory-table">
          <thead>
            <tr>
              <th>Student ID</th>
              <th>Full Name</th>
              <th>Major</th>
              <th>Semester</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredStudents.map(s => (
              <tr key={s.id}>
                <td>{s.id}</td>
                <td>{s.fullName}</td>
                <td>{s.major}</td>
                <td>{s.semester}</td>
                <td>
                  <span className={`status-badge ${s.status}`}>
                    {s.status}
                  </span>
                </td>
                <td>
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/students/${s.id}`)}>
                    View Details
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filteredStudents.length === 0 && (
          <div className="empty-state">No students match your criteria.</div>
        )}
      </div>

      <style>{`
        .directory-container {
          max-width: 1200px;
          margin: 0 auto;
          padding: 1rem 0;
          animation: fadeIn 0.3s ease;
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .page-header {
          margin-bottom: 2rem;
        }
        .page-header h1 {
          margin: 0;
          font-size: 1.75rem;
          color: var(--color-text);
        }
        .page-header .muted {
          color: var(--color-text-muted);
          font-size: 0.9rem;
        }
        .controls-card {
          background: var(--color-surface);
          padding: 1.5rem;
          border-radius: 12px;
          border: 1px solid var(--color-border);
          box-shadow: 0 2px 10px rgba(0,0,0,0.03);
          margin-bottom: 2rem;
        }
        .search-row {
          margin-bottom: 1.5rem;
        }
        .search-input {
          max-width: 400px;
        }
        .filter-row {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
        }
        .table-card {
          background: var(--color-surface);
          border-radius: 12px;
          border: 1px solid var(--color-border);
          box-shadow: 0 2px 10px rgba(0,0,0,0.03);
          overflow-x: auto; /* wide table scrolls inside the card on phones */
        }
        .directory-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
        }
        .directory-table th {
          background: var(--color-surface-muted);
          padding: 1rem;
          font-size: 0.85rem;
          color: var(--color-text-muted);
          text-transform: uppercase;
          border-bottom: 2px solid var(--color-border);
        }
        .directory-table td {
          padding: 1rem;
          border-bottom: 1px solid var(--color-border);
          font-size: 0.9rem;
          color: var(--color-text);
        }
        .directory-table tr:hover {
          background: var(--color-surface-muted);
        }
        .status-badge {
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: capitalize;
        }
        .status-badge.active {
          background: var(--color-primary-soft);
          color: var(--color-primary);
        }
        .status-badge.warning {
          background: var(--color-danger-soft);
          color: var(--color-danger);
        }
        .empty-state {
          text-align: center;
          padding: 3rem;
          color: var(--color-text-muted);
        }
      `}</style>
    </div>
  );
}
