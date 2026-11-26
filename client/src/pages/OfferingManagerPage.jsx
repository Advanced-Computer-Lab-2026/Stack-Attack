// OfferingManagerPage.jsx — which courses run in a term, and their slots (admin)
// Owner: Member 4 — Terms, Courses & Offerings
//
// Req 22: offer a course in a term (instructors, which major/semester groups take it)
// Req 23: add lecture / tutorial / lab slots (day, GUC time slot, room, capacity);
//         the server rejects a room that is already used at that time
// Req 25: change a slot's day, time, room, group and capacity (never below the students
//         already in it, and never into a clash for them), and an offering's instructors
//         and eligible groups; every slot shows its remaining capacity (Req 23, 25)
// Req 26: delete slots / offerings that have no students
// Req 27: publish or unpublish the term's offerings so schedules can use them
// Req 24: copy a previous Winter / Spring / Summer term's offerings into the
//         selected term as drafts; skipped courses and room / instructor
//         conflicts are listed so they can be reviewed before publishing

import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../components/Button';
import IconButton from '../components/IconButton';
import FormInput from '../components/FormInput';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import {
  listTerms, listCourses, listOfferings, createOffering, updateOffering, deleteOffering,
  publishTerm, addSlot, updateSlot, deleteSlot, duplicateOfferings,
} from '../services/courseApi';
import { DAYS, SLOT_TIMES, SLOT_TYPES, MAJORS, TERM_SEASONS, termLabel, capitalize } from '../constants';

const EMPTY_SLOT = { type: 'lecture', groupNumber: '1', day: 'Saturday', time: '1', room: '', capacity: '' };

