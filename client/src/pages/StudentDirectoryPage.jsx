// StudentDirectoryPage.jsx — every student, searchable and filterable
// Owner: Member 3 — Student & Advisor Admin
//
// Req 6-9 (coordinator, admin): search by name, GUC email or student ID, and
// filter by type, major, semester, standing and account status. Click a row to
// open the student's details.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Table from '../components/Table';
import FormInput from '../components/FormInput';
import Button from '../components/Button';
import { getErrorMessage } from '../services/api';
import { listStudents } from '../services/studentApi';
import { MAJORS, STANDINGS, capitalize } from '../constants';

const EMPTY = { search: '', studentType: '', major: '', currentSemester: '', academicStanding: '', isActive: '' };

export default function StudentDirectoryPage() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(EMPTY);
  const [query, setQuery] = useState(EMPTY); // what was last sent to the server
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // wait a moment after typing before searching
  useEffect(() => {
    const t = setTimeout(() => setQuery(filters), 300);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== ''));
    listStudents(params)
      .then((data) => {
        if (cancelled) return;
        setRows(data.items);
        setError('');
      })
      .catch((err) => !cancelled && setError(getErrorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [query]);

  const change = (e) => setFilters((f) => ({ ...f, [e.target.name]: e.target.value }));
  const hasFilters = Object.values(filters).some((v) => v !== '');

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Students</h1>
          <p className="subtitle">Every student in the system. Click a student to see their details.</p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <FormInput className="grow" label="Search" name="search" value={filters.search} onChange={change} placeholder="Name, GUC email or student ID" />
          <FormInput label="Type" as="select" name="studentType" value={filters.studentType} onChange={change} placeholder="All types"
            options={[{ value: 'normal', label: 'Normal' }, { value: 'advising', label: 'Advising' }]} />
          <FormInput label="Major" as="select" name="major" value={filters.major} onChange={change} placeholder="All majors" options={MAJORS.map((m) => ({ value: m }))} />
          <FormInput label="Semester" as="select" name="currentSemester" value={filters.currentSemester} onChange={change} placeholder="Any"
            options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1) }))} />
          <FormInput label="Standing" as="select" name="academicStanding" value={filters.academicStanding} onChange={change} placeholder="Any" options={STANDINGS.map((s) => ({ value: s }))} />
          <FormInput label="Account" as="select" name="isActive" value={filters.isActive} onChange={change} placeholder="Any"
            options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Deactivated' }]} />
        </div>
        <div className="row">
          <Button variant="secondary" size="sm" onClick={() => setFilters(EMPTY)} disabled={!hasFilters}>Clear filters</Button>
          <span className="muted">{loading ? 'Searching…' : `${rows.length} student${rows.length === 1 ? '' : 's'}`}</span>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <Table
          columns={[
            { key: 'studentId', header: 'Student ID' },
            { key: 'fullName', header: 'Name' },
            { key: 'email', header: 'GUC email' },
            { key: 'studentType', header: 'Type', render: (r) => capitalize(r.studentType) },
            { key: 'major', header: 'Major' },
            { key: 'currentSemester', header: 'Semester' },
            {
              key: 'academicStanding',
              header: 'Standing',
              render: (r) => <span className={`badge ${r.academicStanding === 'Probation' ? 'badge-warning' : 'badge-success'}`}>{r.academicStanding}</span>,
            },
            { key: 'isActive', header: 'Account', render: (r) => (r.isActive ? <span className="badge badge-primary">Active</span> : <span className="badge badge-danger">Deactivated</span>) },
          ]}
          rows={rows}
          loading={loading && rows.length === 0}
          emptyMessage="No students match these filters"
          onRowClick={(row) => navigate(`/students/${row._id}`)}
        />
      </div>
    </>
  );
}
