import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { resetPassword } from './api'
import {
  AuthButton,
  AuthError,
  AuthHeading,
  AuthLogo,
  AuthModal,
  AuthPasswordField,
  ModalClose,
} from './ui'

const schema = z
  .object({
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

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      resetPassword({
        token,
        password: values.password,
        password_confirmation: values.password_confirmation,
      }),
    onSuccess: () => navigate('/login?reset=1', { replace: true }),
    onError: (error) => {
      if (error instanceof ApiError && error.fields) {
        for (const [field, message] of Object.entries(error.fields)) {
          if (field === 'password' || field === 'password_confirmation') {
            setError(field, { message })
          }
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
        title="Reset password"
        subtitle="Choose a new password for your account"
      />

      {!token ? (
        <div className="mt-8 space-y-4">
          <AuthError>This reset link is invalid or incomplete.</AuthError>
          <Link
            to="/forgot-password"
            className="flex h-[54px] w-full items-center justify-center rounded-xl bg-[#33A7F5] text-[15px] font-semibold text-white hover:bg-[#1E9AE8]"
          >
            Request a new link
          </Link>
        </div>
      ) : (
        <form
          className="mt-8 space-y-5"
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          noValidate
        >
          <AuthPasswordField
            label="Password"
            placeholder="Enter new password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password')}
          />
          <AuthPasswordField
            label="Confirm Password"
            placeholder="Repeat new password"
            autoComplete="new-password"
            error={errors.password_confirmation?.message}
            {...register('password_confirmation')}
          />
          <AuthError>{apiError?.message}</AuthError>
          <div className="border-t border-[#E4E4E4] pt-6">
            <AuthButton loading={mutation.isPending}>Continue</AuthButton>
          </div>
        </form>
      )}
    </AuthModal>
  )
}
