import { useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, LoaderCircle, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { submitLiveness } from '@/features/auth/api'
import { meQueryKey } from '@/features/auth/useSession'
import type { User } from '@/features/auth/api'
import { AuthButton, AuthError, BackLink, StepIndicator } from '@/features/auth/ui'

export function LivenessPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [cameraError, setCameraError] = useState(() =>
    typeof navigator !== 'undefined' && navigator.mediaDevices
      ? ''
      : 'Camera is not available in this browser. Upload a photo instead.',
  )
  const [preview, setPreview] = useState('')
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    let cancelled = false
    const media = navigator.mediaDevices
    if (!media) return
    media
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
      })
      .catch(() => {
        setCameraError('We could not open your camera. Check permissions or upload a photo instead.')
      })
    return () => {
      cancelled = true
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  const mutation = useMutation({
    mutationFn: (image: string) => submitLiveness(image),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: meQueryKey })
      queryClient.invalidateQueries({ queryKey: ['kyc-status'] })
      if (result.status === 'approved') {
        queryClient.setQueryData<User | undefined>(meQueryKey, (current) =>
          current ? { ...current, kyc_status: 'approved' } : current,
        )
        navigate('/onboarding/complete', { replace: true })
      } else {
        setPreview('')
        setLocalError(result.message || 'Liveness check failed. Try again.')
      }
    },
    onError: (error) => {
      setPreview('')
      setLocalError(error instanceof ApiError ? error.message : 'Could not verify your photo. Try again.')
    },
  })

  const submitImage = (image: string) => {
    setLocalError('')
    setPreview(image)
    mutation.mutate(image)
  }

  const takeShot = () => {
    const video = videoRef.current
    if (!video || video.videoWidth === 0) {
      setLocalError('The camera is still starting. Try again in a moment.')
      return
    }
    const size = Math.min(video.videoWidth, video.videoHeight)
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 640
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(
      video,
      (video.videoWidth - size) / 2,
      (video.videoHeight - size) / 2,
      size,
      size,
      0,
      0,
      640,
      640,
    )
    submitImage(canvas.toDataURL('image/jpeg', 0.85))
  }

  const uploadImage = (file?: File | null) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') submitImage(reader.result)
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-3">
        <BackLink to="/onboarding/identity" />
        <h1 className="text-[17px] font-semibold text-[#171918]">Profile Verification</h1>
      </div>

      <div className="mt-5">
        <StepIndicator steps={['Profile', 'Identity', 'Liveness']} current={2} />
      </div>

      <div className="mt-7 text-center">
        <h2 className="text-[18px] font-semibold text-[#171918]">Checking your Face</h2>
        <p className="mx-auto mt-1.5 max-w-[290px] text-[12px] leading-relaxed text-[#7C7C7C]">
          Keep your face within the frame and follow the instructions.
        </p>
      </div>

      <div className="mt-6 flex flex-col items-center">
        <div className="relative h-[340px] w-[260px] overflow-hidden rounded-[50%] border-2 border-dashed border-[#33A7F5]/70 bg-[#0B1119]">
          {preview ? (
            <img src={preview} alt="Captured selfie" className="h-full w-full object-cover" />
          ) : (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              aria-label="Camera preview"
              className="h-full w-full scale-x-[-1] object-cover"
            />
          )}
          {mutation.isPending && (
            <span className="absolute inset-0 grid place-items-center bg-[#0B1119]/55 text-white">
              <LoaderCircle className="size-7 animate-spin" aria-label="Verifying photo" />
            </span>
          )}
          {cameraError && !preview && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#F7F8FA] px-6 text-center text-[11px] text-[#7C7C7C]">
              <Camera className="size-8 text-[#33A7F5]" aria-hidden="true" />
              {cameraError}
            </span>
          )}
        </div>

        <div className="mt-5 w-full max-w-[280px] space-y-2">
          <AuthButton
            type="button"
            loading={mutation.isPending}
            disabled={Boolean(cameraError) || Boolean(preview)}
            onClick={takeShot}
          >
            Take Shot
          </AuthButton>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full items-center justify-center gap-1.5 text-[11px] font-medium text-[#7C7C7C] hover:text-[#171918]"
          >
            <Upload className="size-3.5" aria-hidden="true" />
            Upload a photo instead
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(event) => uploadImage(event.target.files?.[0])}
          />
        </div>
      </div>

      <div className="mt-5">
        <AuthError>{localError}</AuthError>
      </div>
    </div>
  )
}
