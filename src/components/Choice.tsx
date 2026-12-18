export function Choice<T extends string | number | boolean>({
  options,
  value,
  onChange,
  name,
  testId,
}: {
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
            // eslint-disable-next-line local/no-comments
            // Without focus here, Tab and Enter restart the test instead of pressing this option again.
            e.currentTarget.blur()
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
