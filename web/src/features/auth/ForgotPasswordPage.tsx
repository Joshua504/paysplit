import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { forgotPassword } from './api'
import {
  AuthButton,
  AuthError,
  AuthField,
  AuthHeading,
  AuthLogo,
  AuthModal,
  ModalClose,
} from './ui'

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
})

type FormValues = z.infer<typeof schema>

export function ForgotPasswordPage() {
  const [sent, setSent] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const mutation = useMutation({
    mutationFn: (values: FormValues) => forgotPassword(values.email),
    onSuccess: () => setSent('Check your inbox for a reset link. It expires in 30 minutes.'),
  })

  const apiError = mutation.error instanceof ApiError ? mutation.error : null

  return (
    <AuthModal>
      <ModalClose />
      <AuthLogo />
      <AuthHeading
        className="mt-4"
        title="Forgot password"
        subtitle="Enter your registered email to reset your password"
      />

      {sent ? (
        <div className="mt-8 space-y-5">
          <p className="rounded-lg bg-[#EAFFED] px-4 py-3 text-[13px] leading-relaxed text-[#589E67]">
            {sent}
          </p>
          <Link
            to="/login"
            className="flex h-[54px] w-full items-center justify-center rounded-xl bg-[#33A7F5] text-[15px] font-semibold text-white hover:bg-[#1E9AE8]"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <form
          className="mt-8 space-y-5"
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
          noValidate
        >
          <AuthField
            label="Email"
            type="email"
            placeholder="Enter your email"
            autoComplete="email"
            error={errors.email?.message}
            {...register('email')}
          />
          <AuthError>{apiError?.message}</AuthError>
          <div className="border-t border-[#E4E4E4] pt-6">
            <AuthButton loading={mutation.isPending}>Continue</AuthButton>
          </div>
          <p className="text-center text-[13px] text-[#6F7472]">
            Remembered it?{' '}
            <Link to="/login" className="font-medium text-[#33A7F5] underline underline-offset-2">
              Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthModal>
  )
}
