// AdvisorsPage.jsx — who advises, and who is advised by whom
// Owner: Member 3 — Student & Advisor Admin
//
// Req 11: add an advisor to the advising system by GUC email
// Req 12-13: remove an advisor (with a confirmation; they are emailed)
// Req 14: assign or reassign an advisor to an advising student

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { addAdvisor, removeAdvisor, assignAdvisor } from '../services/studentApi';
import { getFilterOptions, listAdvisingStudents } from '../services/advisingApi';

export default function AdvisorsPage() {
  const [advisors, setAdvisors] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });

  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null); // email waiting for confirmation
  const [busy, setBusy] = useState(false);
  const [assign, setAssign] = useState({ studentId: '', advisorId: '' });
  const [assigning, setAssigning] = useState(false);

  const load = useCallback(async () => {
    const [options, list] = await Promise.all([getFilterOptions(), listAdvisingStudents()]);
    setAdvisors(options.advisors);
    setStudents(list.items);
  }, []);

  useEffect(() => {
    load()
      .catch((err) => setMessage({ type: 'error', text: getErrorMessage(err) }))
      .finally(() => setLoading(false));
  }, [load]);

  const say = (type, text) => setMessage({ type, text });

  const handleAdd = async (e) => {
    e.preventDefault();
    setAdding(true);
    try {
      const data = await addAdvisor(email.trim());
      say('success', `${data.advisor.fullName} was added and emailed.`);
      setEmail('');
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      const data = await removeAdvisor(removing);
      say('success', `${data.advisor.fullName} was removed from the advising system and emailed.`);
      setRemoving(null);
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    setAssigning(true);
    try {
      const data = await assignAdvisor(assign.studentId, assign.advisorId);
      say('success', `${data.student.fullName} is now advised by ${data.student.advisor.fullName}.`);
      setAssign({ studentId: '', advisorId: '' });
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  const countFor = (email) => students.filter((s) => s.advisor?.email === email).length;
  const selectedStudent = students.find((s) => s.studentId === assign.studentId);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Advisors</h1>
          <p className="subtitle">Add advisors to the advising system and decide who advises each student.</p>
        </div>
        <div className="actions">
          <Link to="/advising" className="btn btn-secondary">Advising students</Link>
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="grid-2">
        <div className="card">
          <h2>Add an advisor</h2>
          <form onSubmit={handleAdd}>
            <FormInput label="Advisor's GUC email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="name@guc.edu.eg" hint="They must already have an advisor account." required />
            <Button type="submit" loading={adding} disabled={!email.trim()}>Add to advising system</Button>
          </form>
        </div>

        <div className="card">
          <h2>Assign an advisor</h2>
          <form onSubmit={handleAssign}>
            <FormInput label="Advising student" as="select" value={assign.studentId} placeholder="Choose a student"
              onChange={(e) => setAssign((a) => ({ ...a, studentId: e.target.value }))}
              options={students.map((s) => ({ value: s.studentId, label: `${s.fullName} (${s.studentId})` }))} required />
            <FormInput label="Advisor" as="select" value={assign.advisorId} placeholder="Choose an advisor"
              onChange={(e) => setAssign((a) => ({ ...a, advisorId: e.target.value }))}
              options={advisors.map((a) => ({ value: a._id, label: a.fullName }))}
              hint={selectedStudent ? `Current advisor: ${selectedStudent.advisor?.fullName || 'none'}` : undefined} required />
            <Button type="submit" loading={assigning} disabled={!assign.studentId || !assign.advisorId}>
              {selectedStudent?.advisor ? 'Reassign advisor' : 'Assign advisor'}
            </Button>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Advisors in the advising system</h2>
          <span className="badge badge-primary">{advisors.length}</span>
        </div>
        {removing && (
          <div className="alert alert-info">
            <div className="row">
              <span>Remove {removing} from the advising system? Their students will need a new advisor.</span>
              <Button variant="danger" size="sm" loading={busy} onClick={handleRemove}>Yes, remove</Button>
              <Button variant="secondary" size="sm" onClick={() => setRemoving(null)}>Cancel</Button>
            </div>
          </div>
        )}
        <Table
          loading={loading}
          columns={[
            { key: 'fullName', header: 'Name' },
            { key: 'email', header: 'GUC email' },
            { key: 'students', header: 'Students', render: (a) => countFor(a.email) },
            { key: 'actions', header: '', render: (a) => <Button variant="ghost" size="sm" onClick={() => setRemoving(a.email)}>Remove</Button> },
          ]}
          rows={advisors}
          emptyMessage="No advisors in the advising system yet"
        />
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Advising students and their advisors</h2>
        </div>
        <Table
          loading={loading}
          columns={[
            { key: 'studentId', header: 'Student ID' },
            { key: 'fullName', header: 'Name' },
            { key: 'major', header: 'Major' },
            { key: 'advisor', header: 'Advisor', render: (s) => (s.advisor ? s.advisor.fullName : <span className="badge badge-warning">Not assigned</span>) },
          ]}
          rows={students}
          emptyMessage="No advising students"
        />
      </div>
    </>
  );
}
