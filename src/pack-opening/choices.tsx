import { useId } from "react";
export function Choices<T extends string | number>({
  label,
  value,
  choices,
  change,
}: {
  label: string;
  value: T;
  choices: readonly (readonly [T, string])[];
  change: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="shine-options">
        {choices.map(([v, text]) => (
          <label key={v}>
            <input type="radio" name={name} checked={v === value} onChange={() => change(v)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
