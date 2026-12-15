import { useCallback, useEffect, useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Camera, LoaderCircle, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '@/lib/api'
import { submitLiveness, type User } from '@/features/auth/api'
import { meQueryKey } from '@/features/auth/useSession'
import { AuthButton, AuthError } from '@/features/auth/ui'
import { KYCFrame } from './KYCLayout'

export function LivenessPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const videoRef = useRef<HTMLVideoElement>(null)
  const backdropVideoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const setVideoElement = useCallback((element: HTMLVideoElement | null) => {
    videoRef.current = element
    if (element && streamRef.current) element.srcObject = streamRef.current
  }, [])
  const setBackdropVideoElement = useCallback((element: HTMLVideoElement | null) => {
    backdropVideoRef.current = element
    if (element && streamRef.current) element.srcObject = streamRef.current
  }, [])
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
      .getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
        if (backdropVideoRef.current) backdropVideoRef.current.srcObject = stream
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
    canvas.width = 720
    canvas.height = 720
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
      720,
      720,
    )
    submitImage(canvas.toDataURL('image/jpeg', 0.86))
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
    <KYCFrame
      step={2}
      previous="/onboarding/identity"
      skip="/dashboard"
      title="Biometric Liveness Verification"
      description="Ensure you are in good lighting. Look directly into the camera frame."
    >
      <div className="flex flex-1 flex-col">
        <div className="relative h-[300px] w-full overflow-hidden rounded-[12px] bg-[#F0F1F1] sm:h-[330px]">
          {preview ? (
            <img
              src={preview}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-[7px]"
            />
          ) : (
            <video
              ref={setBackdropVideoElement}
              autoPlay
              playsInline
              muted
              aria-hidden="true"
              className="absolute inset-0 h-full w-full scale-110 scale-x-[-1] object-cover opacity-25 blur-[7px]"
            />
          )}

          <span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white/45" />

          <div className="absolute left-1/2 top-1/2 size-[240px] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-[3px] border-[#11B01E] bg-[#EAF6FF] sm:size-[250px]">
            {preview ? (
              <img src={preview} alt="Captured selfie" className="h-full w-full object-cover" />
            ) : (
              <video
                ref={setVideoElement}
                autoPlay
                playsInline
                muted
                aria-label="Camera preview"
                className="h-full w-full scale-x-[-1] object-cover"
              />
            )}
          </div>

          {mutation.isPending && (
            <span className="absolute inset-0 grid place-items-center bg-[#0B1119]/45 text-white">
              <LoaderCircle className="size-8 animate-spin" aria-label="Verifying photo" />
            </span>
          )}

          {cameraError && !preview && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#F7F8FA] px-8 text-center text-[13px] text-[#6F7472]">
              <Camera className="size-9 text-[#33A7F5]" aria-hidden="true" />
              {cameraError}
            </span>
          )}
        </div>

        <p className="mt-4 text-center text-[13px] text-[#171918]">Position your face inside the oval</p>

        <AuthButton
          className="mt-5"
          type="button"
          loading={mutation.isPending}
          disabled={Boolean(cameraError) || Boolean(preview)}
          onClick={takeShot}
        >
          Take shot
        </AuthButton>

        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="mt-3 flex items-center justify-center gap-1.5 text-[12px] font-medium text-[#6F7472] hover:text-[#171918]"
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

        <div className="mt-4">
          <AuthError>{localError}</AuthError>
        </div>
      </div>
    </KYCFrame>
  )
}
