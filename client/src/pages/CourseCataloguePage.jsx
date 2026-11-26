// CourseCataloguePage.jsx — academic terms and the course catalogue (admin)
// Owner: Member 4 — Terms, Courses & Offerings
//
// Req 16-17: create terms with their key dates, and choose the current term
// Req 18-21: add, edit, search and delete courses
// Req 128:   import many courses at once from a CSV file

import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { listTerms, createTerm, updateTerm, listCourses, createCourse, updateCourse, deleteCourse, importCourses } from '../services/courseApi';
import { MAJORS, TERM_SEASONS, COURSE_TYPES, OFFERING_SEASONS, formatDate, capitalize } from '../constants';

const EMPTY_TERM = {
  academicYear: '', season: 'Winter', startDate: '', endDate: '', teachingStart: '', teachingEnd: '',
  advisingDeadline: '', swapDeadline: '', isCurrent: false,
};
const EMPTY_COURSE = {
  code: '', name: '', creditHours: '', lectureHours: '', tutorialHours: '', labHours: '', courseType: 'core',
  majors: ['CSEN'], recommendedSemester: '', offeringSeason: 'Any', prerequisites: '',
};
const CSV_HEADER = 'code,name,creditHours,courseType,majors,recommendedSemester,offeringSeason,prerequisites';

