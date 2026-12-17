/** A segmented single choice (radio group), used in the options panel and in settings. */
export function Choice<T extends string | number | boolean>({
  options,
  value,
  onChange,
  name,
  testId,
}: {
  /** `disabled` options stay visible, greyed out, with `title` saying why. */
  options: readonly { value: T; label: string; disabled?: boolean; title?: string }[]
  value: T
  onChange: (v: T) => void
  name: string
  testId?: string
}) {
  return (
    <div className="choice" role="radiogroup" aria-label={name} data-testid={testId}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={o.disabled}
          title={o.title}
          className={o.value === value ? 'opt active' : 'opt'}
          onClick={(e) => {
            onChange(o.value)
            e.currentTarget.blur() // so Tab/Enter go back to restarting the test
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const ON_OFF = [
  { value: false, label: 'off' },
  { value: true, label: 'on' },
] as const
