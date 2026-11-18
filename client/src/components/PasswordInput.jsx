// PasswordInput.jsx — a password box with an eye button to show or hide what was typed
// Owner: Whole team (shared)
//
//   <PasswordInput label="Password" name="password" autoComplete="current-password"
//                  value={form.password} onChange={handleChange} required />
//
// Takes the same props as FormInput (label, hint, error, ...). The password starts hidden.
// The icon shows the current state (crossed-out eye while hidden); the hover text says what a click does.

import { useState } from 'react';
import FormInput from './FormInput';
import Icon from './Icons';

const toggleStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0.35rem',
  background: 'none',
  border: 0,
  borderRadius: '999px',
  color: 'inherit',
  opacity: 0.65,
  cursor: 'pointer',
};

export default function PasswordInput({ style, ...props }) {
  const [visible, setVisible] = useState(false);
  const label = visible ? 'Hide password' : 'Show password';

  return (
    <FormInput
      {...props}
      type={visible ? 'text' : 'password'}
      // room on the right so the text never runs under the eye button
      style={{ paddingRight: '2.75rem', ...style }}
      trailing={
        <button
          type="button"
          style={toggleStyle}
          onClick={() => setVisible((v) => !v)}
          aria-label={label}
          aria-pressed={visible}
          title={label}
        >
          {/* The icon shows the current state: open eye = visible, crossed-out eye = hidden */}
          <Icon name={visible ? 'eye' : 'eyeOff'} size={18} />
        </button>
      }
    />
  );
}