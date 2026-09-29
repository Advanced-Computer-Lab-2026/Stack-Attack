// FormInput.jsx — label + input + error text, used by every form
// Owner: Whole team (shared)
//
//   <FormInput label="Course code" name="code" value={form.code} onChange={handleChange} error={errors.code} />
//   <FormInput label="Type" as="select" name="courseType" value={form.courseType} onChange={handleChange}
//              options={[{ value: 'core', label: 'Core' }, { value: 'elective', label: 'Elective' }]} />
//   <FormInput label="Note" as="textarea" name="note" value={form.note} onChange={handleChange} />
//
// as: 'input' (default) | 'select' | 'textarea'. Any other props go to the input.

import { useId } from 'react';

export default function FormInput({ label, as = 'input', options = [], placeholder, error, hint, className = '', ...rest }) {
  const id = useId();
  const inputClass = `input${error ? ' has-error' : ''}`;
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  let control;
  if (as === 'select') {
    control = (
      <select id={id} className={inputClass} aria-invalid={Boolean(error)} aria-describedby={described} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label ?? o.value}
          </option>
        ))}
      </select>
    );
  } else if (as === 'textarea') {
    control = <textarea id={id} className={inputClass} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={described} {...rest} />;
  } else {
    control = <input id={id} className={inputClass} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={described} {...rest} />;
  }

  return (
    <div className={`field ${className}`}>
      {label && <label htmlFor={id}>{label}</label>}
      {control}
      {hint && !error && <span id={`${id}-hint`} className="hint">{hint}</span>}
      {error && <span id={`${id}-error`} className="error">{error}</span>}
    </div>
  );
}
