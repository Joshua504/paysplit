import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { registerAccount } from './api'
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthHeading,
  AuthLogo,
  AuthModal,
  AuthPasswordField,
  ModalClose,
} from './ui'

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
          if (fields.includes(field)) setError(field as keyof FormValues, { message })
        }
      }
    },
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null

  return (
    <AuthModal>
      <ModalClose />
      <AuthLogo />
      <AuthHeading
        className="mt-4"
        title="Create an account"
        subtitle="Enter your details to create your account"
      />

      <form
        className="mt-8 space-y-[18px]"
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        noValidate
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AuthField
            label="First Name"
            placeholder="Enter first name"
            autoComplete="given-name"
            error={errors.first_name?.message}
            {...register('first_name')}
          />
          <AuthField
            label="Last Name"
            placeholder="Enter last name"
            autoComplete="family-name"
            error={errors.last_name?.message}
            {...register('last_name')}
          />
        </div>

        <AuthField
          label="Email Address"
          type="email"
          placeholder="Enter your email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <AuthPasswordField
            label="Password"
            placeholder="Create a password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <AuthPasswordField
            label="Confirm Password"
            placeholder="Repeat password"
            autoComplete="new-password"
            error={errors.password_confirmation?.message}
            {...register('password_confirmation')}
          />
        </div>

        <AuthError>{apiError && !apiError.fields ? apiError.message : null}</AuthError>

        <div className="border-t border-[#E4E4E4] pt-6">
          <AuthButton loading={mutation.isPending}>Confirm</AuthButton>
        </div>

        <p className="text-center text-[13px] text-[#6F7472] sm:text-[14px]">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-[#33A7F5] underline underline-offset-2">
            Sign In
          </Link>
        </p>
      </form>
    </AuthModal>
  )
}
