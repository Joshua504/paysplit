import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { registerAccount } from './api'
import { AuthButton, AuthError, AuthField, AuthHeading, AuthPasswordField, AuthTopLink } from './ui'

const schema = z
  .object({
    first_name: z.string().trim().min(1, 'Enter your first name.'),
    last_name: z.string().trim().min(1, 'Enter your last name.'),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .regex(/[A-Za-z]/, 'Include a letter.')
      .regex(/[0-9]/, 'Include a number.'),
    password_confirmation: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.password_confirmation, {
    message: 'Passwords do not match.',
    path: ['password_confirmation'],
  })

type FormValues = z.infer<typeof schema>

export function RegisterPage() {
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const mutation = useMutation({
    mutationFn: registerAccount,
    onSuccess: ({ email }) => {
      navigate(`/verify-email?email=${encodeURIComponent(email)}`, { replace: true })
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fields) {
        const fields = ['first_name', 'last_name', 'email', 'password', 'password_confirmation']
        for (const [field, message] of Object.entries(error.fields)) {
          if (fields.includes(field)) {
            setError(field as keyof FormValues, { message })
          }
        }
      }
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null

  return (
    <div className="flex flex-1 flex-col">
      <AuthTopLink text="Already have an account?" linkText="Login" to="/login" />

      <div className="mt-8">
        <AuthHeading title="Create Account" subtitle="Enter your details, to create your account" />
      </div>

      <form
        className="mt-7 space-y-3.5"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
      >
        <AuthField
          label="First Name"
          placeholder="e.g. John"
          autoComplete="given-name"
          error={errors.first_name?.message}
          {...register('first_name')}
        />
        <AuthField
          label="Last Name"
          placeholder="e.g. Musa"
          autoComplete="family-name"
          error={errors.last_name?.message}
          {...register('last_name')}
        />
        <AuthField
          label="Email Address"
          type="email"
          placeholder="e.g. john@gmail.com"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <AuthPasswordField
          label="Password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <AuthPasswordField
          label="Confirm Password"
          placeholder="Repeat your password"
          autoComplete="new-password"
          error={errors.password_confirmation?.message}
          {...register('password_confirmation')}
        />

        <AuthError>
          {apiError && !apiError.fields ? apiError.message : null}
        </AuthError>

        <AuthButton loading={mutation.isPending}>Sign Up</AuthButton>
      </form>
    </div>
  )
}
