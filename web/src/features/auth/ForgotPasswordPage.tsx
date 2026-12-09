import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { ApiError } from '@/lib/api'
import { forgotPassword } from './api'
import { AuthButton, AuthError, AuthField, AuthHeading, BackLink } from './ui'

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
    <div className="flex flex-1 flex-col">
      <BackLink to="/login" />
      <div className="mt-7">
        <AuthHeading title="Forgot Password" subtitle="Enter your registered email to reset password" />
      </div>

      {sent ? (
        <div className="mt-8 space-y-5">
          <p className="rounded-lg bg-[#EAFFED] px-3 py-2 text-[12px] leading-relaxed text-[#589E67]">
            {sent}
          </p>
          <Link
            to="/login"
            className="flex h-11 w-full items-center justify-center rounded-lg bg-[#33A7F5] text-[13px] font-semibold text-white hover:bg-[#1E9AE8]"
          >
            Back to sign in
          </Link>
        </div>
      ) : (
        <form
          className="mt-8 space-y-4"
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
          <AuthButton loading={mutation.isPending}>Continue</AuthButton>
        </form>
      )}
    </div>
  )
}
