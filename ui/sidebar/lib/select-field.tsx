import React, { type ReactNode } from 'react';

interface SelectFieldProps {
  id: string;
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  ariaLabel: string;
  title: string;
  disabled?: boolean;
  /** The `<option>` elements. */
  children: ReactNode;
}

/** A labelled dropdown in the sidebar's `input-group` style; `onChange` gets the chosen value. */
export function SelectField({ id, label, value, onChange, ariaLabel, title, disabled, children }: SelectFieldProps) {
  return (
    <div className="input-group">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="text-input select-input"
        aria-label={ariaLabel}
        title={title}
      >
        {children}
      </select>
    </div>
  );
}
