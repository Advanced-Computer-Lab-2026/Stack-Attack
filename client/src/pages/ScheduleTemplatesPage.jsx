// ScheduleTemplatesPage.jsx — standard group schedules for normal students
// Owner: Member 5 — Schedules & Swaps
//
// Req 28: build a group's schedule (major + semester + group number) from
//         published offerings of the current term, with clash checks
// Req 29: edit a group's slots (locked once students are assigned) and publish it
// Req 30: assign a normal student to a published group of their major and semester.
//         Only students with no group yet are listed ("Not Assigned").

import { useCallback, useEffect, useMemo, useState } from 'react';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import Timetable, { TimetableLegend } from '../components/Timetable';
import { getErrorMessage } from '../services/api';
import { listTemplates, createTemplate, updateTemplate, assignTemplate } from '../services/scheduleApi';
import { listTerms, listOfferings } from '../services/courseApi';
import { listStudents } from '../services/studentApi';
import { MAJORS, termLabel } from '../constants';

const clash = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
const EMPTY_FORM = { major: 'CSEN', semester: '5', groupNumber: '' };

export default function ScheduleTemplatesPage() {
  const [term, setTerm] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });

  const [selectedId, setSelectedId] = useState(null);
  const [mode, setMode] = useState(null); // null | 'new' | 'edit'
  const [form, setForm] = useState(EMPTY_FORM);
  const [draft, setDraft] = useState([]); // [{ offering, slotId }]
  const [pick, setPick] = useState({ offering: '', slotId: '' });
  const [saving, setSaving] = useState(false);
  const [assignTo, setAssignTo] = useState('');

  const say = (type, text) => setMessage({ type, text });

  const loadTemplates = useCallback(async (termId) => {
    const data = await listTemplates({ term: termId });
    setTemplates(data.items.sort((a, b) => a.major.localeCompare(b.major) || a.semester - b.semester || a.groupNumber - b.groupNumber));
  }, []);

  useEffect(() => {
    (async () => {
      const { items } = await listTerms();
      const current = items.find((t) => t.isCurrent);
      if (!current) throw new Error('There is no current term yet. An admin sets it in Terms & courses.');
      setTerm(current);
      const [offs, studs] = await Promise.all([listOfferings(current._id), listStudents({ studentType: 'normal' })]);
      setOfferings(offs.items.filter((o) => o.isPublished));
      setStudents(studs.items);
      await loadTemplates(current._id);
    })()
      .catch((err) => say('error', getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [loadTemplates]);

  // offering id + slot id -> everything the timetable needs
  const slotInfo = useCallback(
    (entry) => {
      const off = offerings.find((o) => o._id === String(entry.offering));
      const slot = off?.slots.find((s) => s._id === String(entry.slotId));
      if (!off || !slot) return null;
      return { ...slot, courseCode: off.course.code, courseName: off.course.name, offering: off._id, slotId: slot._id };
    },
    [offerings]
  );

  const toCalendar = useCallback(
    (entries) => {
      const cal = {};
      entries.map(slotInfo).filter(Boolean).forEach((s) => {
        (cal[s.day] = cal[s.day] || []).push(s);
      });
      return cal;
    },
    [slotInfo]
  );

  const selected = templates.find((t) => t._id === selectedId) || null;
  const editing = mode !== null;
  const draftSlots = draft.map(slotInfo).filter(Boolean);
  const pickOffering = offerings.find((o) => o._id === pick.offering);
  const pickSlot = pickOffering?.slots.find((s) => s._id === pick.slotId);
  const pickClash = pickSlot ? draftSlots.find((s) => clash(s, pickSlot)) : null;

  const offeringOptions = useMemo(() => {
    const major = mode === 'edit' ? selected?.major : form.major;
    const semester = Number(mode === 'edit' ? selected?.semester : form.semester);
    const fits = (o) => o.eligibleGroups?.some((g) => g.major === major && g.semester === semester);
    return [...offerings]
      .sort((a, b) => Number(fits(b)) - Number(fits(a)) || a.course.code.localeCompare(b.course.code))
      .map((o) => ({ value: o._id, label: `${fits(o) ? '★ ' : ''}${o.course.code} · ${o.course.name}` }));
  }, [offerings, form.major, form.semester, mode, selected]);

  const startNew = () => {
    setMode('new');
    setSelectedId(null);
    setForm(EMPTY_FORM);
    setDraft([]);
    setPick({ offering: '', slotId: '' });
    say('', '');
  };

  const startEdit = () => {
    setMode('edit');
    setDraft(selected.entries.map((e) => ({ offering: String(e.offering), slotId: String(e.slotId) })));
    setPick({ offering: '', slotId: '' });
    say('', '');
  };

  const addPicked = () => {
    if (!pickSlot || pickClash) return;
    if (draft.some((d) => d.slotId === pickSlot._id)) return;
    setDraft((d) => [...d, { offering: pick.offering, slotId: pick.slotId }]);
    setPick((p) => ({ ...p, slotId: '' }));
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (mode === 'new') {
        const created = await createTemplate({
          major: form.major,
          semester: Number(form.semester),
          groupNumber: Number(form.groupNumber),
          term: term._id,
          entries: draft,
        });
        say('success', `Group ${created.groupNumber} for ${created.major} semester ${created.semester} was created. Publish it so students can be assigned.`);
        setSelectedId(created._id);
      } else {
        await updateTemplate(selected._id, { entries: draft });
        say('success', 'The group schedule was updated.');
      }
      setMode(null);
      await loadTemplates(term._id);
    } catch (err) {
      say('error', getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async () => {
    try {
      await updateTemplate(selected._id, { isPublished: !selected.isPublished });
      say('success', selected.isPublished ? 'The group was unpublished.' : 'The group is published. You can now assign students.');
      await loadTemplates(term._id);
    } catch (err) {
      say('error', getErrorMessage(err));
    }
  };

  const assign = async () => {
    try {
      const data = await assignTemplate(assignTo, selected._id);
      say('success', data.message);
      // the student now has a group, so they leave the list
      setStudents((list) => list.map((s) => (s._id === assignTo ? { ...s, workflowStatus: 'Schedule Assigned' } : s)));
      setAssignTo('');
      await loadTemplates(term._id);
    } catch (err) {
      say('error', getErrorMessage(err));
    }
  };

  // students who already have a group schedule this term are left out of the list:
  // checked against the real schedules (assignedStudents), not only the workflow status
  const scheduledIds = new Set(templates.flatMap((t) => t.assignedStudents ?? []));
  const hasNoGroup = (s) => !scheduledIds.has(s._id) && (!s.workflowStatus || s.workflowStatus === 'Not Assigned');
  const eligibleStudents = selected
    ? students.filter((s) => s.major === selected.major && s.currentSemester === selected.semester && hasNoGroup(s))
    : [];

  if (loading) {
    return (
      <div className="loading-block">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Group schedules</h1>
          <p className="subtitle">Standard schedules for normal students · {termLabel(term)}</p>
        </div>
        <div className="actions">
          {!editing && term && <Button onClick={startNew}>New group schedule</Button>}
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      {editing ? (
        <form className="card" onSubmit={save}>
          <div className="card-header">
            <h2>{mode === 'new' ? 'New group schedule' : `Edit ${selected.major} semester ${selected.semester}, group ${selected.groupNumber}`}</h2>
            <Button variant="secondary" onClick={() => setMode(null)}>Cancel</Button>
          </div>

          {mode === 'new' && (
            <div className="form-grid">
              <FormInput label="Major" as="select" value={form.major} onChange={(e) => setForm({ ...form, major: e.target.value })} options={MAJORS.map((m) => ({ value: m }))} />
              <FormInput label="Semester" as="select" value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })}
                options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1) }))} />
              <FormInput label="Group number" type="number" min="1" value={form.groupNumber} onChange={(e) => setForm({ ...form, groupNumber: e.target.value })} required />
            </div>
          )}

          <h3>Add slots</h3>
          {/* labels lined up at the top, even when the course field shows its hint under it */}
          <div className="toolbar toolbar-top">
            <FormInput className="grow" label="Course offering" as="select" value={pick.offering} placeholder="Choose a course"
              onChange={(e) => setPick({ offering: e.target.value, slotId: '' })} options={offeringOptions}
              hint="★ = offered to this major and semester" />
            <FormInput className="grow-2" label="Slot" as="select" value={pick.slotId} placeholder={pickOffering ? 'Choose a slot' : 'Pick a course first'}
              onChange={(e) => setPick({ ...pick, slotId: e.target.value })} disabled={!pickOffering}
              options={(pickOffering?.slots || []).map((s) => ({ value: s._id, label: `${s.type} G${s.groupNumber} · ${s.day} ${s.startTime} · ${s.room}` }))}
              error={pickClash ? `Clashes with ${pickClash.courseCode} ${pickClash.type}` : undefined} />
          </div>
          <div className="row">
            <Button variant="secondary" onClick={addPicked} disabled={!pickSlot || Boolean(pickClash)}>Add slot</Button>
            <span className="muted">{draft.length} slot{draft.length === 1 ? '' : 's'} added</span>
          </div>
          <br />

          {draftSlots.length > 0 && (
            <>
              <Timetable calendar={toCalendar(draft)} highlightToday={false} />
              <ul className="list">
                {draftSlots.map((s) => (
                  <li key={s.slotId} className="list-item">
                    <div className="grow">
                      <strong>{s.courseCode}</strong> {s.type} G{s.groupNumber} · {s.day} {s.startTime}–{s.endTime} · {s.room}
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setDraft((d) => d.filter((x) => x.slotId !== s.slotId))}>Remove</Button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <br />
          <Button type="submit" loading={saving} disabled={draft.length === 0 || (mode === 'new' && !form.groupNumber)}>
            {mode === 'new' ? 'Create group schedule' : 'Save changes'}
          </Button>
        </form>
      ) : (
        <div className="split">
          <div className="card">
            <div className="card-header">
              <h2>Groups this term</h2>
            </div>
            <Table
              columns={[
                { key: 'major', header: 'Major' },
                { key: 'semester', header: 'Semester' },
                { key: 'groupNumber', header: 'Group' },
                { key: 'slots', header: 'Slots', render: (t) => t.entries.length },
                { key: 'isPublished', header: 'Status', render: (t) => (t.isPublished ? <span className="badge badge-success">Published</span> : <span className="badge badge-purple">Draft</span>) },
              ]}
              rows={templates}
              emptyMessage="No group schedules yet"
              onRowClick={(t) => setSelectedId(t._id)}
            />
          </div>

          <div className="card">
            {!selected ? (
              <p className="muted">Pick a group to see its timetable, publish it or assign students.</p>
            ) : (
              <>
                <div className="card-header">
                  <h2>
                    {selected.major} · Semester {selected.semester} · Group {selected.groupNumber}
                  </h2>
                  {selected.isPublished ? <span className="badge badge-success">Published</span> : <span className="badge badge-purple">Draft</span>}
                </div>
                <div className="row">
                  <Button variant="secondary" size="sm" onClick={startEdit}>Edit slots</Button>
                  <Button variant={selected.isPublished ? 'secondary' : 'primary'} size="sm" onClick={togglePublish}>
                    {selected.isPublished ? 'Unpublish' : 'Publish'}
                  </Button>
                </div>
                <br />
                <h3>Assign a student</h3>
                {!selected.isPublished ? (
                  <p className="muted small">Publish the group first.</p>
                ) : (
                  <>
                    {eligibleStudents.length === 0 ? (
                      <p className="muted small">Every normal student in {selected.major} semester {selected.semester} already has a group schedule.</p>
                    ) : (
                      <>
                        <FormInput label={`Normal students in ${selected.major} semester ${selected.semester} without a group`} as="select" value={assignTo} placeholder="Choose a student"
                          onChange={(e) => setAssignTo(e.target.value)} options={eligibleStudents.map((s) => ({ value: s._id, label: `${s.fullName} (${s.studentId})` }))}
                          hint="Students who already have a group schedule are not listed." />
                        <Button size="sm" onClick={assign} disabled={!assignTo}>Assign to this group</Button>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {!editing && selected && (
        <div className="card">
          <div className="card-header">
            <h2>Timetable</h2>
            <TimetableLegend />
          </div>
          <Timetable calendar={toCalendar(selected.entries)} highlightToday={false} />
        </div>
      )}
    </>
  );
}
