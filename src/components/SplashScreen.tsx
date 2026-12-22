import {useEffect} from 'react';
import {BrandLogo} from './BrandLogo.tsx';

interface SplashScreenProps {
  onFinish: () => void;
}

export function SplashScreen({onFinish}: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1500);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#1A1D24] px-8 py-14 animate-splash-fade"
      aria-label="Nihai Karar açılış ekranı"
    >
      <div aria-hidden="true" />

      <div className="flex flex-col items-center">
        <div className="mb-5 drop-shadow-[0_12px_32px_rgba(245,184,0,0.22)]">
          <BrandLogo size={116} />
        </div>
        <h1
          className="text-5xl font-extrabold tracking-tight leading-none select-none"
          style={{fontFamily: 'var(--font-display)'}}
        >
          <span className="text-white">Nihai </span>
          <span className="text-[#F5B800]">Karar</span>
        </h1>
      </div>

      <div className="w-full max-w-[220px]">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-full rounded-full bg-[#F5B800] animate-splash-progress" />
        </div>
      </div>
    </div>
  );
}
