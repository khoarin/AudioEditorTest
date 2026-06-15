/** Reusable labeled slider + number input. Used for every numeric parameter. */
import { type ReactElement } from 'react';

interface FieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (value: number) => void;
}

export function Field({ label, value, min, max, step = 0.01, unit, onChange }: FieldProps): ReactElement {
  return (
    <div className="field">
      <label>{label}</label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number(value.toFixed(3))}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {unit && <span>{unit}</span>}
    </div>
  );
}
