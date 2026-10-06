// PreferencesPage.jsx — an advising student's scheduling preferences
// Owner: Member 6 — Advising Builder
//
// Req 57: submit or update preferred/avoided days and times, preferred groups and
// days off, with an optional note, ranked by priority, before the advising deadline.
// The order of the list is the priority: the first row is the most important.

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';
import PreferenceList, { describePreference } from '../components/PreferenceList';
import { getErrorMessage } from '../services/api';
import { getMyPreferences, getPreferenceOptions, saveMyPreferences } from '../services/advisingApi';

const KIND_OPTIONS = [
  { value: 'preferredDay', label: 'Preferred day' },
  { value: 'avoidedDay', label: 'Avoided day' },
  { value: 'dayOff', label: 'Day off' },
  { value: 'preferredTime', label: 'Preferred time range' },
  { value: 'avoidedTime', label: 'Avoided time range' },
  { value: 'preferredGroup', label: 'Preferred group' },
];
const DAY_KINDS = ['preferredDay', 'avoidedDay', 'dayOff'];
const TIME_KINDS = ['preferredTime', 'avoidedTime'];
const EMPTY_DRAFT = { kind: 'preferredDay', day: '', from: '', to: '', course: '', groupNumber: '' };
const MAX_ITEMS = 20;

const formatDateTime = (value) => (value ? new Date(value).toLocaleString() : '—');

// One list item -> what the server expects. Priority = position in the list (1 = most important).
function toServer(item, index) {
  const base = { kind: item.kind, priority: index + 1 };
  if (DAY_KINDS.includes(item.kind)) return { ...base, day: item.day };
  if (TIME_KINDS.includes(item.kind)) return { ...base, from: item.from, to: item.to };
  return { ...base, course: item.course._id, groupNumber: item.groupNumber };
}