export default function OfferingManagerPage() {
  const [terms, setTerms] = useState([]);
  const [termId, setTermId] = useState('');
  const [courses, setCourses] = useState([]);
  const [offerings, setOfferings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ type: '', text: '' });
  const say = (type, text) => setMessage({ type, text });

  const [selectedId, setSelectedId] = useState(null);
  const [newOffering, setNewOffering] = useState(null); // { course, instructors, groups: [{major, semester}] }
  const [slot, setSlot] = useState(EMPTY_SLOT);
  const [editingSlotId, setEditingSlotId] = useState(null); // Req 25: the slot being changed in the form
  const [details, setDetails] = useState(null); // Req 25: { instructors, groups } while editing the offering
  const [capacityEdit, setCapacityEdit] = useState({}); // slotId -> value
  const [confirm, setConfirm] = useState(null); // { text, run }
  const [saving, setSaving] = useState(false);
  const detailRef = useRef(null);
  const [copyFrom, setCopyFrom] = useState({ academicYear: '', season: '' }); // Req 24
  const [copyResult, setCopyResult] = useState(null);

  const loadOfferings = useCallback(async (id) => {
    if (!id) return;
    const data = await listOfferings(id);
    setOfferings(data.items.sort((a, b) => a.course.code.localeCompare(b.course.code)));
  }, []);

  useEffect(() => {
    Promise.all([listTerms(), listCourses()])
      .then(([t, c]) => {
        setTerms(t.items);
        setCourses(c.items);
        setTermId((t.items.find((x) => x.isCurrent) || t.items[0])?._id || '');
      })
      .catch((err) => say('error', getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  // a different offering (or none) closes the edit forms
  useEffect(() => {
    setEditingSlotId(null);
    setDetails(null);
    setSlot(EMPTY_SLOT);
  }, [selectedId]);

  useEffect(() => {
    setSelectedId(null);
    setCopyResult(null);
    loadOfferings(termId).catch((err) => say('error', getErrorMessage(err)));
  }, [termId, loadOfferings]);

  const run = async (fn, successText) => {
    setSaving(true);
    try {
      await fn();
      if (successText) say('success', successText);
      await loadOfferings(termId);
      return true;
    } catch (err) {
      say('error', getErrorMessage(err));
      return false;
    } finally {
      setSaving(false);
      setConfirm(null);
    }
  };

  const term = terms.find((t) => t._id === termId);
  const selected = offerings.find((o) => o._id === selectedId);
  const offeredIds = new Set(offerings.map((o) => o.course._id));
  const publishedCount = offerings.filter((o) => o.isPublished).length;

  const saveOffering = async (e) => {
    e.preventDefault();
    const ok = await run(
      () =>
        createOffering({
          course: newOffering.course,
          term: termId,
          instructors: newOffering.instructors.split(',').map((s) => s.trim()).filter(Boolean),
          eligibleGroups: newOffering.groups.filter((g) => g.semester).map((g) => ({ major: g.major, semester: Number(g.semester) })),
        }),
      'The course is now offered this term. Add its slots next.'
    );
    if (ok) setNewOffering(null);
  };

  // Req 24: only terms that started before the selected (target) term can be copied
  const previousTerms = terms.filter((t) => term && t._id !== termId && new Date(t.startDate) < new Date(term.startDate));
  const sourceYears = [...new Set(previousTerms.map((t) => t.academicYear))].sort().reverse();
  const sourceSeasons = TERM_SEASONS.filter((s) => previousTerms.some((t) => t.academicYear === copyFrom.academicYear && t.season === s));

  const copyOfferings = async (e) => {
    e.preventDefault();
    let result = null;
    const ok = await run(async () => {
      result = await duplicateOfferings(copyFrom.academicYear, copyFrom.season, termId);
    });
    if (ok) {
      setCopyResult(result);
      say(
        result.created.length ? 'success' : 'info',
        result.created.length
          ? `${result.created.length} offerings copied from ${result.source.name} as unpublished drafts. Review them, then publish.`
          : `Nothing new to copy: every offering of ${result.source.name} is already in ${result.target.name}.`
      );
    }
  };

  const saveSlot = async (e) => {
    e.preventDefault();
    const time = SLOT_TIMES.find((t) => String(t.slot) === slot.time);
    const body = {
      type: slot.type,
      groupNumber: Number(slot.groupNumber),
      day: slot.day,
      startTime: time.startTime,
      endTime: time.endTime,
      room: slot.room.trim(),
      capacity: Number(slot.capacity),
    };
    const ok = await run(
      () => (editingSlotId ? updateSlot(selected._id, editingSlotId, body) : addSlot(selected._id, body)),
      editingSlotId ? `${capitalize(slot.type)} group ${slot.groupNumber} updated.` : `${capitalize(slot.type)} slot added.`
    );
    if (ok) {
      setEditingSlotId(null);
      setSlot((s) => ({ ...EMPTY_SLOT, type: s.type, day: s.day }));
    }
  };

  // Req 25: load a slot into the form to change it
  const startSlotEdit = (s) => {
    const time = SLOT_TIMES.find((t) => t.startTime === s.startTime) ?? SLOT_TIMES[0];
    setEditingSlotId(s._id);
    setSlot({ type: s.type, groupNumber: String(s.groupNumber), day: s.day, time: String(time.slot), room: s.room, capacity: String(s.capacity) });
    detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const cancelSlotEdit = () => {
    setEditingSlotId(null);
    setSlot(EMPTY_SLOT);
  };

  // Req 25: instructors and eligible major/semester groups
  const startDetailsEdit = () =>
    setDetails({
      instructors: selected.instructors.join(', '),
      groups: selected.eligibleGroups?.length ? selected.eligibleGroups.map((g) => ({ major: g.major, semester: String(g.semester) })) : [{ major: 'CSEN', semester: '' }],
    });
  const saveDetails = async (e) => {
    e.preventDefault();
    const ok = await run(
      () =>
        updateOffering(selected._id, {
          instructors: details.instructors.split(',').map((x) => x.trim()).filter(Boolean),
          eligibleGroups: details.groups.filter((g) => g.semester).map((g) => ({ major: g.major, semester: Number(g.semester) })),
        }),
      'Offering details saved.'
    );
    if (ok) setDetails(null);
  };
  const setGroup = (i, change) => setDetails((d) => ({ ...d, groups: d.groups.map((g, j) => (j === i ? { ...g, ...change } : g)) }));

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
          <h1>Offerings</h1>
          <p className="subtitle">
            {termLabel(term)} · {offerings.length} courses offered · {publishedCount} published
          </p>
        </div>
        <div className="actions">
          <select className="input" value={termId} onChange={(e) => setTermId(e.target.value)} aria-label="Term">
            {terms.map((t) => (
              <option key={t._id} value={t._id}>
                {termLabel(t)}
                {t.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {message.text && <div className={`alert alert-${message.type}`}>{message.text}</div>}
      {confirm && (
        <div className="alert alert-info">
          <div className="row">
            <span>{confirm.text}</span>
            <Button variant="danger" size="sm" loading={saving} onClick={confirm.run}>Yes</Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirm(null)}>Cancel</Button>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h2>Publishing</h2>
          <div className="row">
            <Button size="sm" disabled={!termId || publishedCount === offerings.length}
              onClick={() => run(() => publishTerm(termId, true), 'Every offering in this term is published.')}>Publish all</Button>
            <Button variant="secondary" size="sm" disabled={!termId || publishedCount === 0}
              onClick={() => setConfirm({ text: 'Unpublish every offering in this term? Coordinators will not be able to use them.', run: () => run(() => publishTerm(termId, false), 'The term’s offerings were unpublished.') })}>
              Unpublish all
            </Button>
          </div>
        </div>
        <p className="muted small">Only published offerings can be used in group schedules and advising schedules.</p>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Copy from a previous term</h2>
        </div>
        <p className="muted small">
          Copies the courses, instructors, eligible groups and every lecture, tutorial and lab group (day, time, room,
          capacity) into {termLabel(term)} as unpublished drafts. Students, requests and publishing are not copied, and
          courses already offered in {termLabel(term)} are skipped.
        </p>
        {sourceYears.length === 0 ? (
          <p className="muted small">There is no earlier term to copy from.</p>
        ) : (
          <form onSubmit={copyOfferings} className="toolbar">
            <FormInput label="Academic year" as="select" required value={copyFrom.academicYear} placeholder="Choose a year"
              onChange={(e) => setCopyFrom({ academicYear: e.target.value, season: '' })}
              options={sourceYears.map((y) => ({ value: y }))} />
            <FormInput label="Season" as="select" required value={copyFrom.season} placeholder="Choose a season"
              disabled={!copyFrom.academicYear}
              onChange={(e) => setCopyFrom({ ...copyFrom, season: e.target.value })}
              options={sourceSeasons.map((s) => ({ value: s }))} />
            <Button type="submit" size="sm" loading={saving} disabled={!copyFrom.academicYear || !copyFrom.season}>
              Copy offerings
            </Button>
          </form>
        )}

        {copyResult && (
          <>
            <p className="small">
              <strong>{copyResult.created.length}</strong> copied · <strong>{copyResult.skipped.length}</strong> skipped ·{' '}
              <strong>{copyResult.conflicts.length}</strong> conflicts to review
            </p>
            {copyResult.conflicts.length > 0 && (
              <>
                <h3>Conflicts to fix before publishing</h3>
                <Table
                  columns={[
                    { key: 'type', header: 'Type', render: (c) => <span className="badge badge-warning">{capitalize(c.type)}</span> },
                    { key: 'code', header: 'Course' },
                    { key: 'text', header: 'Details' },
                  ]}
                  rows={copyResult.conflicts.map((c, i) => ({ ...c, _id: i }))}
                />
              </>
            )}
            {copyResult.skipped.length > 0 && (
              <>
                <h3>Skipped</h3>
                <Table
                  columns={[
                    { key: 'code', header: 'Code' },
                    { key: 'name', header: 'Course' },
                    { key: 'reason', header: 'Why' },
                  ]}
                  rows={copyResult.skipped.map((s, i) => ({ ...s, _id: i }))}
                />
              </>
            )}
          </>
        )}
      </div>

      {selected && (
        <div className="card" ref={detailRef}>
              <div className="card-header">
                <h2>{selected.course.code}</h2>
                <div className="row">
                  {selected.isPublished ? <span className="badge badge-success">Published</span> : <span className="badge badge-purple">Draft</span>}
                  <IconButton icon="close" label="Close" onClick={() => setSelectedId(null)} />
                </div>
              </div>
              <p className="muted small">
                {selected.course.name} · {selected.course.creditHours} credit hours
                {selected.instructors.length > 0 && ` · ${selected.instructors.join(', ')}`}
                {selected.eligibleGroups?.length > 0 && ` · for ${selected.eligibleGroups.map((g) => `${g.major} ${g.semester}`).join(', ')}`}
                {selected.copiedFrom && ` · copied from ${termLabel(selected.copiedFrom)}`}
              </p>
              {selected.copyWarnings?.length > 0 && (
                <div className="alert alert-info">
                  <strong>Check before publishing:</strong>
                  <ul>{selected.copyWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
                </div>
              )}
              <div className="row">
                <Button variant="secondary" size="sm" onClick={() => run(() => updateOffering(selected._id, { isPublished: !selected.isPublished }), selected.isPublished ? 'Offering unpublished.' : 'Offering published.')}>
                  {selected.isPublished ? 'Unpublish' : 'Publish'}
                </Button>
                {!details && <Button variant="secondary" size="sm" onClick={startDetailsEdit}>Edit instructors and groups</Button>}
                <Button variant="ghost" size="sm"
                  onClick={() => setConfirm({ text: `Delete the ${selected.course.code} offering and all its slots?`, run: () => run(() => deleteOffering(selected._id), 'Offering deleted.').then(() => setSelectedId(null)) })}>
                  Delete offering
                </Button>
              </div>
              {details && (
                <form onSubmit={saveDetails} className="card">
                  <h3>Instructors and eligible groups</h3>
                  <FormInput label="Instructors" value={details.instructors} placeholder="Dr. Name, Eng. Name" hint="Separate names with commas"
                    onChange={(e) => setDetails({ ...details, instructors: e.target.value })} />
                  <strong className="small">Offered to</strong>
                  {details.groups.map((g, i) => (
                    <div key={i} className="toolbar">
                      <FormInput label="Major" as="select" value={g.major} options={MAJORS.map((m) => ({ value: m }))} onChange={(e) => setGroup(i, { major: e.target.value })} />
                      <FormInput label="Semester" type="number" min="1" max="10" value={g.semester} onChange={(e) => setGroup(i, { semester: e.target.value })} />
                      {details.groups.length > 1 && (
                        <Button variant="ghost" size="sm" onClick={() => setDetails({ ...details, groups: details.groups.filter((_, j) => j !== i) })}>Remove</Button>
                      )}
                    </div>
                  ))}
                  <div className="row">
                    <Button variant="ghost" size="sm" onClick={() => setDetails({ ...details, groups: [...details.groups, { major: 'CSEN', semester: '' }] })}>Add another group</Button>
                    <span className="spacer" />
                    <Button variant="secondary" size="sm" onClick={() => setDetails(null)}>Cancel</Button>
                    <Button type="submit" size="sm" loading={saving}>Save details</Button>
                  </div>
                </form>
              )}
              <br />

              <h3>{editingSlotId ? `Change ${slot.type} group ${slot.groupNumber}` : 'Add a slot'}</h3>
              {editingSlotId && (
                <p className="muted small">Students already in this slot keep it. A new day or time is refused if it would clash with anything else in their timetables.</p>
              )}
              <form onSubmit={saveSlot}>
                <div className="form-grid">
                  <FormInput label="Type" as="select" value={slot.type} onChange={(e) => setSlot({ ...slot, type: e.target.value })} options={SLOT_TYPES.map((t) => ({ value: t, label: capitalize(t) }))} />
                  <FormInput label="Group" type="number" min="1" value={slot.groupNumber} onChange={(e) => setSlot({ ...slot, groupNumber: e.target.value })} required />
                  <FormInput label="Day" as="select" value={slot.day} onChange={(e) => setSlot({ ...slot, day: e.target.value })} options={DAYS.map((d) => ({ value: d }))} />
                  <FormInput label="Time" as="select" value={slot.time} onChange={(e) => setSlot({ ...slot, time: e.target.value })}
                    options={SLOT_TIMES.map((t) => ({ value: String(t.slot), label: `Slot ${t.slot} · ${t.startTime}–${t.endTime}` }))} />
                  <FormInput label="Room" value={slot.room} placeholder="C7.301" onChange={(e) => setSlot({ ...slot, room: e.target.value })} required />
                  <FormInput label="Capacity" type="number" min="1" value={slot.capacity} onChange={(e) => setSlot({ ...slot, capacity: e.target.value })} required />
                </div>
                <div className="row">
                  <Button type="submit" size="sm" loading={saving}>{editingSlotId ? 'Save slot' : 'Add slot'}</Button>
                  {editingSlotId && <Button variant="secondary" size="sm" onClick={cancelSlotEdit}>Cancel</Button>}
                </div>
              </form>
          <br />
          <h3>Slots</h3>
          <Table
            columns={[
              { key: 'type', header: 'Type', render: (s) => capitalize(s.type) },
              { key: 'groupNumber', header: 'Group' },
              { key: 'day', header: 'Day' },
              { key: 'time', header: 'Time', render: (s) => `${s.startTime}–${s.endTime}` },
              { key: 'room', header: 'Room' },
              { key: 'assignedCount', header: 'Students' },
              {
                key: 'remaining',
                header: 'Remaining',
                render: (s) => {
                  const left = s.capacity - s.assignedCount;
                  return <span className={`badge ${left === 0 ? 'badge-danger' : left <= 3 ? 'badge-warning' : 'badge-success'}`}>{left} / {s.capacity}</span>;
                },
              },
              {
                key: 'capacity',
                header: 'Capacity',
                render: (s) => (
                  <span className="row">
                    <input className="input" type="number" min={Math.max(1, s.assignedCount)} aria-label={`Capacity of ${s.type} group ${s.groupNumber}`}
                      value={capacityEdit[s._id] ?? s.capacity} onChange={(e) => setCapacityEdit({ ...capacityEdit, [s._id]: e.target.value })} />
                    {capacityEdit[s._id] !== undefined && Number(capacityEdit[s._id]) !== s.capacity && (
                      <Button size="sm" onClick={() => run(() => updateSlot(selected._id, s._id, { capacity: Number(capacityEdit[s._id]) }), 'Capacity updated.').then(() => setCapacityEdit((c) => { const n = { ...c }; delete n[s._id]; return n; }))}>
                        Save
                      </Button>
                    )}
                  </span>
                ),
              },
              {
                key: 'delete',
                header: '',
                className: 'actions-cell',
                render: (s) => (
                  <span className="icon-actions">
                    <IconButton icon="edit" label={`Edit ${s.type} group ${s.groupNumber}`} onClick={() => startSlotEdit(s)} />
                    <IconButton
                      icon="trash"
                      tone="danger"
                      label={`Delete ${s.type} group ${s.groupNumber}`}
                      onClick={() => setConfirm({ text: `Delete ${s.type} group ${s.groupNumber} (${s.day} ${s.startTime})?`, run: () => run(() => deleteSlot(selected._id, s._id), 'Slot deleted.') })}
                    />
                  </span>
                ),
              },
            ]}
            rows={selected.slots}
            emptyMessage="No slots yet"
          />
          <div className="row">
          </div>
        </div>
      )}

      <div className="card">
          <div className="card-header">
            <h2>Courses offered</h2>
            {!newOffering && <Button size="sm" onClick={() => setNewOffering({ course: '', instructors: '', groups: [{ major: 'CSEN', semester: '' }] })}>Offer a course</Button>}
          </div>

          {newOffering && (
            <form onSubmit={saveOffering} className="card">
              <FormInput label="Course" as="select" required value={newOffering.course} placeholder="Choose a course"
                onChange={(e) => setNewOffering({ ...newOffering, course: e.target.value })}
                options={courses.filter((c) => !offeredIds.has(c._id)).map((c) => ({ value: c._id, label: `${c.code} · ${c.name}` }))} />
              <FormInput label="Instructors" value={newOffering.instructors} placeholder="Dr. Name, Eng. Name" hint="Separate names with commas"
                onChange={(e) => setNewOffering({ ...newOffering, instructors: e.target.value })} />
              <strong className="small">Offered to</strong>
              {newOffering.groups.map((g, i) => (
                <div key={i} className="toolbar">
                  <FormInput label="Major" as="select" value={g.major} options={MAJORS.map((m) => ({ value: m }))}
                    onChange={(e) => setNewOffering({ ...newOffering, groups: newOffering.groups.map((x, j) => (j === i ? { ...x, major: e.target.value } : x)) })} />
                  <FormInput label="Semester" type="number" min="1" max="10" value={g.semester}
                    onChange={(e) => setNewOffering({ ...newOffering, groups: newOffering.groups.map((x, j) => (j === i ? { ...x, semester: e.target.value } : x)) })} />
                </div>
              ))}
              <div className="row">
                <Button variant="ghost" size="sm" onClick={() => setNewOffering({ ...newOffering, groups: [...newOffering.groups, { major: 'CSEN', semester: '' }] })}>Add another group</Button>
                <span className="spacer" />
                <Button variant="secondary" size="sm" onClick={() => setNewOffering(null)}>Cancel</Button>
                <Button type="submit" size="sm" loading={saving}>Save offering</Button>
              </div>
            </form>
          )}

          <Table
            columns={[
              { key: 'code', header: 'Code', render: (o) => o.course.code },
              { key: 'name', header: 'Course', render: (o) => o.course.name },
              { key: 'slots', header: 'Slots', render: (o) => o.slots.length },
              { key: 'assignedStudents', header: 'Students', render: (o) => o.assignedStudents ?? 0 },
              { key: 'isPublished', header: 'Status', render: (o) => (o.isPublished ? <span className="badge badge-success">Published</span> : <span className="badge badge-purple">Draft</span>) },
            ]}
            rows={offerings}
            emptyMessage="No courses offered in this term yet"
            onRowClick={(o) => {
              setSelectedId(o._id);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </div>

    </>
  );
}