export default function CourseCataloguePage() {
  const [tab, setTab] = useState('courses');
  const [terms, setTerms] = useState([]);
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  const say = (type, text) => setMessage({ type, text });

  const [termForm, setTermForm] = useState(null); // null = closed
  const [courseForm, setCourseForm] = useState(null); // { ...fields, _id? }
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [csv, setCsv] = useState('');

  const load = useCallback(async () => {
    const [t, c] = await Promise.all([listTerms(), listCourses()]);
    setTerms(t.items);
    setCourses(c.items);
  }, []);

  useEffect(() => {
    load().catch((err) => say('error', getErrorMessage(err))).finally(() => setLoading(false));
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter((c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q));
  }, [courses, search]);

  // ---------- terms ----------
  const saveTerm = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { _id, ...body } = termForm;
      if (body.isCurrent) await Promise.all(terms.filter((t) => t.isCurrent && t._id !== _id).map((t) => updateTerm(t._id, { isCurrent: false })));
      if (_id) await updateTerm(_id, body);
      else await createTerm(body);
      say('success', `${body.season} ${body.academicYear} was saved.`);
      setTermForm(null);
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const makeCurrent = async (term) => {
    try {
      await Promise.all(terms.filter((t) => t.isCurrent).map((t) => updateTerm(t._id, { isCurrent: false })));
      await updateTerm(term._id, { isCurrent: true });
      say('success', `${term.season} ${term.academicYear} is now the current term.`);
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    }
  };

  const editTerm = (t) => {
    const d = (v) => (v ? String(v).slice(0, 10) : '');
    setTermForm({
      _id: t._id, academicYear: t.academicYear, season: t.season, startDate: d(t.startDate), endDate: d(t.endDate),
      teachingStart: d(t.teachingStart), teachingEnd: d(t.teachingEnd), advisingDeadline: d(t.advisingDeadline),
      swapDeadline: d(t.swapDeadline), isCurrent: t.isCurrent,
    });
  };

  // ---------- courses ----------
  const editCourse = (c) =>
    setCourseForm({
      _id: c._id, code: c.code, name: c.name, creditHours: c.creditHours, lectureHours: c.lectureHours, tutorialHours: c.tutorialHours,
      labHours: c.labHours, courseType: c.courseType, majors: c.majors, recommendedSemester: c.recommendedSemester ?? '',
      offeringSeason: c.offeringSeason, prerequisites: c.prerequisites.join(', '),
    });

  const saveCourse = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { _id, ...f } = courseForm;
      const num = (v) => (v === '' || v === null ? undefined : Number(v));
      const body = {
        ...f,
        creditHours: num(f.creditHours),
        lectureHours: num(f.lectureHours) ?? 0,
        tutorialHours: num(f.tutorialHours) ?? 0,
        labHours: num(f.labHours) ?? 0,
        recommendedSemester: num(f.recommendedSemester),
        prerequisites: f.prerequisites.split(',').map((p) => p.trim()).filter(Boolean),
      };
      if (_id) await updateCourse(_id, body);
      else await createCourse(body);
      say('success', `${body.code} was saved.`);
      setCourseForm(null);
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const removeCourse = async () => {
    setSaving(true);
    try {
      await deleteCourse(deleting._id);
      say('success', `${deleting.code} was deleted.`);
      setDeleting(null);
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleMajor = (m) =>
    setCourseForm((f) => ({ ...f, majors: f.majors.includes(m) ? f.majors.filter((x) => x !== m) : [...f.majors, m] }));

  // ---------- CSV ----------
  const readFile = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsv(String(reader.result));
    reader.readAsText(file);
  };

  const runImport = async () => {
    setSaving(true);
    try {
      const data = await importCourses(csv);
      say('success', data.message || 'The courses were imported.');
      setCsv('');
      await load();
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const tf = (name) => ({ name, value: termForm[name], onChange: (e) => setTermForm({ ...termForm, [name]: e.target.value }) });
  const cf = (name) => ({ name, value: courseForm[name], onChange: (e) => setCourseForm({ ...courseForm, [name]: e.target.value }) });

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Terms & courses</h1>
          <p className="subtitle">{terms.length} terms · {courses.length} courses in the catalogue</p>
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="tabs" role="tablist">
        {[['courses', 'Courses'], ['terms', 'Terms'], ['import', 'Import CSV']].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tab${tab === key ? ' active' : ''}`} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      <br />

      {tab === 'terms' && (
        <>
          {termForm ? (
            <form className="card" onSubmit={saveTerm}>
              <div className="card-header">
                <h2>{termForm._id ? 'Edit term' : 'New term'}</h2>
                <Button variant="secondary" onClick={() => setTermForm(null)}>Cancel</Button>
              </div>
              <div className="form-grid">
                <FormInput label="Academic year" placeholder="2026/2027" required {...tf('academicYear')} />
                <FormInput label="Season" as="select" options={TERM_SEASONS.map((s) => ({ value: s }))} {...tf('season')} />
                <FormInput label="Term starts" type="date" required {...tf('startDate')} />
                <FormInput label="Term ends" type="date" required {...tf('endDate')} />
                <FormInput label="Teaching starts" type="date" required {...tf('teachingStart')} />
                <FormInput label="Teaching ends" type="date" required {...tf('teachingEnd')} />
                <FormInput label="Advising deadline" type="date" required {...tf('advisingDeadline')} />
                <FormInput label="Group swap deadline" type="date" required {...tf('swapDeadline')} />
              </div>
              <label className="checkbox">
                <input type="checkbox" checked={termForm.isCurrent} onChange={(e) => setTermForm({ ...termForm, isCurrent: e.target.checked })} />
                This is the current term
              </label>
              <br />
              <br />
              <Button type="submit" loading={saving}>Save term</Button>
            </form>
          ) : (
            <div className="card">
              <div className="card-header">
                <h2>Terms</h2>
                <Button onClick={() => setTermForm(EMPTY_TERM)}>New term</Button>
              </div>
              <Table
                loading={loading}
                columns={[
                  { key: 'name', header: 'Term', render: (t) => `${t.season} ${t.academicYear}` },
                  { key: 'teaching', header: 'Teaching', render: (t) => `${formatDate(t.teachingStart)} – ${formatDate(t.teachingEnd)}` },
                  { key: 'advisingDeadline', header: 'Advising deadline', render: (t) => formatDate(t.advisingDeadline) },
                  { key: 'swapDeadline', header: 'Swap deadline', render: (t) => formatDate(t.swapDeadline) },
                  {
                    key: 'isCurrent',
                    header: '',
                    render: (t) =>
                      t.isCurrent ? <span className="badge badge-success">Current</span> : <Button variant="ghost" size="sm" onClick={() => makeCurrent(t)}>Make current</Button>,
                  },
                  { key: 'edit', header: '', className: 'actions-cell', render: (t) => <IconButton icon="edit" label={`Edit ${t.season} ${t.academicYear}`} onClick={() => editTerm(t)} /> },
                ]}
                rows={terms}
                emptyMessage="No terms yet"
              />
            </div>
          )}
        </>
      )}

      {tab === 'courses' && (
        <>
          {courseForm ? (
            <form className="card" onSubmit={saveCourse}>
              <div className="card-header">
                <h2>{courseForm._id ? `Edit ${courseForm.code}` : 'New course'}</h2>
                <Button variant="secondary" onClick={() => setCourseForm(null)}>Cancel</Button>
              </div>
              <div className="form-grid">
                <FormInput label="Code" placeholder="CSEN 102" required {...cf('code')} />
                <FormInput label="Name" required {...cf('name')} className="wide" />
                <FormInput label="Credit hours" type="number" min="0" required {...cf('creditHours')} />
                <FormInput label="Lecture hours" type="number" min="0" {...cf('lectureHours')} />
                <FormInput label="Tutorial hours" type="number" min="0" {...cf('tutorialHours')} />
                <FormInput label="Lab hours" type="number" min="0" {...cf('labHours')} />
                <FormInput label="Type" as="select" options={COURSE_TYPES.map((t) => ({ value: t, label: capitalize(t) }))} {...cf('courseType')} />
                <FormInput label="Recommended semester" type="number" min="1" max="10" {...cf('recommendedSemester')} />
                <FormInput label="Usually offered in" as="select" options={OFFERING_SEASONS.map((s) => ({ value: s }))} {...cf('offeringSeason')} />
                <FormInput label="Prerequisites" placeholder="CSEN 102, MATH 103" hint="Course codes, separated by commas" {...cf('prerequisites')} className="wide" />
              </div>
              <div className="row">
                <strong className="small">Majors</strong>
                {MAJORS.map((m) => (
                  <label key={m} className="checkbox">
                    <input type="checkbox" checked={courseForm.majors.includes(m)} onChange={() => toggleMajor(m)} />
                    {m}
                  </label>
                ))}
              </div>
              <br />
              <Button type="submit" loading={saving} disabled={courseForm.majors.length === 0}>Save course</Button>
            </form>
          ) : (
            <div className="card">
              <div className="card-header">
                <h2>Course catalogue</h2>
                <Button onClick={() => setCourseForm(EMPTY_COURSE)}>New course</Button>
              </div>
              <FormInput label="Search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Code or name" />
              {deleting && (
                <div className="alert alert-info">
                  <div className="row">
                    <span>Delete {deleting.code} {deleting.name}? This can't be undone.</span>
                    <Button variant="danger" size="sm" loading={saving} onClick={removeCourse}>Yes, delete</Button>
                    <Button variant="secondary" size="sm" onClick={() => setDeleting(null)}>Cancel</Button>
                  </div>
                </div>
              )}
              <div className="compact-table">
                <Table
                  loading={loading}
                  columns={[
                    // Code and name share one column, so the table fits without scrolling sideways
                    {
                      key: 'code',
                      header: 'Course',
                      className: 'course-cell',
                      render: (c) => (
                        <>
                          <span className="course-code">{c.code}</span>
                          <span className="course-name">{c.name}</span>
                        </>
                      ),
                    },
                    { key: 'creditHours', header: 'Hours' },
                    { key: 'courseType', header: 'Type', render: (c) => <span className={`badge ${c.courseType === 'core' ? 'badge-primary' : c.courseType === 'elective' ? 'badge-accent' : ''}`}>{c.courseType}</span> },
                    { key: 'majors', header: 'Majors', render: (c) => c.majors.join(', ') },
                    { key: 'recommendedSemester', header: 'Sem.' },
                    { key: 'offeringSeason', header: 'Season', render: (c) => (c.offeringSeason === 'Any' || !c.offeringSeason ? 'Any term' : c.offeringSeason) },
                    { key: 'prerequisites', header: 'Prerequisites', render: (c) => c.prerequisites.join(', ') || '—' },
                    {
                      key: 'actions',
                      header: '',
                      className: 'actions-cell',
                      render: (c) => (
                        <span className="icon-actions">
                          <IconButton icon="edit" label={`Edit ${c.code}`} onClick={() => editCourse(c)} />
                          <IconButton icon="trash" label={`Delete ${c.code}`} tone="danger" onClick={() => setDeleting(c)} />
                        </span>
                      ),
                    },
                  ]}
                  rows={filtered}
                  emptyMessage={search ? 'No courses match this search' : 'No courses in the catalogue yet'}
                />
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'import' && (
        <div className="card">
          <h2>Import courses from CSV</h2>
          <p className="muted">
            The first line must be the header below. Separate several majors or prerequisites with <code>|</code>. Existing course codes are updated,
            new ones are added. If any row is wrong, nothing is imported and every problem is listed.
          </p>
          <pre className="card small">{`${CSV_HEADER}\nCSEN 917,Computer Vision,6,elective,CSEN|DMET,9,Winter,CSEN 301`}</pre>
          <div className="field">
            <label htmlFor="csv-file">CSV file</label>
            <input id="csv-file" type="file" accept=".csv,text/csv" onChange={readFile} />
          </div>
          <FormInput label="Or paste the CSV here" as="textarea" rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={CSV_HEADER} />
          <Button onClick={runImport} loading={saving} disabled={!csv.trim()}>Import courses</Button>
        </div>
      )}
    </>
  );
}