export default function PreferencesPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [addError, setAddError] = useState('');

  const [info, setInfo] = useState(null); // term, advisingDeadline, isOpen, submitted, updatedAt
  const [options, setOptions] = useState({ days: [], courses: [] });
  const [items, setItems] = useState([]); // the list being edited, most important first
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState(EMPTY_DRAFT); // the preference being added

  // Load my saved preferences and the choices for the form, once
  useEffect(() => {
    let cancelled = false;
    Promise.all([getMyPreferences(), getPreferenceOptions()])
      .then(([prefs, opts]) => {
        if (cancelled) return;
        setInfo(prefs);
        setItems(prefs.items);
        setNote(prefs.note);
        setOptions(opts);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedCourse = options.courses.find((c) => c._id === draft.course);

  const handleDraft = (e) => {
    const { name, value } = e.target;
    setAddError('');
    if (name === 'kind') {
      setDraft({ ...EMPTY_DRAFT, kind: value }); // a new type: start the other fields again
    } else if (name === 'course') {
      setDraft((d) => ({ ...d, course: value, groupNumber: '' })); // a new course has other groups
    } else {
      setDraft((d) => ({ ...d, [name]: value }));
    }
  };

  // Check the preference being added, then put it at the end of the list
  const addItem = () => {
    setSuccess('');
    const { kind, day, from, to, groupNumber } = draft;
    let item;

    if (DAY_KINDS.includes(kind)) {
      if (!day) {
        setAddError('Choose a day');
        return;
      }
      item = { kind, day };
    } else if (TIME_KINDS.includes(kind)) {
      if (!from || !to) {
        setAddError('Choose a start and an end time');
        return;
      }
      if (from >= to) {
        setAddError('The end time must be after the start time');
        return;
      }
      item = { kind, from, to };
    } else {
      if (!selectedCourse || !groupNumber) {
        setAddError('Choose a course and a group');
        return;
      }
      item = {
        kind,
        course: { _id: selectedCourse._id, code: selectedCourse.code, name: selectedCourse.name },
        groupNumber: Number(groupNumber),
      };
    }

    if (items.length >= MAX_ITEMS) {
      setAddError(`You can save at most ${MAX_ITEMS} preferences`);
      return;
    }
    setItems((list) => [...list, item]);
    setDraft(EMPTY_DRAFT);
    setAddError('');
  };

  const move = (index, step) => {
    setSuccess('');
    setItems((list) => {
      const target = index + step;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const remove = (index) => {
    setSuccess('');
    setItems((list) => list.filter((_, i) => i !== index));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const saved = await saveMyPreferences({ items: items.map(toServer), note });
      setInfo(saved);
      setItems(saved.items);
      setNote(saved.note);
      setSuccess('Your preferences were saved');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="center-screen">
        <span className="spinner" aria-label="Loading" />
      </div>
    );
  }

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Scheduling preferences</h1>
          {info && (
            <p className="subtitle">
              {info.term.name} — advising deadline {new Date(info.advisingDeadline).toLocaleDateString()}
            </p>
          )}
        </div>
        <div className="actions">
          <Button variant="secondary" onClick={() => navigate('/my-schedule')}>
            Back to my schedule
          </Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {info && (
        <div className="alert alert-info">
          Preferences are wishes, not promises. Your advisor will try to follow them, but mandatory courses,
          prerequisites, room capacity, timetable clashes and credit-hour limits always come first.
        </div>
      )}

      {/* After the advising deadline: read-only */}
      {info && !info.isOpen && (
        <div className="card">
          <h2>Your preferences</h2>
          <div className="alert alert-info">The advising deadline has passed, so preferences can no longer be changed.</div>
          {info.submitted ? (
            <>
              <PreferenceList items={info.items} />
              {info.note && (
                <p>
                  <span className="muted">Your note:</span> {info.note}
                </p>
              )}
              <p className="muted">Last updated {formatDateTime(info.updatedAt)}</p>
            </>
          ) : (
            <p className="muted">You did not submit any preferences. You can still receive a schedule.</p>
          )}
        </div>
      )}

      {/* Before the deadline: the form */}
      {info?.isOpen && (
        <>
          <div className="card">
            <h2>Add a preference</h2>
            <div className="grid-2">
              <FormInput label="Type" as="select" name="kind" value={draft.kind} onChange={handleDraft} options={KIND_OPTIONS} />

              {DAY_KINDS.includes(draft.kind) && (
                <FormInput
                  label="Day"
                  as="select"
                  name="day"
                  value={draft.day}
                  onChange={handleDraft}
                  placeholder="Choose a day"
                  options={options.days.map((d) => ({ value: d, label: d }))}
                />
              )}

              {TIME_KINDS.includes(draft.kind) && (
                <>
                  <FormInput label="From" type="time" name="from" value={draft.from} onChange={handleDraft} />
                  <FormInput label="To" type="time" name="to" value={draft.to} onChange={handleDraft} />
                </>
              )}

              {draft.kind === 'preferredGroup' && (
                <>
                  <FormInput
                    label="Course"
                    as="select"
                    name="course"
                    value={draft.course}
                    onChange={handleDraft}
                    placeholder="Choose a course"
                    options={options.courses.map((c) => ({ value: c._id, label: `${c.code} ${c.name}` }))}
                  />
                  <FormInput
                    label="Group"
                    as="select"
                    name="groupNumber"
                    value={draft.groupNumber}
                    onChange={handleDraft}
                    disabled={!selectedCourse}
                    placeholder={selectedCourse ? 'Choose a group' : 'Choose a course first'}
                    options={(selectedCourse?.groups ?? []).map((g) => ({ value: g, label: `Group ${g}` }))}
                  />
                </>
              )}
            </div>
            {addError && <div className="alert alert-error">{addError}</div>}
            <Button variant="secondary" onClick={addItem}>
              Add to my list
            </Button>
          </div>

          <div className="card">
            <h2>Your list, most important first</h2>
            {items.length === 0 ? (
              <p className="muted">Nothing here yet. Add at least one preference above, then save.</p>
            ) : (
              <ol>
                {items.map((item, i) => (
                  <li key={`${item.kind}-${item.day ?? item.from ?? item.course?._id}-${i}`}>
                    <div className="row">
                      <span>{describePreference(item)}</span>
                      <Button variant="ghost" size="sm" disabled={i === 0} onClick={() => move(i, -1)}>
                        Move up
                      </Button>
                      <Button variant="ghost" size="sm" disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                        Move down
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => remove(i)}>
                        Remove
                      </Button>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <FormInput
              label="Note for your advisor (optional)"
              as="textarea"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setSuccess('');
              }}
              hint="For example: I work part-time on Thursdays"
            />

            <div className="row">
              <Button loading={saving} disabled={items.length === 0} onClick={save}>
                {info.submitted ? 'Update preferences' : 'Save preferences'}
              </Button>
              {info.submitted && <span className="muted">Last saved {formatDateTime(info.updatedAt)}</span>}
            </div>
          </div>
        </>
      )}
    </>
  );
}