import { forwardRef, useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type FieldChrome = {
  label?: string
  hint?: string
  error?: string
  optional?: boolean
}

function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: FieldChrome & { id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-[0.8125rem] font-semibold text-ink">
            {label}
            {optional && <span className="ml-1 font-normal text-muted">(optional)</span>}
          </label>
        </div>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

const fieldBase =
  'w-full rounded-xl border bg-surface px-3.5 text-sm text-ink shadow-[0_1px_2px_rgb(16_24_21/0.03)] transition-colors placeholder:text-muted/70 disabled:cursor-not-allowed disabled:bg-paper-deep/60 disabled:text-muted'

export type TextFieldProps = FieldChrome &
  InputHTMLAttributes<HTMLInputElement> & {
    inputClassName?: string
  }

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, optional, className, inputClassName, id, ...props },
  ref,
) {
  const generated = useId()
  const fieldId = id ?? generated
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} optional={optional}>
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={cn(
          fieldBase,
          'h-10',
          error ? 'border-danger/60 focus:border-danger' : 'border-line-strong focus:border-brand',
          className,
          inputClassName,
        )}
        {...props}
      />
    </FieldShell>
  )
})

export type TextAreaFieldProps = FieldChrome & TextareaHTMLAttributes<HTMLTextAreaElement>

export const TextAreaField = forwardRef<HTMLTextAreaElement, TextAreaFieldProps>(
  function TextAreaField({ label, hint, error, optional, className, id, ...props }, ref) {
    const generated = useId()
    const fieldId = id ?? generated
    return (
      <FieldShell id={fieldId} label={label} hint={hint} error={error} optional={optional}>
        <textarea
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className={cn(
            fieldBase,
            'min-h-24 resize-y py-2.5',
            error ? 'border-danger/60 focus:border-danger' : 'border-line-strong focus:border-brand',
            className,
          )}
          {...props}
        />
      </FieldShell>
    )
  },
)
