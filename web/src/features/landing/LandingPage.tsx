import { Link } from 'react-router-dom'
import { ArrowRight, Apple, Play } from 'lucide-react'
import { PaysplitMark } from '@/components/Brand'

const navLinks = [
  { label: 'About PaySplit', href: '#about' },
  { label: 'Blog', href: '#blog' },
  { label: 'Contact', href: '#contact' },
]

export function LandingPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#000] font-sans text-white">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(31% 106% at 67% 112%, rgba(51,167,245,0.23) 0%, rgba(51,167,245,0.1723) 45%, rgba(51,167,245,0) 100%), radial-gradient(37% 110% at 13% 115%, rgba(51,167,245,0.31) 0%, rgba(51,167,245,0) 100%), linear-gradient(90deg, #000 0%, #121212 100%)',
        }}
      />

      <div className="pointer-events-none absolute bottom-0 right-0 hidden h-[801px] w-[1360px] min-[1400px]:block">
        <img
          src="/landing-art-wide.webp"
          alt=""
          className="h-full w-full object-contain"
        />
      </div>

      <header className="relative z-10 mx-auto flex h-[102px] max-w-[1440px] items-center justify-between px-5 lg:pl-[52px] lg:pr-[50px]">
        <Link to="/" className="flex items-center gap-2.5" aria-label="Paysplit home">
          <PaysplitMark className="size-[26px]" />
          <span className="text-[16px] font-semibold tracking-[-0.03em] text-white">Paysplit</span>
        </Link>

        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-10 md:flex" aria-label="Landing">
          {navLinks.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="text-[15px] text-white/85 transition-colors hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-4 sm:gap-6">
          <Link
            to="/login"
            className="hidden items-center gap-1.5 text-[15px] font-medium text-white/90 transition-colors hover:text-white sm:flex"
          >
            Login
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            to="/register"
            className="flex h-[60px] w-[133px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[14px] font-semibold text-white transition-colors hover:bg-[#1E9AE8]"
          >
            Get Started
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex min-h-[calc(100dvh-102px)] max-w-[1440px] flex-col px-5 pb-16 pt-12 lg:px-14 lg:pt-[160px]">
        <div className="max-w-[570px]">
          <h1 className="text-[40px] font-normal leading-[0.95] tracking-normal text-white sm:text-[54px] lg:text-[64px]">
            We automate
            <br />
            salary partitions
            <br />
            that ignite
            <br />
            financial clarity.
          </h1>

          <div className="mt-6 flex flex-wrap gap-2 sm:mt-8">
            <a
              href="#app-store"
              aria-label="Download Paysplit on the App Store"
              className="flex h-[58px] w-[178px] items-center gap-2 rounded-[20px] bg-[#121212] px-6 transition-colors hover:bg-[#1b1b1b]"
            >
              <Apple className="size-6 text-white" aria-hidden="true" />
              <span className="leading-tight">
                <span className="block text-[9px] text-white/65">Download on the</span>
                <span className="block text-[15px] font-semibold text-white">App Store</span>
              </span>
            </a>
            <a
              href="#google-play"
              aria-label="Download Paysplit on Google Play"
              className="flex h-[58px] w-[173px] items-center gap-2 rounded-[20px] bg-[#121212] px-6 transition-colors hover:bg-[#1b1b1b]"
            >
              <Play className="size-6 fill-white text-white" aria-hidden="true" />
              <span className="leading-tight">
                <span className="block text-[9px] text-white/65">GET IT ON</span>
                <span className="block text-[15px] font-semibold text-white">Google play</span>
              </span>
            </a>
          </div>
        </div>
      </main>
    </div>
  )
}
